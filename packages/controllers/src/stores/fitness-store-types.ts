import type { SyncTableName } from '@habitflow/storage';
import type {
  DailyFuelSummary,
  FitnessDailyLog,
  FitnessDailyLogPatch,
  FitnessProfile,
  FitnessProfileFormData,
  MealLog,
  MealLogFormData,
  MealTemplate,
  MealTemplateFormData,
  RollingWeightSummary,
  SupplementInventory,
  SupplementInventoryFormData,
  SupplementLog,
  SupplementStockAndRoiSummary,
  WorkoutDraft,
  WorkoutSession,
  WorkoutSessionFormData,
  WorkoutTemplate,
  WorkoutTemplateConflictRecord,
  WorkoutTemplateFormData,
} from '@habitflow/core';

export type WorkoutDraftSaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'stale';

export interface FinishWorkoutDraftResult {
  session: WorkoutSession;
  alreadyCommitted: boolean;
}

export interface FitnessStoreState {
  profile: FitnessProfile | null;
  dailyLogs: FitnessDailyLog[];
  mealTemplates: MealTemplate[];
  mealLogs: MealLog[];
  workoutSessions: WorkoutSession[];
  workoutTemplates: WorkoutTemplate[];
  workoutTemplateConflicts: WorkoutTemplateConflictRecord[];
  activeWorkoutDraft: WorkoutDraft | null;
  draftOwnerUserId: string | null;
  draftHydrated: boolean;
  draftSaveStatus: WorkoutDraftSaveStatus;
  draftSaveError: string | null;
  draftRecoveryPromptVisible: boolean;
  isFinishingDraft: boolean;
  supplementInventory: SupplementInventory[];
  supplementLogs: SupplementLog[];
  isLoading: boolean;
  error: string | null;

  loadFitness: (tables?: readonly SyncTableName[]) => Promise<void>;
  upsertProfile: (data: FitnessProfileFormData) => Promise<FitnessProfile>;
  upsertDailyLog: (date: string, patch: FitnessDailyLogPatch) => Promise<FitnessDailyLog>;
  addWater: (deltaMl: number, date?: string) => Promise<FitnessDailyLog>;
  addSteps: (deltaSteps: number, date?: string) => Promise<FitnessDailyLog>;
  toggleLowEnergyMode: (date?: string) => Promise<FitnessDailyLog>;

  createMealTemplate: (data: MealTemplateFormData) => Promise<MealTemplate>;
  deleteMealTemplate: (id: string) => Promise<void>;

  logMeal: (data: MealLogFormData) => Promise<MealLog>;
  updateMealLog: (id: string, patch: Partial<MealLog>) => Promise<MealLog | undefined>;
  deleteMealLog: (id: string) => Promise<void>;

  logWorkout: (data: WorkoutSessionFormData) => Promise<WorkoutSession>;
  deleteWorkout: (id: string) => Promise<void>;

  // Workout draft lifecycle (Rank 2)
  loadWorkoutDraft: (userIdOverride?: string) => Promise<WorkoutDraft | null>;
  saveWorkoutDraft: (draft: WorkoutDraft) => Promise<boolean>;
  replaceWorkoutDraft: (nextDraft: WorkoutDraft) => Promise<boolean>;
  flushWorkoutDraft: () => Promise<void>;
  retrySaveWorkoutDraft: () => Promise<boolean>;
  dismissDraftRecoveryPrompt: () => void;
  discardWorkoutDraft: () => Promise<void>;
  finishWorkoutDraft: (draftOverride?: WorkoutDraft) => Promise<FinishWorkoutDraftResult>;

  // Workout templates & conflict recovery (Rank 3)
  createWorkoutTemplate: (
    data: WorkoutTemplateFormData,
    options?: { id?: string }
  ) => Promise<WorkoutTemplate>;
  updateWorkoutTemplate: (
    id: string,
    patch: Partial<WorkoutTemplateFormData>
  ) => Promise<WorkoutTemplate | undefined>;
  deleteWorkoutTemplate: (id: string) => Promise<void>;
  loadWorkoutTemplateConflicts: (userIdOverride?: string) => Promise<WorkoutTemplateConflictRecord[]>;
  resolveTemplateConflictSaveAsCopy: (templateId: string) => Promise<WorkoutTemplate | null>;
  resolveTemplateConflictDiscard: (templateId: string) => Promise<void>;
  resolveTemplateConflictDeleteUpdated: (templateId: string) => Promise<void>;

  addSupplement: (data: SupplementInventoryFormData) => Promise<SupplementInventory>;
  restockSupplement: (
    id: string,
    params: { servingsAdded: number; costInr?: number; linkedTransactionId?: string | null; date?: string }
  ) => Promise<SupplementInventory | undefined>;
  updateSupplement: (id: string, patch: Partial<SupplementInventory>) => Promise<SupplementInventory | undefined>;
  deleteSupplement: (id: string) => Promise<void>;

  logSupplementTaken: (supplementId: string, servings?: number, date?: string) => Promise<SupplementLog>;
  deleteSupplementLog: (id: string) => Promise<void>;

  getDailyLog: (date?: string) => FitnessDailyLog | undefined;
  getDailyFuelSummary: (date?: string) => DailyFuelSummary;
  getRollingWeightSummary: () => RollingWeightSummary;
  getSupplementStockSummary: (referenceDate?: string) => SupplementStockAndRoiSummary;
  resetStore: () => void;
}
