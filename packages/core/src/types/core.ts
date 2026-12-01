// ============================================
// HABIT TRACKER - TYPE DEFINITIONS
// ============================================

// Categories for habits
export type Category =
  | 'health'
  | 'work'
  | 'learning'
  | 'personal'
  | 'finance'
  | 'relationships';

// Areas of life for goals
export type AreaOfLife =
  | 'career'
  | 'health'
  | 'relationships'
  | 'personal_growth'
  | 'finance'
  | 'fun';

// Priority levels
export type Priority = 'high' | 'medium' | 'low';

// Goal status
export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'on_hold';

// Trend direction for analytics
export type Trend = 'up' | 'down' | 'stable';

// ============================================
// HABIT MODELS
// ============================================

// ============================================
// HABIT MODELS
// ============================================

export type HabitFrequencyType =
  | 'daily'
  | 'weekly_flexible'
  | 'specific_days'
  | 'interval';

export type HabitAutoTrackRule =
  | 'log_expense_today'
  | 'under_daily_safe_spend'
  | 'no_spend_day'
  | 'sip_completed_month'
  | 'workout_logged'
  | 'steps_target'
  | 'protein_target'
  | 'protein_target_met'
  | 'sleep_target'
  | 'no_junk_food'
  | 'zero_junk_today'
  | 'supplements_taken_today';

export type AutoTrackHabitRule = HabitAutoTrackRule | 'none';

export type HabitPolarity = 'build' | 'quit';
export type HabitAnchorBlock = 'morning' | 'work' | 'gym' | 'night';

export interface Habit {
  id: string;
  userId: string; // Added for data isolation
  name: string;
  category: Category;
  targetDaysPerWeek: number; // 1-7
  frequencyType?: HabitFrequencyType;
  scheduledDays?: number[]; // 0 = Sun .. 6 = Sat (used when frequencyType === 'specific_days')
  intervalDays?: number; // e.g., 2 = every 2 days (used when frequencyType === 'interval')
  allowBonusCompletions?: boolean;
  weekStartsOn?: 0 | 1;
  autoTrackRule?: AutoTrackHabitRule;
  polarity?: HabitPolarity;
  anchorBlock?: HabitAnchorBlock;
  createdAt: string; // ISO date string or timestamp
  archived: boolean;
  archivedAt?: string; // ISO date string - when habit was archived/deleted
  updatedAt?: string; // ISO date string - last modification time
  order: number; // For drag-and-drop ordering
  icon?: string; // Optional emoji or icon name
  isQuantitative?: boolean;
  targetValue?: number;
  unit?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  metadata?: Record<string, any>;
  generationCounter?: number;
  isDirty?: boolean;
}

export type CompletionStatus = 'completed' | 'rest' | 'missed' | 'frozen';

export interface HabitCompletion {
  id: string;
  userId: string; // Added for data isolation
  habitId: string;
  date: string; // YYYY-MM-DD format
  completed: boolean; // Keep for backward compatibility
  status?: CompletionStatus; // Added for advanced states ('completed' | 'rest' | 'missed' | 'frozen')
  note?: string;
  skipped?: boolean; // Intentionally skipped (e.g., rest day)
  restReason?: string;
  createdAt?: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp - for conflict resolution
  value?: number; // Added for quantitative habits
  generationCounter?: number;
  isDirty?: boolean;
}

export type MoodType = 'happy' | 'calm' | 'neutral' | 'sad' | 'stressed';

export interface MoodLog {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  mood: MoodType;
  createdAt?: string;
  updatedAt?: string;
  generationCounter?: number;
  isDirty?: boolean;
}

// Derived habit statistics
export interface HabitStats {
  habitId: string;
  currentStreak: number;
  bestStreak: number;
  weeklyStreak?: number;
  completionRate: number; // 0-100
  totalCompletions: number;
  totalDays: number;
  momentum: Trend; // Based on recent performance
  completedThisWeek?: number;
  targetThisWeek?: number;
  restDaysUsedThisWeek?: number;
  restDaysAllowedThisWeek?: number;
}

// ============================================
// GOAL MODELS
// ============================================

export type FinancialGoalLinkType =
  | 'savings_target'
  | 'debt_payoff'
  | 'net_worth'
  | 'sip_corpus';

export interface FinancialGoalLink {
  type: FinancialGoalLinkType;
  targetAmount: number;
  startingAmount?: number;
  linkedAccountIds?: string[];
  linkedDebtIds?: string[];
  linkedSipIds?: string[];
}

export type FitnessGoalLinkType =
  | 'target_weight'
  | 'target_waist'
  | 'monthly_workouts'
  | 'daily_steps_avg'
  | 'workout_consistency'
  | 'protein_streak'
  | 'custom';

export interface FitnessGoalLink {
  type: FitnessGoalLinkType;
  targetValue: number;
  startingValue?: number;
  unit?: string;
}

export interface Goal {
  id: string;
  userId: string; // Added for data isolation
  title: string;
  description?: string;
  areaOfLife: AreaOfLife;
  priority: Priority;
  status: GoalStatus;
  startDate: string; // ISO date string
  deadline: string; // ISO date string
  isFocus: boolean; // Featured goal on dashboard
  createdAt: string;
  updatedAt?: string; // ISO timestamp - for conflict resolution
  completedAt?: string;
  archived: boolean;
  financialLink?: FinancialGoalLink;
  fitnessLink?: FitnessGoalLink;
  metadata?: Record<string, any>;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface Milestone {
  id: string;
  userId: string; // Added for data isolation
  goalId: string;
  title: string;
  completed: boolean;
  completedAt?: string;
  deadline?: string;
  order: number;
  createdAt?: string; // ISO timestamp
  updatedAt?: string; // ISO timestamp - for conflict resolution
  generationCounter?: number;
  isDirty?: boolean;
}

// Derived goal statistics
export interface GoalStats {
  goalId: string;
  progress: number; // 0-100, based on milestone completion or live financial balance
  milestonesCompleted: number;
  milestonesTotal: number;
  daysRemaining: number;
  daysElapsed: number;
  totalDays: number;
  isOnTrack: boolean;
  projectedCompletion?: number; // Projected completion % by deadline
  currentFinancialAmount?: number;
  targetFinancialAmount?: number;
  currentFitnessValue?: number;
  targetFitnessValue?: number;
  fitnessUnit?: string;
}



// ============================================
// TASK MODELS
// ============================================

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'archived';

export interface Task {
  recurrenceRule?: string;
  estimatedTime?: number;
  actualTime?: number;
  isUrgent?: boolean;
  isImportant?: boolean;
  id: string;
  userId: string;
  title: string;
  description?: string | null;
  notes?: string | null;
  status: TaskStatus;
  priority: Priority;
  due_date?: string | null;
  goal_id?: string | null;
  tags?: string[];
  metadata?: Record<string, any>; // For flexibility
  created_at: string;
  updated_at: string;
  parentTaskId?: string | null; // For sub-tasks
  depth?: number; // Nesting level (0=root, 1=subtask, 2=sub-subtask, max 3)
  generationCounter?: number;
  isDirty?: boolean;
}

