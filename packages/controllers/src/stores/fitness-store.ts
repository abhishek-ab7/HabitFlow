import { create } from 'zustand';
import {
  calculate7DayRollingWeight,
  calculateDailyFuelSummary,
  calculateSupplementStockAndRoi,
  generateUuid,
  getIstIsoDate,
  getNowIso,
  readTemplateConflictsFromKv,
  type FitnessDailyLog,
  type FitnessProfile,
  type MealLog,
  type MealTemplate,
  type SupplementInventory,
  type SupplementLog,
  type WorkoutDraft,
  type WorkoutSession,
  type WorkoutTemplate,
  type WorkoutTemplateConflictRecord,
} from '@habitflow/core';
import { getControllersRuntime, loadTableFields, resolveRuntimeUserId } from '../runtime';
import type {
  FinishWorkoutDraftResult,
  FitnessStoreState,
  WorkoutDraftSaveStatus,
} from './fitness-store-types';
import { createMobileWorkoutExtensions, mobileDraftQueue } from './fitness-workout-helpers';

export type { FinishWorkoutDraftResult, FitnessStoreState, WorkoutDraftSaveStatus };

const EMPTY_FITNESS = {
  profile: null as FitnessProfile | null,
  dailyLogs: [] as FitnessDailyLog[],
  mealTemplates: [] as MealTemplate[],
  mealLogs: [] as MealLog[],
  workoutSessions: [] as WorkoutSession[],
  workoutTemplates: [] as WorkoutTemplate[],
  workoutTemplateConflicts: [] as WorkoutTemplateConflictRecord[],
  activeWorkoutDraft: null as WorkoutDraft | null,
  draftOwnerUserId: null as string | null,
  draftHydrated: false,
  draftSaveStatus: 'idle' as const,
  draftSaveError: null as string | null,
  draftRecoveryPromptVisible: false,
  isFinishingDraft: false,
  supplementInventory: [] as SupplementInventory[],
  supplementLogs: [] as SupplementLog[],
};

