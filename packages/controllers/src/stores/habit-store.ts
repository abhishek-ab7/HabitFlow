import { create } from 'zustand';
import {
  calculateHabitStats,
  generateUuid,
  getIstIsoDate,
  getNowIso,
  type CompletionStatus,
  type Habit,
  type HabitCompletion,
  type HabitFormData,
  type HabitStats,
} from '@habitflow/core';
import { getControllersRuntime, notifyRuntimeSync, resolveRuntimeUserId } from '../runtime';

export interface TodayHabitProgress {
  date: string;
  totalActive: number;
  completedCount: number;
  restCount: number;
  frozenCount: number;
  completionRate: number;
}

export interface HabitStoreState {
  habits: Habit[];
  completions: HabitCompletion[];
  isLoading: boolean;
  error: string | null;

  loadHabits: () => Promise<void>;
  createHabit: (data: HabitFormData) => Promise<Habit>;
  editHabit: (id: string, patch: Partial<Habit>) => Promise<Habit | undefined>;
  archiveHabit: (id: string, archived?: boolean) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  reorderHabits: (orderedIds: string[]) => Promise<void>;
  toggleCompletion: (habitId: string, date?: string) => Promise<HabitCompletion>;
  setRestDay: (habitId: string, date?: string, reason?: string) => Promise<HabitCompletion>;
  freezeHabitDay: (habitId: string, date?: string) => Promise<HabitCompletion>;
  setCompletionValue: (habitId: string, value: number, date?: string) => Promise<HabitCompletion>;
  setCompletionNote: (habitId: string, note: string, date?: string) => Promise<HabitCompletion>;
  getHabitStats: (habitId: string, referenceDate?: Date) => HabitStats | null;
  getTodayProgress: (date?: string) => TodayHabitProgress;
  resetStore: () => void;
}

