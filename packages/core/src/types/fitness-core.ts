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
  id?: string;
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

export interface DraftSet {
  id: string;
  weightInput: string;
  repsInput: string;
  isWarmup: boolean;
  completed: boolean;
  rpe?: number | null;
}

export interface DraftExercise {
  id: string;
  name: string;
  notes?: string;
  sets: DraftSet[];
}

export interface WorkoutDraft {
  version: 1;
  userId: string;
  workoutId: string;
  revision: number;
  date: string; // YYYY-MM-DD
  title: string;
  workoutType: WorkoutType;
  selectedPresetId?: string;
  durationInput: string;
  rpeInput?: string;
  notes: string;
  exercises: DraftExercise[];
  sourceTemplateId?: string | null;
  sourceTemplateName?: string | null;
  sourceSessionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutTemplateSetTarget {
  reps: number | null;
  weightKg: number | null;
  isWarmup?: boolean;
}

export interface WorkoutTemplateExercise {
  name: string;
  notes?: string;
  sets: WorkoutTemplateSetTarget[];
}

export interface WorkoutTemplate {
  id: string;
  userId: string;
  name: string;
  workoutType: WorkoutType;
  notes?: string | null;
  exercises: WorkoutTemplateExercise[];
  deletedAt?: string | null;
  generationCounter?: number;
  lastAckedGeneration?: number | null;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutTemplateFormData {
  name: string;
  workoutType: WorkoutType;
  notes?: string | null;
  exercises: WorkoutTemplateExercise[];
}

export type WorkoutTemplateConflictKind =
  | 'edit_conflict'
  | 'remote_deleted'
  | 'delete_conflict';

export interface WorkoutTemplateConflictRecord {
  id: string;
  userId: string;
  templateId: string;
  copyId: string;
  kind: WorkoutTemplateConflictKind;
  localSnapshot: WorkoutTemplate;
  serverSnapshot: WorkoutTemplate | null;
  detectedAt: string;
}

export interface PreviousSetEntry {
  reps: number;
  weightKg: number;
  isWarmup: boolean;
}

export interface PreviousExerciseHistory {
  sessionId: string;
  date: string;
  warmups: PreviousSetEntry[];
  working: PreviousSetEntry[];
}