export const useFitnessStore = create<FitnessStoreState>((set, get) => ({
  ...EMPTY_FITNESS,
  isLoading: false,
  error: null,

  loadFitness: async (tables) => {
    set({ isLoading: true, error: null });
    try {
      const uid = resolveRuntimeUserId();
      const db = getControllersRuntime().db;
      const fields = await loadTableFields<FitnessStoreState>({
        fitnessProfiles: async () => ({ profile: (await db.getTable<FitnessProfile>('fitnessProfiles').getActive(uid))[0] ?? null }),
        fitnessDailyLogs: async () => ({ dailyLogs: (await db.getTable<FitnessDailyLog>('fitnessDailyLogs').getActive(uid)).sort((a, b) => b.date.localeCompare(a.date)) }),
        mealTemplates: async () => ({ mealTemplates: (await db.getTable<MealTemplate>('mealTemplates').getActive(uid)).sort((a, b) => a.order - b.order) }),
        mealLogs: async () => ({ mealLogs: (await db.getTable<MealLog>('mealLogs').getActive(uid)).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)) }),
        workoutSessions: async () => ({
          workoutSessions: (await db.getTable<WorkoutSession>('workoutSessions').getActive(uid)).sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
          ),
        }),
        workoutTemplates: async () => ({
          workoutTemplates: (await db.getTable<WorkoutTemplate>('workoutTemplates').getActive(uid)).sort(
            (a, b) => b.updatedAt.localeCompare(a.updatedAt)
          ),
          workoutTemplateConflicts: await readTemplateConflictsFromKv(getControllersRuntime().kv, uid),
        }),
        supplementInventory: async () => ({ supplementInventory: await db.getTable<SupplementInventory>('supplementInventory').getActive(uid) }),
        supplementLogs: async () => ({ supplementLogs: (await db.getTable<SupplementLog>('supplementLogs').getActive(uid)).sort((a, b) => b.takenAt.localeCompare(a.takenAt)) }),
      }, tables);
      if (uid === resolveRuntimeUserId()) {
        const accountChanged = get().draftOwnerUserId !== null && get().draftOwnerUserId !== uid;
        if (accountChanged) mobileDraftQueue.invalidate();
        set({
          ...fields,
          ...(accountChanged
            ? {
                activeWorkoutDraft: null,
                draftOwnerUserId: null,
                draftHydrated: false,
                draftSaveStatus: 'idle' as const,
                draftSaveError: null,
                draftRecoveryPromptVisible: false,
              }
            : {}),
          isLoading: false,
        });
      }
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load fitness data', isLoading: false });
      throw err;
    }
  },

  upsertProfile: async (data) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const table = db.getTable<FitnessProfile>('fitnessProfiles');
    const now = getNowIso();
    const existing = get().profile;

    if (existing) {
      const changes: Partial<FitnessProfile> = { ...data, updatedAt: now };
      await table.update(existing.id, changes);
      const updated: FitnessProfile = { ...existing, ...changes };
      set({ profile: updated });
      return updated;
    }

    const created: FitnessProfile = {
      id: generateUuid(),
      userId,
      calorieTarget: data.calorieTarget ?? 2000,
      proteinTargetG: data.proteinTargetG ?? 130,
      waterTargetMl: data.waterTargetMl ?? 3000,
      stepsTarget: data.stepsTarget ?? 8000,
      sleepTargetHours: data.sleepTargetHours ?? 7.5,
      activityLevel: data.activityLevel ?? 'moderate',
      goalType: data.goalType ?? 'recomposition',
      dietPreference: data.dietPreference ?? 'eggetarian',
      ...data,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await table.add(created);
    set({ profile: created });
    return created;
  },

  upsertDailyLog: async (date, patch) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const table = db.getTable<FitnessDailyLog>('fitnessDailyLogs');
    const cleanDate = date.slice(0, 10);
    const now = getNowIso();
    const existing = get().dailyLogs.find((l) => l.date === cleanDate);

    if (existing) {
      const changes: Partial<FitnessDailyLog> = { ...patch, updatedAt: now };
      await table.update(existing.id, changes);
      const updated: FitnessDailyLog = { ...existing, ...changes };
      set((s) => ({ dailyLogs: s.dailyLogs.map((l) => (l.id === existing.id ? updated : l)) }));
      return updated;
    }

    const created: FitnessDailyLog = {
      id: generateUuid(),
      userId,
      date: cleanDate,
      waterMl: patch.waterMl ?? 0,
      steps: patch.steps ?? 0,
      ...patch,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await table.add(created);
    set((s) => ({ dailyLogs: [created, ...s.dailyLogs].sort((a, b) => b.date.localeCompare(a.date)) }));
    return created;
  },

  addWater: async (deltaMl, date = getIstIsoDate()) => {
    const existing = get().getDailyLog(date);
    return get().upsertDailyLog(date, { waterMl: Math.max(0, (existing?.waterMl ?? 0) + deltaMl) });
  },

  addSteps: async (deltaSteps, date = getIstIsoDate()) => {
    const existing = get().getDailyLog(date);
    return get().upsertDailyLog(date, { steps: Math.max(0, (existing?.steps ?? 0) + deltaSteps) });
  },

  toggleLowEnergyMode: async (date = getIstIsoDate()) => {
    const existing = get().getDailyLog(date);
    return get().upsertDailyLog(date, { lowEnergyMode: !existing?.lowEnergyMode });
  },

  createMealTemplate: async (data) => {
    const { db } = getControllersRuntime();
    const now = getNowIso();
    const maxOrder = get().mealTemplates.reduce((m, t) => Math.max(m, t.order), -1);
    const created: MealTemplate = {
      ...data,
      id: generateUuid(),
      userId: resolveRuntimeUserId(),
      order: data.order ?? maxOrder + 1,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await db.getTable<MealTemplate>('mealTemplates').add(created);
    set((s) => ({ mealTemplates: [...s.mealTemplates, created].sort((a, b) => a.order - b.order) }));
    return created;
  },

  deleteMealTemplate: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<MealTemplate>('mealTemplates').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ mealTemplates: s.mealTemplates.filter((t) => t.id !== id) }));
  },

  logMeal: async (data) => {
    const now = getNowIso();
    const meal: MealLog = {
      id: generateUuid(),
      userId: resolveRuntimeUserId(),
      date: (data.date ?? getIstIsoDate()).slice(0, 10),
      mealType: data.mealType ?? 'lunch',
      name: data.name.trim(),
      calories: data.calories,
      proteinG: data.proteinG,
      carbsG: data.carbsG ?? 0,
      fatG: data.fatG ?? 0,
      fiberG: data.fiberG ?? null,
      quantityMultiplier: data.quantityMultiplier ?? 1,
      isJunk: Boolean(data.isJunk),
      templateId: data.templateId ?? null,
      linkedTransactionId: data.linkedTransactionId ?? null,
      source: data.source ?? 'manual',
      notes: data.notes ?? null,
      loggedAt: data.loggedAt ?? now,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await getControllersRuntime().db.getTable<MealLog>('mealLogs').add(meal);
    set((s) => ({ mealLogs: [meal, ...s.mealLogs] }));
    return meal;
  },

  updateMealLog: async (id, patch) => {
    const existing = get().mealLogs.find((m) => m.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const updated: MealLog = { ...existing, ...patch, updatedAt: now };
    await getControllersRuntime().db.getTable<MealLog>('mealLogs').update(id, updated);
    set((s) => ({ mealLogs: s.mealLogs.map((m) => (m.id === id ? updated : m)) }));
    return updated;
  },

  deleteMealLog: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<MealLog>('mealLogs').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ mealLogs: s.mealLogs.filter((m) => m.id !== id) }));
  },

  logWorkout: async (data) => {
    const now = getNowIso();
    const session: WorkoutSession = {
      id: data.id ?? generateUuid(),
      userId: resolveRuntimeUserId(),
      date: (data.date ?? getIstIsoDate()).slice(0, 10),
      title: data.title.trim(),
      workoutType: data.workoutType ?? 'strength',
      durationMinutes: data.durationMinutes,
      estimatedCaloriesBurned: data.estimatedCaloriesBurned ?? null,
      exercises: data.exercises ?? [],
      rpe: data.rpe ?? null,
      notes: data.notes ?? null,
      source: data.source ?? 'manual',
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await getControllersRuntime().db.getTable<WorkoutSession>('workoutSessions').add(session);
    set((s) => ({
      workoutSessions: [session, ...s.workoutSessions.filter((w) => w.id !== session.id)].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      ),
    }));
    return session;
  },

  deleteWorkout: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<WorkoutSession>('workoutSessions').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ workoutSessions: s.workoutSessions.filter((w) => w.id !== id) }));
  },

  ...createMobileWorkoutExtensions(set, get),

  addSupplement: async (data) => {
    const now = getNowIso();
    const supp: SupplementInventory = {
      id: generateUuid(),
      userId: resolveRuntimeUserId(),
      name: data.name.trim(),
      brand: data.brand ?? null,
      category: data.category ?? 'other',
      unitLabel: data.unitLabel ?? 'scoop',
      totalServings: data.totalServings,
      remainingServings: data.remainingServings ?? data.totalServings,
      dailyDosage: data.dailyDosage ?? 1,
      costInr: data.costInr ?? 0,
      proteinPerServingG: data.proteinPerServingG ?? null,
      manualAdjustment: data.manualAdjustment ?? 0,
      anchorBlock: data.anchorBlock ?? null,
      lowStockThresholdDays: data.lowStockThresholdDays ?? 7,
      linkedTransactionId: data.linkedTransactionId ?? null,
      lastRestockedAt: data.lastRestockedAt ?? now,
      isActive: data.isActive ?? true,
      notes: data.notes ?? null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').add(supp);
    set((s) => ({ supplementInventory: [...s.supplementInventory, supp] }));
    return supp;
  },

  restockSupplement: async (id, params) => {
    const existing = get().supplementInventory.find((s) => s.id === id && !s.deletedAt);
    if (!existing) return undefined;
    const now = getNowIso();
    const added = Math.max(1, Math.round(params.servingsAdded));
    const changes: Partial<SupplementInventory> = {
      totalServings: existing.totalServings + added,
      remainingServings: Math.max(0, existing.remainingServings) + added,
      costInr: params.costInr ?? existing.costInr,
      linkedTransactionId: params.linkedTransactionId ?? existing.linkedTransactionId,
      lastRestockedAt: params.date ?? now,
      isActive: true,
      updatedAt: now,
    };
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').update(id, changes);
    const updated: SupplementInventory = { ...existing, ...changes };
    set((s) => ({ supplementInventory: s.supplementInventory.map((x) => (x.id === id ? updated : x)) }));
    return updated;
  },

  updateSupplement: async (id, patch) => {
    const existing = get().supplementInventory.find((s) => s.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const changes: Partial<SupplementInventory> = { ...patch, updatedAt: now };
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').update(id, changes);
    const updated: SupplementInventory = { ...existing, ...changes };
    set((s) => ({ supplementInventory: s.supplementInventory.map((x) => (x.id === id ? updated : x)) }));
    return updated;
  },

  deleteSupplement: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ supplementInventory: s.supplementInventory.filter((x) => x.id !== id) }));
  },

  logSupplementTaken: async (supplementId, servings = 1, date = getIstIsoDate()) => {
    const now = getNowIso();
    const log: SupplementLog = {
      id: generateUuid(),
      userId: resolveRuntimeUserId(),
      supplementId,
      date: date.slice(0, 10),
      servingsTaken: servings,
      takenAt: now,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await getControllersRuntime().db.getTable<SupplementLog>('supplementLogs').add(log);
    set((s) => ({ supplementLogs: [log, ...s.supplementLogs] }));
    return log;
  },

  deleteSupplementLog: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<SupplementLog>('supplementLogs').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ supplementLogs: s.supplementLogs.filter((l) => l.id !== id) }));
  },

  getDailyLog: (date = getIstIsoDate()) => get().dailyLogs.find((l) => l.date === date.slice(0, 10)),

  getDailyFuelSummary: (date = getIstIsoDate()) => {
    const s = get();
    const cleanDate = date.slice(0, 10);
    return calculateDailyFuelSummary(s.mealLogs, s.getDailyLog(cleanDate), s.profile, cleanDate);
  },

  getRollingWeightSummary: () => calculate7DayRollingWeight(get().dailyLogs),

  getSupplementStockSummary: (referenceDate = getIstIsoDate()) =>
    calculateSupplementStockAndRoi(get().supplementInventory, get().supplementLogs, referenceDate),

  resetStore: () => {
    mobileDraftQueue.invalidate();
    set({ ...EMPTY_FITNESS, isLoading: false, error: null });
  },
}));
