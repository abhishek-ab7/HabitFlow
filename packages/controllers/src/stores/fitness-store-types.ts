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
  WorkoutSession,
  WorkoutSessionFormData,
} from '@habitflow/core';

export interface FitnessStoreState {
  profile: FitnessProfile | null;
  dailyLogs: FitnessDailyLog[];
  mealTemplates: MealTemplate[];
  mealLogs: MealLog[];
  workoutSessions: WorkoutSession[];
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
