/* eslint-disable @typescript-eslint/no-explicit-any */
import { generateUuid } from '@habitflow/core';
import type { Goal, Habit, HabitCompletion, Milestone, MoodLog } from '@habitflow/core';

const pickField = <T>(r: Record<string, any>, k: string, fb: T): T =>
  Object.prototype.hasOwnProperty.call(r, k) ? (r[k] ?? undefined) : fb;
const orFb = <T>(v: unknown, fb: T): T => (v as T) || fb;
const pickFlag = (v: unknown, fb: boolean): boolean => (typeof v === 'boolean' ? v : fb);
const pickLocalOrRemoteFlag = (rv: unknown, lv: unknown, def: boolean): boolean =>
  typeof rv === 'boolean' ? rv : typeof lv === 'boolean' ? lv : def;

// 1. HABITS
export function mapHabitToLegacyRow(userId: string, h: Habit): Record<string, unknown> {
  return {
    id: h.id, user_id: userId, name: h.name, icon: h.icon ?? '✓', category: h.category,
    target_days: h.targetDaysPerWeek, is_archived: h.archived, order_index: h.order,
    is_quantitative: h.isQuantitative ?? false, target_value: h.targetValue ?? 0,
    unit: h.unit ?? '', generation_counter: h.generationCounter ?? 1,
    updated_at: h.updatedAt || new Date().toISOString(),
  };
}

export function mapHabitToRemoteRow(userId: string, h: Habit): Record<string, unknown> {
  return {
    ...mapHabitToLegacyRow(userId, h),
    frequency_type: h.frequencyType ?? (h.targetDaysPerWeek < 7 ? 'weekly_flexible' : 'daily'),
    scheduled_days: h.scheduledDays ?? null, interval_days: h.intervalDays ?? null,
    allow_bonus_completions: h.allowBonusCompletions ?? true, auto_track_rule: h.autoTrackRule ?? null,
    polarity: h.polarity ?? 'build', anchor_block: h.anchorBlock ?? null, metadata: h.metadata || null,
  };
}

export function mapRemoteToLocalHabit(remote: any, local: Habit | undefined): Habit {
  const nowIso = new Date().toISOString();
  const targetDays = remote.target_days ?? 7;
  return {
    id: remote.id, userId: remote.user_id, name: remote.name, icon: remote.icon, category: remote.category,
    targetDaysPerWeek: targetDays,
    frequencyType: remote.frequency_type ?? local?.frequencyType ?? (targetDays < 7 ? 'weekly_flexible' : 'daily'),
    scheduledDays: pickField(remote, 'scheduled_days', local?.scheduledDays),
    intervalDays: pickField(remote, 'interval_days', local?.intervalDays),
    allowBonusCompletions: remote.allow_bonus_completions ?? local?.allowBonusCompletions ?? true,
    autoTrackRule: pickField(remote, 'auto_track_rule', local?.autoTrackRule),
    polarity: pickField(remote, 'polarity', local?.polarity) ?? 'build',
    anchorBlock: pickField(remote, 'anchor_block', local?.anchorBlock),
    metadata: pickField(remote, 'metadata', local?.metadata),
    archived: remote.is_archived, order: remote.order_index, isQuantitative: remote.is_quantitative,
    targetValue: remote.target_value, unit: remote.unit, generationCounter: remote.generation_counter ?? 1,
    createdAt: remote.created_at ?? remote.updated_at ?? nowIso, updatedAt: remote.updated_at, isDirty: false,
  };
}

// 2. COMPLETIONS
export function mapCompletionToRemoteRow(userId: string, c: HabitCompletion): Record<string, unknown> {
  const fallbackStatus = c.skipped ? 'rest' : c.completed ? 'completed' : null;
  return {
    id: c.id, user_id: userId, habit_id: c.habitId, date: c.date, completed: c.completed,
    status: c.status ?? fallbackStatus, skipped: c.skipped ?? c.status === 'rest',
    rest_reason: c.restReason ?? null, notes: c.note ?? null, value: c.value ?? 0,
    generation_counter: c.generationCounter || 1, updated_at: c.updatedAt || new Date().toISOString(),
  };
}

export function mapRemoteToLocalCompletion(remote: any, local: HabitCompletion | undefined): HabitCompletion {
  const isRest =
    remote.status === 'rest' || remote.skipped === true || Boolean(remote.rest_reason) ||
    /^rest day\b/i.test(String(remote.notes || ''));
  const rawRestReason = pickField(remote, 'rest_reason', local?.restReason);
  return {
    id: remote.id, userId: remote.user_id, habitId: remote.habit_id, date: remote.date,
    completed: isRest ? false : remote.completed,
    status: remote.status || (isRest ? 'rest' : remote.completed ? 'completed' : undefined),
    skipped: isRest, restReason: rawRestReason || (isRest ? 'Low-Energy Day' : undefined),
    note: remote.notes || undefined, value: remote.value || 0,
    generationCounter: remote.generation_counter || 1, updatedAt: remote.updated_at, isDirty: false,
  };
}

