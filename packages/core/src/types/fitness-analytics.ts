import type { HabitAnchorBlock } from './core';
import type { WorkoutType } from './fitness-core';

export type SupplementCategory =
  | 'protein'
  | 'creatine'
  | 'vitamin'
  | 'mineral'
  | 'omega'
  | 'pre_workout'
  | 'other';

export interface SupplementInventory {
  id: string;
  userId: string;
  name: string;
  brand?: string | null;
  category: SupplementCategory;
  unitLabel: string;
  totalServings: number;
  remainingServings: number;
  dailyDosage: number;
  costInr: number;
  proteinPerServingG?: number | null;
  manualAdjustment?: number;
  anchorBlock?: HabitAnchorBlock | null;
  lowStockThresholdDays: number;
  linkedTransactionId?: string | null;
  lastRestockedAt?: string | null;
  isActive: boolean;
  notes?: string | null;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplementInventoryFormData {
  name: string;
  brand?: string | null;
  category?: SupplementCategory;
  unitLabel?: string;
  totalServings: number;
  remainingServings?: number;
  dailyDosage?: number;
  costInr?: number;
  proteinPerServingG?: number | null;
  manualAdjustment?: number;
  anchorBlock?: HabitAnchorBlock | null;
  lowStockThresholdDays?: number;
  linkedTransactionId?: string | null;
  lastRestockedAt?: string | null;
  isActive?: boolean;
  notes?: string | null;
}

export interface SupplementLog {
  id: string;
  userId: string;
  supplementId: string;
  date: string; // YYYY-MM-DD
  servingsTaken: number;
  takenAt: string;
  notes?: string | null;
  deletedAt?: string | null;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RollingWeightPoint {
  date: string;
  weightKg: number;
  rolling7DayAvg: number;
}

export interface RollingWeightSummary {
  points: RollingWeightPoint[];
  latestWeightKg: number | null;
  latestRollingAvgKg: number | null;
  weeklyDeltaKg: number | null;
}

export interface WaistTrendPoint {
  weekKey: string;
  date: string;
  waistInches: number;
  deltaFromStart: number;
}

export interface WeeklyWaistTrendSummary {
  points: WaistTrendPoint[];
  latestWaistInches: number | null;
  startingWaistInches: number | null;
  totalDeltaInches: number | null;
}

export interface DailyFuelSummary {
  date: string;
  caloriesConsumed: number;
  calorieTarget: number;
  caloriesRemaining: number;
  caloriePct: number;
  proteinConsumedG: number;
  proteinTargetG: number;
  proteinRemainingG: number;
  proteinPct: number;
  carbsConsumedG: number;
  fatConsumedG: number;
  waterMl: number;
  waterTargetMl: number;
  waterPct: number;
  steps: number;
  stepsTarget: number;
  stepsPct: number;
  sleepHours: number | null;
  sleepTargetHours: number;
  energyLevel: number | null;
  junkMealCount: number;
  junkCalories: number;
  mealCount: number;
  lowEnergyMode?: boolean;
  baseCalorieTarget?: number;
  baseStepsTarget?: number;
  junkFreeOverride?: boolean;
}

export interface ProgressiveOverloadHint {
  exerciseName: string;
  lastDate: string;
  lastTopWeightKg: number;
  lastTopReps: number;
  lastSetsCount: number;
  lastVolumeKg: number;
  recommendedWeightKg: number;
  recommendedReps: number;
  suggestionText: string;
}

export interface ProteinFoodBenchmark {
  id: string;
  name: string;
  servingLabel: string;
  proteinPerServingG: number;
  costPerServingInr: number;
  costPer25gProteinInr: number;
  isSupplement: boolean;
}

export interface SupplementRoiItem {
  supplement: SupplementInventory;
  derivedRemainingServings: number;
  daysRemaining: number | null;
  isLowStock: boolean;
  costPerServingInr: number;
  proteinPerServingG: number | null;
  costPer25gProteinInr: number | null;
  monthlyCostInr: number;
  adherence30dPct: number;
  roiStatus: 'high' | 'moderate' | 'wasted' | 'untracked';
}

export interface SupplementStockAndRoiSummary {
  items: SupplementRoiItem[];
  lowStockItems: SupplementRoiItem[];
  totalMonthlySpendInr: number;
  proteinBenchmarks: ProteinFoodBenchmark[];
}


