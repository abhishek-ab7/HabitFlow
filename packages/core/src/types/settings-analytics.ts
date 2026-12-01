import type {
  AreaOfLife,
  AutoTrackHabitRule,
  Category,
  FinancialGoalLink,
  FitnessGoalLink,
  GoalStatus,
  HabitAnchorBlock,
  HabitAutoTrackRule,
  HabitFrequencyType,
  HabitPolarity,
  Priority,
  TaskStatus,
} from './core';

// ============================================
// USER SETTINGS & GAMIFICATION
// ============================================

export interface UserStats {
  vitality: number;      // from 'health'
  intelligence: number;  // from 'learning' and 'work'
  discipline: number;    // from overall consistency
  charisma: number;      // from 'relationships'
  wealth: number;        // from 'finance'
  creativity: number;    // from 'personal' and 'fun'
  focus?: number;
  resilience?: number;
}

export interface DashboardWidgetConfig {
  id: string;
  size: '1/4' | '1/2' | '2/3' | 'full';
  hidden?: boolean;
  pinned?: boolean;
}

export type AccentTheme = 'mint' | 'cobalt' | 'forest' | 'ink';

export interface UserSettings {
  id: string;
  userId: string; // Added for data isolation
  theme: 'light' | 'dark' | 'system';
  accent?: AccentTheme;
  userName?: string;
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday, 1 = Monday, etc.
  showMotivationalQuotes: boolean;
  defaultCategory: Category;
  createdAt: string;
  updatedAt?: string; // ISO timestamp - for conflict resolution
  // Gamification fields
  xp: number;
  level: number;
  gems: number;
  streakShield: number;
  avatarId?: string;
  soundEnabled?: boolean;
  hapticsEnabled?: boolean;
  stats?: UserStats;
  unlockedThemes?: string[];
  motivation_text?: string;
  dashboardLayout?: (string | DashboardWidgetConfig)[];
  // Workspace module toggles
  showTasks?: boolean;
  showGoals?: boolean;
  showMilestones?: boolean;
  showFinance?: boolean;
  showFitness?: boolean;
  habitOnlyMode?: boolean;
  generationCounter?: number;
  isDirty?: boolean;
}

// ============================================
// ANALYTICS TYPES
// ============================================

export type TimeRange = 'week' | 'month' | 'quarter' | 'year';

export interface DailyStats {
  date: string;
  completedHabits: number;
  totalHabits: number;
  completionRate: number;
}

export interface CategoryBreakdown {
  category: Category;
  count: number;
  percentage: number;
  completionRate: number;
}

export interface WeekdayStats {
  dayOfWeek: number; // 0-6 (Sunday-Saturday)
  dayName: string;
  averageCompletionRate: number;
  totalCompletions: number;
}

export interface HeatmapData {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4; // Intensity level for coloring
}

export interface Insight {
  id: string;
  type: 'achievement' | 'warning' | 'suggestion' | 'info';
  title: string;
  description: string;
  icon: string;
  relatedId?: string; // Optional link to habit or goal
  priority: number; // For sorting insights
  actionLabel?: string;
  actionHref?: string;
}

// ============================================
// UI STATE TYPES
// ============================================

export interface ViewFilters {
  categories: Category[];
  showArchived: boolean;
  searchQuery: string;
}

export interface ModalState {
  isOpen: boolean;
  type: 'habit' | 'goal' | 'milestone' | 'settings' | 'confirm' | null;
  data?: unknown;
}

// ============================================
// FORM TYPES
// ============================================

export interface HabitFormData {
  name: string;
  category: Category;
  targetDaysPerWeek: number;
  frequencyType?: HabitFrequencyType;
  scheduledDays?: number[];
  intervalDays?: number;
  allowBonusCompletions?: boolean;
  autoTrackRule?: AutoTrackHabitRule;
  polarity?: HabitPolarity;
  anchorBlock?: HabitAnchorBlock;
  icon?: string;
  isQuantitative?: boolean;
  targetValue?: number;
  unit?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  metadata?: Record<string, any>;
}


export interface GoalFormData {
  title: string;
  description?: string;
  areaOfLife: AreaOfLife;
  priority: Priority;
  startDate: string;
  deadline: string;
  milestones: string[]; // Just titles for initial creation
  isFocus?: boolean;
  financialLink?: FinancialGoalLink;
  fitnessLink?: FitnessGoalLink;
}

export interface MilestoneFormData {
  title: string;
  deadline?: string;
}

export interface TaskFormData {
  recurrenceRule?: string;
  estimatedTime?: number;
  actualTime?: number;
  isUrgent?: boolean;
  isImportant?: boolean;
  title: string;
  description?: string;
  notes?: string;
  priority: Priority;
  due_date?: string;
  goal_id?: string;
  tags?: string[];
  metadata?: Record<string, any>;
  parentTaskId?: string | null;
  depth?: number;
}

// ============================================
// API / STORE RESPONSE TYPES
// ============================================

export interface StoreState<T> {
  data: T[];
  isLoading: boolean;
  error: string | null;
}

// ============================================
// CONSTANTS
// ============================================

export const CATEGORY_LABELS: Record<Category, string> = {
  health: 'Health',
  work: 'Work',
  learning: 'Learning',
  personal: 'Personal',
  finance: 'Finance',
  relationships: 'Relationships',
};

export const CATEGORY_ICONS: Record<Category, string> = {
  health: 'Heart',
  work: 'Briefcase',
  learning: 'BookOpen',
  personal: 'User',
  finance: 'DollarSign',
  relationships: 'Users',
};

export const AREA_LABELS: Record<AreaOfLife, string> = {
  career: 'Career',
  health: 'Health',
  relationships: 'Relationships',
  personal_growth: 'Personal Growth',
  finance: 'Finance',
  fun: 'Fun & Recreation',
};

export const AREA_ICONS: Record<AreaOfLife, string> = {
  career: 'Briefcase',
  health: 'Heart',
  relationships: 'Users',
  personal_growth: 'Sparkles',
  finance: 'TrendingUp',
  fun: 'Smile',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High Priority',
  medium: 'Medium Priority',
  low: 'Low Priority',
};

export const STATUS_LABELS: Record<GoalStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  on_hold: 'On Hold',
};

export const DAYS_OF_WEEK = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const DAYS_OF_WEEK_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

// Streak milestones for special styling
export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 60, 90, 100, 365] as const;