// 3. GOALS
export function mapGoalToRemoteRow(userId: string, goal: Goal): Record<string, unknown> {
  return {
    id: goal.id, user_id: userId, title: goal.title, description: goal.description || null,
    category: goal.areaOfLife, priority: goal.priority, status: goal.status,
    target_date: goal.deadline, is_focus: goal.isFocus, is_archived: goal.archived,
    financial_link: goal.financialLink || null, fitness_link: goal.fitnessLink || null,
    metadata: goal.metadata || null, generation_counter: goal.generationCounter || 1,
    updated_at: goal.updatedAt || new Date().toISOString(),
  };
}

export function mapRemoteToLocalGoal(remote: any, local: Goal | undefined): Goal {
  const createdAt = remote.created_at || new Date().toISOString();
  return {
    id: remote.id, userId: remote.user_id, title: remote.title, description: remote.description || undefined,
    areaOfLife: remote.category, priority: remote.priority || 'medium', status: remote.status || 'not_started',
    deadline: remote.target_date, isFocus: remote.is_focus || false, archived: remote.is_archived || false,
    financialLink: pickField(remote, 'financial_link', local?.financialLink),
    fitnessLink: pickField(remote, 'fitness_link', local?.fitnessLink),
    metadata: pickField(remote, 'metadata', local?.metadata),
    generationCounter: remote.generation_counter || 1, updatedAt: remote.updated_at,
    startDate: createdAt, createdAt, isDirty: false,
  };
}

// 4. MILESTONES
export function mapMilestoneToRemoteRow(userId: string, m: Milestone): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: m.id, user_id: userId, goal_id: m.goalId, title: m.title, is_completed: m.completed,
    completed_at: m.completedAt || null, order_index: m.order,
    generation_counter: m.generationCounter || 1, created_at: m.createdAt || now, updated_at: m.updatedAt || now,
  };
}

export function mapRemoteToLocalMilestone(remote: any): Milestone {
  return {
    id: remote.id, userId: remote.user_id, goalId: remote.goal_id, title: remote.title,
    completed: remote.is_completed || false, completedAt: remote.completed_at || undefined,
    order: remote.order_index || 0, generationCounter: remote.generation_counter || 1,
    createdAt: remote.created_at, updatedAt: remote.updated_at, isDirty: false,
  };
}

// 5. TASKS
export function mapTaskToRemoteRow(userId: string, task: any): Record<string, unknown> {
  const nowIso = new Date().toISOString();
  return {
    id: task.id, user_id: userId, title: task.title, description: task.description ?? null,
    notes: task.notes ?? null, status: task.status, priority: task.priority, due_date: task.due_date,
    goal_id: task.goal_id ?? null, parent_task_id: task.parentTaskId ?? null, depth: task.depth ?? 0,
    tags: task.tags ?? [], metadata: task.metadata ?? {}, recurrence_rule: task.recurrenceRule ?? '',
    estimated_time: task.estimatedTime ?? 0, actual_time: task.actualTime ?? 0,
    is_urgent: task.isUrgent ?? false, is_important: task.isImportant ?? false,
    generation_counter: task.generationCounter ?? 1, created_at: task.created_at ?? nowIso,
    updated_at: task.updated_at ?? nowIso,
  };
}

export function mapRemoteToLocalTask(
  remote: any,
  existingMetadata?: unknown,
  userIdOverride?: string
): Record<string, unknown> {
  return {
    id: remote.id, userId: userIdOverride ?? remote.user_id, title: remote.title,
    description: remote.description ?? null, notes: remote.notes ?? null, status: remote.status,
    priority: remote.priority ?? 'medium', due_date: remote.due_date, goal_id: remote.goal_id,
    parentTaskId: remote.parent_task_id ?? null, depth: remote.depth ?? 0, tags: remote.tags ?? [],
    metadata: remote.metadata ?? existingMetadata ?? {}, recurrenceRule: remote.recurrence_rule ?? '',
    estimatedTime: remote.estimated_time ?? 0, actualTime: remote.actual_time ?? 0,
    isUrgent: remote.is_urgent ?? false, isImportant: remote.is_important ?? false,
    generationCounter: remote.generation_counter ?? 1, created_at: remote.created_at,
    updated_at: remote.updated_at ?? remote.created_at, isDirty: false,
  };
}

