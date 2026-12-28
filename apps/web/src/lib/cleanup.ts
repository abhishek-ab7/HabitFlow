import { db } from './db';

/**
 * All 28 synced Dexie table names across Core, Finance, and Fitness domains.
 */
export const ALL_DEXIE_TABLE_NAMES = [
  // Core (7)
  'habits',
  'completions',
  'goals',
  'milestones',
  'userSettings',
  'tasks',
  'moodLogs',
  // Finance (13)
  'financeCategories',
  'financeAccounts',
  'financeTransactions',
  'financeBudgets',
  'monthlyCommitments',
  'debtRecords',
  'debtInstallments',
  'emiTrackers',
  'financeSipPlans',
  'financeCategorizationRules',
  'financeRecurringBills',
  'financeNetWorthSnapshots',
  'creditCardStatements',
  // Fitness (8)
  'fitnessProfiles',
  'fitnessDailyLogs',
  'mealTemplates',
  'mealLogs',
  'workoutSessions',
  'workoutTemplates',
  'supplementInventory',
  'supplementLogs',
] as const;

/** Local-only Dexie tables cleared on reset, excluded from sync and workspace exports. */
export const LOCAL_ONLY_DEXIE_TABLE_NAMES = [
  'workoutDrafts',
  'workoutTemplateConflicts',
] as const;

const LOCAL_STORAGE_PREFIXES = [
  'habitflow_',
  'focus_mode_',
  'sync_version_',
  'habit_sync_',
  'flowfinance_fresh_start_',
  'hf_fitness_staples_seeded_',
  'ai_coach_advice_',
];

const LOCAL_STORAGE_EXACT_KEYS = ['feedback_settings', 'habit_sync_pending'];

/**
 * Clear all local Dexie tables (all 27 tables) and HabitFlow localStorage keys.
 */
function shouldClearStorageKey(key: string | null, preserveTheme: boolean): key is string {
  if (!key) return false;
  if (LOCAL_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))) return true;
  if (LOCAL_STORAGE_EXACT_KEYS.includes(key)) return true;
  return !preserveTheme && key === 'theme';
}

function clearHabitFlowLocalStorage(preserveTheme: boolean): void {
  if (typeof localStorage === 'undefined') return;
  const keysToRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (shouldClearStorageKey(key, preserveTheme)) keysToRemove.push(key);
  }
  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

export async function clearAllLocalData(options?: { preserveTheme?: boolean }): Promise<void> {
  const clearOps: Promise<void>[] = [];
  for (const tableName of [...ALL_DEXIE_TABLE_NAMES, ...LOCAL_ONLY_DEXIE_TABLE_NAMES]) {
    const table = (db as unknown as Record<string, { clear?: () => Promise<void> }>)[tableName];
    if (table && typeof table.clear === 'function') clearOps.push(table.clear());
  }
  await Promise.all(clearOps);
  clearHabitFlowLocalStorage(Boolean(options?.preserveTheme));
}

async function countDuplicatesBy<T>(rows: T[], getKey: (row: T) => string): Promise<number> {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const key = getKey(row);
    if (seen.has(key)) {
      duplicates++;
    } else {
      seen.add(key);
    }
  }
  return duplicates;
}

/**
 * Clean up duplicate habit completions (same habitId + date).
 */
export async function cleanupDuplicateCompletions(): Promise<number> {
  const allCompletions = await db.completions.toArray();
  const seen = new Map<string, string>();
  const duplicateIds: string[] = [];

  for (const completion of allCompletions) {
    const key = `${completion.habitId}-${completion.date}`;
    if (seen.has(key)) {
      duplicateIds.push(completion.id);
    } else {
      seen.set(key, completion.id);
    }
  }

  if (duplicateIds.length > 0) {
    await db.completions.bulkDelete(duplicateIds);
  }

  return duplicateIds.length;
}

/**
 * Get count of duplicate completions without removing them.
 */
export async function countDuplicateCompletions(): Promise<number> {
  const allCompletions = await db.completions.toArray();
  return countDuplicatesBy(allCompletions, (c) => `${c.habitId}-${c.date}`);
}

/**
 * Clean up duplicate habits (same name + category) and re-parent completions.
 */
