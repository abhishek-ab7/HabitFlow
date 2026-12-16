import type { SyncTableName } from '@habitflow/storage';
import { markDeleted } from '../vault-mutations';
import { create } from 'zustand';
import {
  calculateGoalStats,
  generateUuid,
  getNowIso,
  type Goal,
  type GoalFormData,
  type GoalStats,
  type Milestone,
  type MilestoneFormData,
} from '@habitflow/core';
import { getControllersRuntime, loadTableFields, resolveRuntimeUserId } from '../runtime';

export interface GoalStoreState {
  goals: Goal[];
  milestones: Milestone[];
  isLoading: boolean;
  error: string | null;

  loadGoals: (tables?: readonly SyncTableName[]) => Promise<void>;
  createGoal: (data: GoalFormData) => Promise<Goal>;
  editGoal: (id: string, patch: Partial<Goal>) => Promise<Goal | undefined>;
  deleteGoal: (id: string) => Promise<void>;
  toggleFocus: (id: string) => Promise<Goal | undefined>;
  addMilestone: (goalId: string, data: MilestoneFormData) => Promise<Milestone>;
  editMilestone: (milestoneId: string, title: string) => Promise<Milestone | undefined>;
  toggleMilestone: (milestoneId: string) => Promise<Milestone | undefined>;
  deleteMilestone: (milestoneId: string) => Promise<void>;
  getGoalMilestones: (goalId: string) => Milestone[];
  getGoalStats: (goalId: string, referenceDate?: Date) => GoalStats | null;
  resetStore: () => void;
}

export const useGoalStore = create<GoalStoreState>((set, get) => ({
  goals: [],
  milestones: [],
  isLoading: false,
  error: null,

  loadGoals: async (tables) => {
    set({ isLoading: true, error: null });
    try {
      const uid = resolveRuntimeUserId();
      const db = getControllersRuntime().db;
      const fields = await loadTableFields<GoalStoreState>({
        goals: async () => ({ goals: await db.getTable<Goal>('goals').getActive(uid) }),
        milestones: async () => ({ milestones: (await db.getTable<Milestone>('milestones').getActive(uid)).sort((a, b) => a.order - b.order) }),
      }, tables);
      if (uid === resolveRuntimeUserId()) set({ ...fields, isLoading: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load goals';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  createGoal: async (data) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const now = getNowIso();

    const goal: Goal = {
      id: generateUuid(),
      userId,
      title: data.title.trim(),
      description: data.description,
      areaOfLife: data.areaOfLife,
      priority: data.priority,
      status: 'in_progress',
      startDate: data.startDate,
      deadline: data.deadline,
      isFocus: Boolean(data.isFocus),
      createdAt: now,
      updatedAt: now,
      archived: false,
      financialLink: data.financialLink,
      fitnessLink: data.fitnessLink,
    };

    const newMilestones: Milestone[] = (data.milestones ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .map((title, idx) => ({
        id: generateUuid(),
        userId,
        goalId: goal.id,
        title,
        completed: false,
        order: idx,
        createdAt: now,
        updatedAt: now,
      }));

    await db.transaction(['goals', 'milestones'], async (tx) => {
      await tx.getTable<Goal>('goals').add(goal);
      if (newMilestones.length > 0) {
        await tx.getTable<Milestone>('milestones').bulkAdd(newMilestones);
      }
    });

    set((s) => ({
      goals: [...s.goals, goal],
      milestones: [...s.milestones, ...newMilestones],
    }));
    return goal;
  },

  editGoal: async (id, patch) => {
    const { db } = getControllersRuntime();
    const existing = get().goals.find((g) => g.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const changes: Partial<Goal> = { ...patch, updatedAt: now };
    await db.getTable<Goal>('goals').update(id, changes);
    const updated: Goal = { ...existing, ...changes };
    set((s) => ({ goals: s.goals.map((g) => (g.id === id ? updated : g)) }));
    return updated;
  },

  deleteGoal: async (id) => {
    const { db } = getControllersRuntime();
    await db.transaction(['goals', 'milestones'], async (tx) => {
      const children = await tx.milestones.whereEquals('goalId', id);
      await markDeleted(tx, 'milestones', children.map((row) => row.id));
      await markDeleted(tx, 'goals', [id]);
    });

    set((s) => ({
      goals: s.goals.filter((g) => g.id !== id),
      milestones: s.milestones.filter((m) => m.goalId !== id),
    }));
  },

  toggleFocus: async (id) => {
    const existing = get().goals.find((g) => g.id === id);
    if (!existing) return undefined;
    return get().editGoal(id, { isFocus: !existing.isFocus });
  },

  addMilestone: async (goalId, data) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const now = getNowIso();
    const existing = get().milestones.filter((m) => m.goalId === goalId);
    const maxOrder = existing.reduce((max, m) => Math.max(max, m.order), -1);

    const milestone: Milestone = {
      id: generateUuid(),
      userId,
      goalId,
      title: data.title.trim(),
      completed: false,
      deadline: data.deadline,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
    };

    await db.getTable<Milestone>('milestones').add(milestone);
    set((s) => ({ milestones: [...s.milestones, milestone] }));
    return milestone;
  },

  editMilestone: async (milestoneId, title) => {
    const cleanTitle = title.trim();
    const existing = get().milestones.find((m) => m.id === milestoneId);
    if (!existing || !cleanTitle) return undefined;
    const now = getNowIso();
    const changes = { title: cleanTitle, updatedAt: now };
    await getControllersRuntime().db.getTable<Milestone>('milestones').update(milestoneId, changes);
    const updated: Milestone = { ...existing, ...changes };
    set((s) => ({
      milestones: s.milestones.map((m) => (m.id === milestoneId ? updated : m)),
    }));
    return updated;
  },

  toggleMilestone: async (milestoneId) => {
    const { db } = getControllersRuntime();
    const existing = get().milestones.find((m) => m.id === milestoneId);
    if (!existing) return undefined;
    const now = getNowIso();
    const nextCompleted = !existing.completed;
    const changes: Partial<Milestone> = {
      completed: nextCompleted,
      completedAt: nextCompleted ? now : undefined,
      updatedAt: now,
    };
    await db.getTable<Milestone>('milestones').update(milestoneId, changes);
    const updated: Milestone = { ...existing, ...changes };
    set((s) => ({
      milestones: s.milestones.map((m) => (m.id === milestoneId ? updated : m)),
    }));
    return updated;
  },

  deleteMilestone: async (milestoneId) => {
    const { db } = getControllersRuntime();
    await markDeleted(db, 'milestones', [milestoneId]);
    set((s) => ({ milestones: s.milestones.filter((m) => m.id !== milestoneId) }));
  },

  getGoalMilestones: (goalId) =>
    get()
      .milestones.filter((m) => m.goalId === goalId)
      .sort((a, b) => a.order - b.order),

  getGoalStats: (goalId, referenceDate = new Date()) => {
    const goal = get().goals.find((g) => g.id === goalId);
    if (!goal) return null;
    return calculateGoalStats(goal, get().milestones, referenceDate);
  },

  resetStore: () => set({ goals: [], milestones: [], isLoading: false, error: null }),
}));
