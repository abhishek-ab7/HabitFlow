// ============================================
// PHASE 2 LIFE OS â€” FITNESS, DIET, BIO & SUPPLEMENTS
// ============================================

export type FitnessActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete';
export type FitnessGoalType = 'fat_loss' | 'recomposition' | 'muscle_gain' | 'maintenance';
export type DietPreference = 'veg' | 'eggetarian' | 'non_veg' | 'vegan';

export interface FitnessProfile {
  id: string;
  userId: string;
  heightCm?: number | null;
  currentWeightKg?: number | null;
  targetWeightKg?: number | null;
  startingWeightKg?: number | null;
  targetWaistInches?: number | null;
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG?: number | null;
  fatTargetG?: number | null;
  waterTargetMl: number;
  stepsTarget: number;
  sleepTargetHours: number;
  activityLevel: FitnessActivityLevel;
  goalType: FitnessGoalType;
  dietPreference: DietPreference;
  gymScheduleDays?: number[];
  lowEnergyCalorieCeiling?: number | null;
  lowEnergyStepsTarget?: number | null;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FitnessProfileFormData = Partial<
  Omit<FitnessProfile, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'generationCounter' | 'isDirty'>
>;

export interface FitnessDailyLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  weightKg?: number | null;
  waistInches?: number | null;
  waterMl: number;
  steps: number;
  sleepHours?: number | null;
  sleepQuality?: number | null; // 1-5
  energyLevel?: number | null; // 1-5
  sorenessLevel?: number | null; // 1-5
  lowEnergyMode?: boolean;
  junkFreeOverride?: boolean;
  restedHabitIds?: string[];
  notes?: string | null;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type FitnessDailyLogPatch = Partial<
  Omit<FitnessDailyLog, 'id' | 'userId' | 'date' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'generationCounter' | 'isDirty'>
>;

export type MealType =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snack'
  | 'pre_workout'
  | 'post_workout';

export interface MealTemplate {
  id: string;
  userId: string;
  name: string;
  hindiAliases: string[];
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number | null;
  servingLabel: string;
  mealType?: MealType | null;
  isJunk: boolean;
  isPinned: boolean;
  order: number;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MealTemplateFormData = Omit<
  MealTemplate,
  'id' | 'userId' | 'order' | 'createdAt' | 'updatedAt' | 'deletedAt' | 'generationCounter' | 'isDirty'
> & { order?: number };

export type MealLogSource = 'manual' | 'staple' | 'universal_capture' | 'finance_bridge' | 'mcp';

/**
 * Note: `calories`, `proteinG`, `carbsG`, `fatG` store the effective logged totals
 * for this entry. `quantityMultiplier` is descriptive serving scale metadata.
 */
export interface MealLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  name: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number | null;
  quantityMultiplier: number;
  isJunk: boolean;
  templateId?: string | null;
  linkedTransactionId?: string | null;
  source: MealLogSource;
  notes?: string | null;
  loggedAt: string;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MealLogFormData {
  date?: string;
  mealType?: MealType;
  name: string;
  calories: number;
  proteinG: number;
  carbsG?: number;
  fatG?: number;
  fiberG?: number | null;
  quantityMultiplier?: number;
  isJunk?: boolean;
  templateId?: string | null;
  linkedTransactionId?: string | null;
  source?: MealLogSource;
  notes?: string | null;
  loggedAt?: string;
}

export type WorkoutType =
  | 'push'
  | 'pull'
  | 'legs'
  | 'upper'
  | 'lower'
  | 'full_body'
  | 'cardio'
  | 'mobility'
  | 'sports'
  | 'strength';

export interface WorkoutExerciseSet {
  reps: number;
  weightKg: number;
  rpe?: number;
  isWarmup?: boolean;
}

export interface WorkoutExercise {
  name: string;
  sets: WorkoutExerciseSet[];
  notes?: string;
}

export interface WorkoutSession {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  title: string;
  workoutType: WorkoutType;
  durationMinutes: number;
  estimatedCaloriesBurned?: number | null;
  exercises: WorkoutExercise[];
  rpe?: number | null;
  notes?: string | null;
  source: string;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSessionFormData {
  date?: string;
  title: string;
  workoutType?: WorkoutType;
  durationMinutes: number;
  estimatedCaloriesBurned?: number | null;
  exercises?: WorkoutExercise[];
  rpe?: number | null;
  notes?: string | null;
  source?: string;
}

