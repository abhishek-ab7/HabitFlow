import { create } from 'zustand';
import {
  calculate7DayRollingWeight,
  calculateDailyFuelSummary,
  calculateSupplementStockAndRoi,
  generateUuid,
  getIstIsoDate,
  getNowIso,
  type FitnessDailyLog,
  type FitnessProfile,
  type MealLog,
  type MealTemplate,
  type SupplementInventory,
  type SupplementLog,
  type WorkoutSession,
} from '@habitflow/core';
import { getControllersRuntime, notifyRuntimeSync, resolveRuntimeUserId } from '../runtime';
import { loadActiveUserRows } from './finance-store-helpers';
import type { FitnessStoreState } from './fitness-store-types';

export type { FitnessStoreState };

const EMPTY_FITNESS = {
  profile: null as FitnessProfile | null,
  dailyLogs: [] as FitnessDailyLog[],
  mealTemplates: [] as MealTemplate[],
  mealLogs: [] as MealLog[],
  workoutSessions: [] as WorkoutSession[],
  supplementInventory: [] as SupplementInventory[],
  supplementLogs: [] as SupplementLog[],
};

export const useFitnessStore = create<FitnessStoreState>((set, get) => ({
  ...EMPTY_FITNESS,
  isLoading: false,
  error: null,

  loadFitness: async () => {
    set({ isLoading: true, error: null });
    try {
      const uid = resolveRuntimeUserId();
      const [
        profiles, dailyLogs, mealTemplates, mealLogs, workoutSessions, supplementInventory, supplementLogs,
      ] = await Promise.all([
        loadActiveUserRows<FitnessProfile>('fitnessProfiles', uid),
        loadActiveUserRows<FitnessDailyLog>('fitnessDailyLogs', uid),
        loadActiveUserRows<MealTemplate>('mealTemplates', uid),
        loadActiveUserRows<MealLog>('mealLogs', uid),
        loadActiveUserRows<WorkoutSession>('workoutSessions', uid),
        loadActiveUserRows<SupplementInventory>('supplementInventory', uid),
        loadActiveUserRows<SupplementLog>('supplementLogs', uid),
      ]);

      set({
        profile: profiles[0] ?? null,
        dailyLogs: [...dailyLogs].sort((a, b) => b.date.localeCompare(a.date)),
        mealTemplates: [...mealTemplates].sort((a, b) => a.order - b.order),
        mealLogs: [...mealLogs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt)),
        workoutSessions: [...workoutSessions].sort((a, b) => b.date.localeCompare(a.date)),
        supplementInventory,
        supplementLogs: [...supplementLogs].sort((a, b) => b.takenAt.localeCompare(a.takenAt)),
        isLoading: false,
      });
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
      notifyRuntimeSync('fitness');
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
    notifyRuntimeSync('fitness');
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
      notifyRuntimeSync('fitness');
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
    notifyRuntimeSync('fitness');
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
    notifyRuntimeSync('fitness');
    return created;
  },

  deleteMealTemplate: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<MealTemplate>('mealTemplates').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ mealTemplates: s.mealTemplates.filter((t) => t.id !== id) }));
    notifyRuntimeSync('fitness');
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
    notifyRuntimeSync('fitness');
    return meal;
  },

  updateMealLog: async (id, patch) => {
    const existing = get().mealLogs.find((m) => m.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const updated: MealLog = { ...existing, ...patch, updatedAt: now };
    await getControllersRuntime().db.getTable<MealLog>('mealLogs').update(id, updated);
    set((s) => ({ mealLogs: s.mealLogs.map((m) => (m.id === id ? updated : m)) }));
    notifyRuntimeSync('fitness');
    return updated;
  },

  deleteMealLog: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<MealLog>('mealLogs').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ mealLogs: s.mealLogs.filter((m) => m.id !== id) }));
    notifyRuntimeSync('fitness');
  },

  logWorkout: async (data) => {
    const now = getNowIso();
    const session: WorkoutSession = {
      id: generateUuid(),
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
    set((s) => ({ workoutSessions: [session, ...s.workoutSessions] }));
    notifyRuntimeSync('fitness');
    return session;
  },

  deleteWorkout: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<WorkoutSession>('workoutSessions').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ workoutSessions: s.workoutSessions.filter((w) => w.id !== id) }));
    notifyRuntimeSync('fitness');
  },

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
    notifyRuntimeSync('fitness');
    return supp;
  },

  updateSupplement: async (id, patch) => {
    const existing = get().supplementInventory.find((s) => s.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const changes: Partial<SupplementInventory> = { ...patch, updatedAt: now };
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').update(id, changes);
    const updated: SupplementInventory = { ...existing, ...changes };
    set((s) => ({ supplementInventory: s.supplementInventory.map((x) => (x.id === id ? updated : x)) }));
    notifyRuntimeSync('fitness');
    return updated;
  },

  deleteSupplement: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<SupplementInventory>('supplementInventory').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ supplementInventory: s.supplementInventory.filter((x) => x.id !== id) }));
    notifyRuntimeSync('fitness');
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
    notifyRuntimeSync('fitness');
    return log;
  },

  deleteSupplementLog: async (id) => {
    const now = getNowIso();
    await getControllersRuntime().db.getTable<SupplementLog>('supplementLogs').update(id, { deletedAt: now, updatedAt: now });
    set((s) => ({ supplementLogs: s.supplementLogs.filter((l) => l.id !== id) }));
    notifyRuntimeSync('fitness');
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

  resetStore: () => set({ ...EMPTY_FITNESS, isLoading: false, error: null }),
}));
