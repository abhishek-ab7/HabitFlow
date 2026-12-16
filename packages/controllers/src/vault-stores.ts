import { SYNC_TABLE_NAMES, FINANCE_TABLE_NAMES, FITNESS_TABLES, type SyncTableName } from '@habitflow/storage';
import { useHabitStore } from './stores/habit-store';
import { useTaskStore } from './stores/task-store';
import { useGoalStore } from './stores/goal-store';
import { useMoodStore } from './stores/mood-store';
import { useUserSettingsStore } from './stores/user-settings-store';
import { usePomodoroStore } from './stores/pomodoro-store';
import { useFitnessStore } from './stores/fitness-store';
import { useFinanceStore } from './stores/finance-store';
import { useSyncStatusStore } from './stores/sync-status-store';

export async function hydrateVaultStores(tables: readonly SyncTableName[] = SYNC_TABLE_NAMES): Promise<void> {
  const changed = new Set(tables);
  const pending: Promise<unknown>[] = [];
  if (changed.has('userSettings')) pending.push(useUserSettingsStore.getState().loadSettings());
  if (changed.has('tasks')) pending.push(useTaskStore.getState().loadTasks());
  if (changed.has('moodLogs')) pending.push(useMoodStore.getState().loadMoodLogs());
  if (changed.has('habits') || changed.has('completions')) pending.push(useHabitStore.getState().loadHabits(tables));
  if (changed.has('goals') || changed.has('milestones')) pending.push(useGoalStore.getState().loadGoals(tables));
  const finance = tables.filter((t) => FINANCE_TABLE_NAMES.includes(t));
  const fitness = tables.filter((t) => FITNESS_TABLES.includes(t));
  if (finance.length) pending.push(useFinanceStore.getState().loadFinance(finance));
  if (fitness.length) pending.push(useFitnessStore.getState().loadFitness(fitness));
  await Promise.all(pending);
}

export function resetVaultStores(): void {
  useUserSettingsStore.getState().resetStore();
  useHabitStore.getState().resetStore();
  useTaskStore.getState().resetStore();
  useGoalStore.getState().resetStore();
  useMoodStore.getState().resetStore();
  useFinanceStore.getState().resetStore();
  useFitnessStore.getState().resetStore();
  usePomodoroStore.getState().resetStore();
  useSyncStatusStore.getState().resetSyncStatus();
}