function groupRowsByKey<T>(rows: T[], getKey: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = getKey(row);
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

async function collectHabitDuplicateOps(
  habits: Array<{ id: string; createdAt: string }>,
  duplicateHabitIds: string[],
  completionUpdates: Array<{ id: string; habitId: string }>,
  completionDeletes: string[]
) {
  const sorted = [...habits].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const [keep, ...duplicates] = sorted;
  const keepCompletions = await db.completions.where('habitId').equals(keep.id).toArray();
  const keepDates = new Set(keepCompletions.map((c) => c.date));

  for (const duplicate of duplicates) {
    duplicateHabitIds.push(duplicate.id);
    const dupCompletions = await db.completions.where('habitId').equals(duplicate.id).toArray();
    for (const completion of dupCompletions) {
      if (!keepDates.has(completion.date)) {
        keepDates.add(completion.date);
        completionUpdates.push({ id: completion.id, habitId: keep.id });
      } else {
        completionDeletes.push(completion.id);
      }
    }
  }
}

async function applyHabitCleanupTransaction(
  duplicateHabitIds: string[],
  completionUpdates: Array<{ id: string; habitId: string }>,
  completionDeletes: string[]
) {
  const hasChanges = duplicateHabitIds.length > 0 || completionUpdates.length > 0 || completionDeletes.length > 0;
  if (!hasChanges) return;
  await db.transaction('rw', [db.habits, db.completions], async () => {
    for (const upd of completionUpdates) await db.completions.update(upd.id, { habitId: upd.habitId });
    if (completionDeletes.length > 0) await db.completions.bulkDelete(completionDeletes);
    if (duplicateHabitIds.length > 0) await db.habits.bulkDelete(duplicateHabitIds);
  });
}

export async function cleanupDuplicateHabits(): Promise<number> {
  const allHabits = await db.habits.toArray();
  const habitMap = groupRowsByKey(allHabits, (h) => `${h.name}-${h.category}`);

  const duplicateHabitIds: string[] = [];
  const completionUpdates: Array<{ id: string; habitId: string }> = [];
  const completionDeletes: string[] = [];

  for (const habits of habitMap.values()) {
    if (habits.length <= 1) continue;
    await collectHabitDuplicateOps(habits, duplicateHabitIds, completionUpdates, completionDeletes);
  }

  await applyHabitCleanupTransaction(duplicateHabitIds, completionUpdates, completionDeletes);
  return duplicateHabitIds.length;
}

export async function countDuplicateHabits(): Promise<number> {
  const allHabits = await db.habits.toArray();
  return countDuplicatesBy(allHabits, (h) => `${h.name}-${h.category}`);
}

async function collectGoalDuplicateOps(
  goals: Array<{ id: string; createdAt: string }>,
  duplicateGoalIds: string[],
  milestoneUpdates: Array<{ id: string; goalId: string }>
) {
  const sorted = [...goals].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const [keep, ...duplicates] = sorted;
  for (const duplicate of duplicates) {
    duplicateGoalIds.push(duplicate.id);
    const milestones = await db.milestones.where('goalId').equals(duplicate.id).toArray();
    milestones.forEach((m) => milestoneUpdates.push({ id: m.id, goalId: keep.id }));
  }
}

async function applyGoalCleanupTransaction(
  duplicateGoalIds: string[],
  milestoneUpdates: Array<{ id: string; goalId: string }>
) {
  if (duplicateGoalIds.length === 0 && milestoneUpdates.length === 0) return;
  await db.transaction('rw', [db.goals, db.milestones], async () => {
    for (const upd of milestoneUpdates) await db.milestones.update(upd.id, { goalId: upd.goalId });
    if (duplicateGoalIds.length > 0) await db.goals.bulkDelete(duplicateGoalIds);
  });
}

export async function cleanupDuplicateGoals(): Promise<number> {
  const allGoals = await db.goals.toArray();
  const goalMap = groupRowsByKey(allGoals, (g) => g.title.toLowerCase());

  const duplicateGoalIds: string[] = [];
  const milestoneUpdates: Array<{ id: string; goalId: string }> = [];

  for (const goals of goalMap.values()) {
    if (goals.length <= 1) continue;
    await collectGoalDuplicateOps(goals, duplicateGoalIds, milestoneUpdates);
  }

  await applyGoalCleanupTransaction(duplicateGoalIds, milestoneUpdates);
  return duplicateGoalIds.length;
}

export async function countDuplicateGoals(): Promise<number> {
  const allGoals = await db.goals.toArray();
  return countDuplicatesBy(allGoals, (g) => g.title.toLowerCase());
}

async function runDuplicateSummary(tasks: [() => Promise<number>, () => Promise<number>, () => Promise<number>]) {
  const [habits, goals, completions] = await Promise.all(tasks.map((fn) => fn()));
  return { habits, goals, completions };
}

export function cleanupAllDuplicates() {
  return runDuplicateSummary([cleanupDuplicateHabits, cleanupDuplicateGoals, cleanupDuplicateCompletions]);
}

export function countAllDuplicates() {
  return runDuplicateSummary([countDuplicateHabits, countDuplicateGoals, countDuplicateCompletions]);
}