async function upsertHabitCompletion(
  state: HabitStoreState,
  set: (fn: (s: HabitStoreState) => Partial<HabitStoreState>) => void,
  habitId: string,
  date: string,
  patch: Partial<HabitCompletion> & { completed: boolean; status: CompletionStatus }
): Promise<HabitCompletion> {
  const { db } = getControllersRuntime();
  const userId = resolveRuntimeUserId();
  const table = db.getTable<HabitCompletion>('completions');
  const cleanDate = date.slice(0, 10);
  const now = getNowIso();

  const existing = state.completions.find((c) => c.habitId === habitId && c.date === cleanDate);
  if (existing) {
    const changes: Partial<HabitCompletion> = { ...patch, updatedAt: now };
    await table.update(existing.id, changes);
    const updated: HabitCompletion = { ...existing, ...changes };
    set((s) => ({
      completions: s.completions.map((c) => (c.id === existing.id ? updated : c)),
    }));
    notifyRuntimeSync('all');
    return updated;
  }

  const created: HabitCompletion = {
    id: generateUuid(),
    userId,
    habitId,
    date: cleanDate,
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
  await table.add(created);
  set((s) => ({ completions: [...s.completions, created] }));
  notifyRuntimeSync('all');
  return created;
}

export const useHabitStore = create<HabitStoreState>((set, get) => ({
  habits: [],
  completions: [],
  isLoading: false,
  error: null,

  loadHabits: async () => {
    set({ isLoading: true, error: null });
    try {
      const { db } = getControllersRuntime();
      const userId = resolveRuntimeUserId();
      const [habits, completions] = await Promise.all([
        db.getTable<Habit>('habits').whereEquals('userId', userId),
        db.getTable<HabitCompletion>('completions').whereEquals('userId', userId),
      ]);
      const sortedHabits = [...habits].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      set({ habits: sortedHabits, completions, isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load habits';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  createHabit: async (data) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const table = db.getTable<Habit>('habits');
    const now = getNowIso();
    const maxOrder = get().habits.reduce((max, h) => Math.max(max, h.order ?? 0), -1);

    const habit: Habit = {
      id: generateUuid(),
      userId,
      name: data.name.trim(),
      category: data.category,
      targetDaysPerWeek: data.targetDaysPerWeek,
      frequencyType: data.frequencyType ?? 'daily',
      scheduledDays: data.scheduledDays,
      intervalDays: data.intervalDays,
      allowBonusCompletions: data.allowBonusCompletions,
      autoTrackRule: data.autoTrackRule,
      polarity: data.polarity ?? 'build',
      anchorBlock: data.anchorBlock,
      icon: data.icon,
      isQuantitative: data.isQuantitative,
      targetValue: data.targetValue,
      unit: data.unit,
      difficulty: data.difficulty,
      metadata: data.metadata,
      createdAt: now,
      updatedAt: now,
      archived: false,
      order: maxOrder + 1,
    };

    await table.add(habit);
    set((s) => ({ habits: [...s.habits, habit] }));
    notifyRuntimeSync('all');
    return habit;
  },

  editHabit: async (id, patch) => {
    const { db } = getControllersRuntime();
    const existing = get().habits.find((h) => h.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const changes: Partial<Habit> = { ...patch, updatedAt: now };
    await db.getTable<Habit>('habits').update(id, changes);
    const updated: Habit = { ...existing, ...changes };
    set((s) => ({
      habits: s.habits.map((h) => (h.id === id ? updated : h)),
    }));
    notifyRuntimeSync('all');
    return updated;
  },

  archiveHabit: async (id, archived = true) => {
    const now = getNowIso();
    await get().editHabit(id, {
      archived,
      archivedAt: archived ? now : undefined,
    });
  },

  deleteHabit: async (id) => {
    const { db, recordPermanentDeletion } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    await recordPermanentDeletion?.('habits', [id]);
    await db.transaction(['habits', 'completions'], async () => {
      const children = await db.completions.whereEquals('habitId', id);
      await db.completions.bulkDelete(children.filter((c) => c.userId === userId).map((c) => c.id));
      await db.habits.delete(id);
    });
    set((s) => ({
      habits: s.habits.filter((h) => h.id !== id),
      completions: s.completions.filter((c) => c.habitId !== id),
    }));
    notifyRuntimeSync('all');
  },

  reorderHabits: async (orderedIds) => {
    const { db } = getControllersRuntime();
    const table = db.getTable<Habit>('habits');
    const now = getNowIso();
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));

    await Promise.all(
      orderedIds.map((id, idx) => table.update(id, { order: idx, updatedAt: now }))
    );

    set((s) => ({
      habits: s.habits
        .map((h) => (orderMap.has(h.id) ? { ...h, order: orderMap.get(h.id)!, updatedAt: now } : h))
        .sort((a, b) => a.order - b.order),
    }));
    notifyRuntimeSync('all');
  },

  toggleCompletion: async (habitId, date = getIstIsoDate()) => {
    const cleanDate = date.slice(0, 10);
    const existing = get().completions.find((c) => c.habitId === habitId && c.date === cleanDate);
    const nextCompleted = !(existing?.completed && existing.status !== 'rest' && existing.status !== 'frozen');
    return upsertHabitCompletion(get(), set, habitId, cleanDate, {
      completed: nextCompleted,
      status: nextCompleted ? 'completed' : 'missed',
      skipped: false,
    });
  },

  setRestDay: async (habitId, date = getIstIsoDate(), reason) => {
    return upsertHabitCompletion(get(), set, habitId, date, {
      completed: false,
      status: 'rest',
      skipped: true,
      restReason: reason,
    });
  },

  freezeHabitDay: async (habitId, date = getIstIsoDate()) => {
    return upsertHabitCompletion(get(), set, habitId, date, {
      completed: false,
      status: 'frozen',
      skipped: true,
    });
  },

  setCompletionValue: async (habitId, value, date = getIstIsoDate()) => {
    const habit = get().habits.find((h) => h.id === habitId);
    const target = habit?.targetValue ?? 1;
    const isCompleted = value >= target;
    return upsertHabitCompletion(get(), set, habitId, date, {
      value,
      completed: isCompleted,
      status: isCompleted ? 'completed' : 'missed',
      skipped: false,
    });
  },

  setCompletionNote: async (habitId, note, date = getIstIsoDate()) => {
    const cleanDate = date.slice(0, 10);
    const existing = get().completions.find((c) => c.habitId === habitId && c.date === cleanDate);
    return upsertHabitCompletion(get(), set, habitId, cleanDate, {
      completed: existing?.completed ?? false,
      status: existing?.status ?? (existing?.completed ? 'completed' : 'missed'),
      note,
    });
  },

  getHabitStats: (habitId, referenceDate = new Date()) => {
    const habit = get().habits.find((h) => h.id === habitId);
    if (!habit) return null;
    return calculateHabitStats(habit, get().completions, referenceDate);
  },

  getTodayProgress: (date = getIstIsoDate()) => {
    const cleanDate = date.slice(0, 10);
    const activeHabits = get().habits.filter((h) => !h.archived);
    const activeIds = new Set(activeHabits.map((h) => h.id));
    const dayLogs = get().completions.filter((c) => c.date === cleanDate && activeIds.has(c.habitId));

    const completedCount = dayLogs.filter((c) => c.completed || c.status === 'completed').length;
    const restCount = dayLogs.filter((c) => c.status === 'rest').length;
    const frozenCount = dayLogs.filter((c) => c.status === 'frozen').length;
    const denominator = Math.max(0, activeHabits.length - restCount - frozenCount);
    const completionRate =
      denominator > 0 ? Math.min(100, Math.round((completedCount / denominator) * 100)) : 0;

    return {
      date: cleanDate,
      totalActive: activeHabits.length,
      completedCount,
      restCount,
      frozenCount,
      completionRate,
    };
  },

  resetStore: () => set({ habits: [], completions: [], isLoading: false, error: null }),
}));