// 6. USER SETTINGS
const VALID_ACCENTS = ['mint', 'cobalt', 'forest', 'ink'];

export function buildRemoteSettingsPayload(
  userId: string,
  settings: Record<string, unknown>
): Record<string, unknown> {
  return {
    user_id: userId, user_name: orFb(settings.userName, null), avatar_id: orFb(settings.avatarId, 'avatar-1'),
    week_start_day: Number(settings.weekStartsOn ?? 0), default_category: orFb(settings.defaultCategory, 'health'),
    accent: orFb(settings.accent, 'mint'), xp: orFb(settings.xp, 0), level: orFb(settings.level, 1),
    gems: orFb(settings.gems, 0), streak_shield: orFb(settings.streakShield, 0), stats: orFb(settings.stats, null),
    unlocked_themes: Array.isArray(settings.unlockedThemes) ? settings.unlockedThemes : [],
    motivation_text: orFb(settings.motivation_text, null), dashboard_layout: orFb(settings.dashboardLayout, null),
    generation_counter: orFb(settings.generationCounter, 1),
    updated_at: orFb(settings.updatedAt, new Date().toISOString()),
    show_fitness: pickFlag(settings.showFitness, true), show_finance: pickFlag(settings.showFinance, true),
    show_tasks: pickFlag(settings.showTasks, true), show_goals: pickFlag(settings.showGoals, true),
    show_milestones: pickFlag(settings.showMilestones, true), habit_only_mode: pickFlag(settings.habitOnlyMode, false),
  };
}

export function mapRemoteSettingsToLocal(
  remoteData: Record<string, unknown>,
  local: Record<string, unknown> | undefined,
  userId: string
): Record<string, unknown> {
  const now = new Date().toISOString();
  const accent =
    typeof remoteData.accent === 'string' && VALID_ACCENTS.includes(remoteData.accent)
      ? remoteData.accent
      : orFb(local?.accent, 'mint');

  return {
    id: orFb(local?.id, generateUuid()), userId, theme: orFb(local?.theme, 'system'), accent,
    userName: orFb(remoteData.user_name, undefined), weekStartsOn: Number(remoteData.week_start_day ?? 0),
    showMotivationalQuotes: pickFlag(remoteData.show_motivational_quotes, true),
    defaultCategory: orFb(remoteData.default_category, 'health'),
    xp: orFb(remoteData.xp, 0), level: orFb(remoteData.level, 1), gems: orFb(remoteData.gems, 0),
    streakShield: orFb(remoteData.streak_shield, 0), avatarId: orFb(remoteData.avatar_id, 'avatar-1'),
    stats: orFb(remoteData.stats, undefined), unlockedThemes: orFb(remoteData.unlocked_themes, []),
    motivation_text: orFb(remoteData.motivation_text, ''), dashboardLayout: orFb(remoteData.dashboard_layout, undefined),
    showFitness: pickLocalOrRemoteFlag(remoteData.show_fitness, local?.showFitness, true),
    showFinance: pickLocalOrRemoteFlag(remoteData.show_finance, local?.showFinance, true),
    showTasks: pickLocalOrRemoteFlag(remoteData.show_tasks, local?.showTasks, true),
    showGoals: pickLocalOrRemoteFlag(remoteData.show_goals, local?.showGoals, true),
    showMilestones: pickLocalOrRemoteFlag(remoteData.show_milestones, local?.showMilestones, true),
    habitOnlyMode: pickLocalOrRemoteFlag(remoteData.habit_only_mode, local?.habitOnlyMode, false),
    generationCounter: orFb(remoteData.generation_counter, 1),
    createdAt: orFb(remoteData.created_at, now), updatedAt: orFb(remoteData.updated_at, now), isDirty: false,
  };
}

// 7. MOOD LOGS
export function mapMoodLogToRemoteRow(userId: string, m: MoodLog): Record<string, unknown> {
  const now = new Date().toISOString();
  return {
    id: m.id, user_id: userId, date: m.date, mood: m.mood,
    generation_counter: m.generationCounter || 1, created_at: m.createdAt || now, updated_at: m.updatedAt || now,
  };
}

export function mapRemoteToLocalMoodLog(remote: any): MoodLog {
  return {
    id: remote.id, userId: remote.user_id, date: remote.date, mood: remote.mood,
    generationCounter: remote.generation_counter || 1, createdAt: remote.created_at,
    updatedAt: remote.updated_at, isDirty: false,
  };
}
