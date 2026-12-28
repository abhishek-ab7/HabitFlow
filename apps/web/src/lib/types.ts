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

// ============================================
// FLOWFINANCE V2 - PERSONAL FINANCE & LEDGER MODELS
// ============================================

export type FinanceAccountType =
  | 'cash'
  | 'bank'
  | 'upi'
  | 'credit_card'
  | 'wallet'
  | 'investment';

export interface FinanceAccount {
  id: string;
  userId: string;
  name: string;
  type: FinanceAccountType;
  balance: number;
  creditLimit?: number; // For credit_card accounts
  statementDay?: number; // 1-31 (backward-compatible alias for billingDay)
  billingDay?: number; // 1-31 (statement generation day of month)
  dueDay?: number; // 1-31 (payment due day of month)
  gracePeriodDays?: number;
  lastStatementCheckedAt?: string;
  includeInNetWorth?: boolean;
  spendableBalanceConfirmed?: boolean;
  linkedBankAccountId?: string;
  currency: string;
  color: string;
  icon: string;
  isDefault: boolean;
  archived: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export type FinanceTransactionType = 'expense' | 'income' | 'transfer' | 'investment';

export interface FinanceCategory {
  id: string;
  userId: string;
  name: string;
  slug: string;
  type: 'expense' | 'income' | 'both';
  icon: string;
  color: string;
  monthlyBudgetLimit: number;
  rolloverEnabled?: boolean;
  subcategories: string[];
  order: number;
  isSystem: boolean;
  archived: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface CreditCardConfig {
  creditLimit?: number;              // Total sanctioned limit (e.g., 100000)
  billingDay?: number;               // Day of month bill generates (1..31), e.g., 21 for Slice, 15 for Axis
  statementDay?: number;             // Backward-compatible alias for billingDay
  dueDay?: number;                   // Day of month bill is due (1..31), e.g., 5 for Slice, 2 for Axis
  gracePeriodDays?: number;          // Optional fallback if user specifies "15 days after bill" instead of fixed dueDay
  lastStatementCheckedAt?: string;   // ISO date string for lazy rollover tracking
}

export type StatementStatus = 'unbilled' | 'billed' | 'partial' | 'paid' | 'overdue';

export interface CreditCardStatement {
  id: string;                        // Deterministic or UUID (e.g., `${accountId}_${cycleKey}`)
  userId?: string;
  accountId: string;                 // FK -> credit card account.id
  cycleKey: string;                  // Canonical YYYY-MM of statement generation month, e.g., "2026-11"
  periodStart: string;               // Inclusive ISO date "YYYY-MM-DD" (e.g., "2026-10-22")
  periodEnd: string;                 // Inclusive ISO date "YYYY-MM-DD" (statement generation date, e.g., "2026-11-21")
  dueDate: string;                   // ISO date "YYYY-MM-DD" (e.g., "2026-12-05")

  // Financial Amounts
  calculatedAmount: number;          // Auto-summed from transactions (expenses - refunds/credits) in this cycle
  manualAdjustment: number;          // Difference when user overrides/reconciles statement (default 0)
  totalDue: number;                  // Math.max(0, calculatedAmount + manualAdjustment + carriedForwardAmount)
  carriedForwardAmount: number;      // Optional unpaid principal carried from previous overdue statement (default 0)
  paidAmount: number;                // Sum of bill payment transfers applied to this statement
  remainingDue: number;              // Math.max(0, totalDue - paidAmount)

  status: StatementStatus;           // Computed: unbilled | billed | partial | paid | overdue
  paidAt?: string | null;            // ISO timestamp when fully paid
  notes?: string;
  generationCounter?: number;
  isDirty?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;         // Soft-delete for HabitFlow sync engine
}

export interface CreditCardCycleSummary {
  accountId: string;
  creditLimit: number;
  billedDueTotal: number;            // Sum of remainingDue across all billed/partial/overdue statements
  currentBilledStatement: CreditCardStatement | null; // Most recent unpaid billed statement (e.g., ₹22,000 due Dec 5)
  billedStatement?: CreditCardStatement | null;       // Alias for currentBilledStatement
  overdueStatements: CreditCardStatement[];
  unbilledCycle: {
    cycleKey: string;
    periodStart: string;
    periodEnd: string;               // Next bill generation date (e.g., Dec 21)
    dueDate: string;                 // Next bill due date (e.g., Jan 5)
    amount: number;                  // Current unbilled spends (e.g., ₹20,000)
    transactionCount: number;
    daysUntilGeneration: number;
  };
  unbilledSpend?: number;            // Alias for unbilledCycle.amount
  totalOutstanding: number;          // billedDueTotal + Math.max(0, unbilledCycle.amount)
  totalUtilized?: number;            // Alias for totalOutstanding
  availableCredit: number;           // Math.max(0, creditLimit - totalOutstanding)
  availableLimit?: number;           // Alias for availableCredit
  utilizationPercent: number;        // creditLimit > 0 ? (totalOutstanding / creditLimit) * 100 : 0
  nextDueDate: string | null;        // Nearest unpaid due date (e.g., "2026-12-05")
  daysUntilDue: number | null;       // Negative if overdue
}

export type CommitmentContributionType = 'direct_payment' | 'offset_expense';

export interface FinanceTransaction {
  id: string;
  userId: string;
  title: string;
  merchantName?: string;
  rawMerchant?: string;
  amount: number;
  type: FinanceTransactionType;
  categoryId: string;
  subcategory?: string;
  accountId: string;
  toAccountId?: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  notes?: string;
  tags: string[];
  isRecurring: boolean;
  recurrenceRule?: string;
  needsReview?: boolean;
  splitGroupId?: string | null;
  // Cross-Linking to Monthly Commitments, Friend Debts, EMIs, or SIPs
  linkedCommitmentId?: string | null;
  commitmentContributionType?: CommitmentContributionType | null;
  linkedDebtId?: string | null;
  linkedDebtInstallmentId?: string | null;
  linkedEmiId?: string | null;
  linkedSipId?: string | null;
  linkedGoalId?: string | null;
  // Credit card cycle metadata & bill payment linking
  statementCycleKey?: string | null;
  paidStatementId?: string | null;
  isCreditCardPayment?: boolean;
  dedupKey?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export type FinanceBudgetMode = 'cap' | 'zero_based';

export interface FinanceBudget {
  id: string;
  userId: string;
  monthKey: string; // YYYY-MM
  totalBudget: number;
  expectedIncome: number;
  plannedSipAmount?: number;
  paydayConfirmed?: boolean;
  paydayOfMonth?: number; // 1..31 salary arrival day
  budgetMode?: FinanceBudgetMode;
  assignedIncome?: number;
  currency: string;
  notes?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface FinanceNetWorthSnapshot {
  id: string;
  userId: string;
  monthKey: string; // YYYY-MM
  snapshotDate: string; // YYYY-MM-DD
  liquidAssets: number;
  investmentAssets: number;
  friendReceivables: number;
  totalAssets: number;
  creditCardLiabilities: number;
  emiRemainingPrincipal: number;
  friendPayables: number;
  totalLiabilities: number;
  netWorth: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface CashFlowForecastPoint {
  dayOffset: number;
  dateStr: string;
  label: string;
  projectedBalance: number;
  scheduledInflow: number;
  scheduledOutflow: number;
  discretionaryBurn: number;
  events: string[];
}

export interface FinanceAnomalyAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  kind: 'category_spike' | 'idle_friend_debt' | 'review_backlog' | 'cash_crunch' | 'subscription_hike';
  title: string;
  description: string;
  amount?: number;
  actionLabel: string;
  actionTarget: 'activity' | 'trackers' | 'accounts' | 'budgets' | 'finance';
}

export type CommitmentCategory = 'family_support' | 'allowance' | 'shared_household' | 'rent' | 'other';

export interface MonthlyCommitment {
  id: string;
  userId: string;
  title: string;
  recipientName: string;
  relationship: string;
  monthlyTargetAmount: number;
  dueDayOfMonth: number; // 1-31
  category: CommitmentCategory;
  defaultCategoryId?: string;
  autoRolloverOverpayment: boolean;
  icon: string;
  color: string;
  isActive: boolean;
  notes?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface CommitmentLedgerSummary {
  commitment: MonthlyCommitment;
  monthKey: string;
  baseTargetAmount: number;
  rolloverFromPreviousMonth: number; // Positive if previous month was overpaid and autoRolloverOverpayment is true
  effectiveTargetAmount: number; // max(0, baseTargetAmount - rolloverFromPreviousMonth)
  directPaidAmount: number;
  offsetExpensesAmount: number;
  totalFulfilledAmount: number;
  remainingBalance: number;
  overpaidAmount: number;
  progressPercentage: number;
  status: 'unpaid' | 'in_progress' | 'settled' | 'overpaid';
  transactions: FinanceTransaction[];
  directTransactions: FinanceTransaction[];
  offsetTransactions: FinanceTransaction[];
}

export type DebtDirection = 'borrowed' | 'lent';
export type DebtRepaymentSchedule = 'monthly_partial' | 'lump_sum' | 'flexible';
export type DebtStatus = 'active' | 'settled' | 'archived';
export type DebtBucketType = 'everyday_split' | 'long_term_loan';

export interface DebtRecord {
  id: string;
  userId: string;
  personName: string;
  contactInfo?: string;
  direction: DebtDirection; // 'borrowed' = I owe them; 'lent' = They owe me
  title: string;
  principalAmount: number;
  totalRepaidAmount: number;
  remainingAmount: number;
  startDate: string;
  targetSettlementDate?: string;
  repaymentSchedule: DebtRepaymentSchedule;
  plannedMonthlyInstallment?: number;
  dueDayOfMonth?: number;
  status: DebtStatus;
  bucketType?: DebtBucketType;
  isEmi?: boolean;
  emiAmount?: number;
  emiDueDay?: number;
  totalInstallments?: number;
  paidInstallments?: number;
  notes?: string;
  color: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface FriendLedgerGroup {
  friendKey: string;
  friendName: string;
  contactInfo?: string;
  everydayRecords: DebtRecord[];
  everydayBorrowedRemaining: number;
  everydayLentRemaining: number;
  everydayNet: number; // positive = friend owes user; negative = user owes friend
  longTermLoans: DebtRecord[];
  longTermBorrowedRemaining: number;
  longTermLentRemaining: number;
  longTermNetPosition: number; // positive = net lent, negative = net borrowed
  canOffsetAgainstLoan: boolean;
  hasActiveEntries: boolean;
}

export interface DebtSummaryBreakdown {
  totalBorrowedRemaining: number;
  totalLentRemaining: number;
  netPosition: number;
  plannedInstallmentsThisMonth: number;
  activeBorrowedCount: number;
  activeLentCount: number;
  everydayBorrowedRemaining: number;
  everydayLentRemaining: number;
  everydayNetPosition: number;
  longTermBorrowedRemaining: number;
  longTermLentRemaining: number;
  longTermNetPosition: number;
}

export type DebtPaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'offset_expense';

export interface DebtInstallment {
  id: string;
  userId: string;
  debtId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  paymentMethod: DebtPaymentMethod;
  transactionId?: string | null;
  note?: string;
  balanceAfterPayment: number;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export type EmiStatus = 'active' | 'completed' | 'foreclosed';

export interface EmiTracker {
  id: string;
  userId: string;
  loanName: string;
  lenderName: string;
  principalAmount: number;
  interestRateAnnual: number;
  emiAmount: number;
  tenureMonths: number;
  paidMonths: number;
  startDate: string; // YYYY-MM-DD
  billingDayOfMonth: number; // 1-31
  categoryId: string;
  accountId?: string;
  autoCreateTaskReminder: boolean;
  lastPaidMonthKey?: string;
  status: EmiStatus;
  notes?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export type SipAssetClass = 'equity_mf' | 'debt_mf' | 'stocks' | 'gold' | 'fd_rd' | 'crypto' | 'other';

export interface FinanceSipPlan {
  id: string;
  userId: string;
  name: string;
  platform?: string; // e.g., Groww, Zerodha Coin, Kuvera
  assetClass: SipAssetClass;
  monthlyAmount: number;
  sipDayOfMonth: number; // 1-31
  startDate: string;
  totalInvested: number;
  currentValue: number;
  valuationDate?: string;
  holdingAccountId?: string;
  expectedReturnAnnual?: number;
  accountId?: string;
  categoryId?: string;
  lastInvestedMonthKey?: string;
  isActive: boolean;
  color: string;
  notes?: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface FinanceCategorizationRule {
  id: string;
  userId: string;
  matchPattern: string;
  cleanMerchantName: string;
  categoryId: string;
  subcategory?: string;
  accountId?: string;
  defaultTags?: string[];
  autoApprove?: boolean;
  maxAutoAmount?: number;
  trustedMerchant?: boolean;
  approvedAt?: string | null;
  isActive: boolean;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export type RecurringBillCadence = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';

export interface FinanceRecurringBill {
  id: string;
  userId: string;
  name: string;
  amount: number;
  previousAmount?: number;
  cadence: RecurringBillCadence;
  intervalMonths?: number;
  nextDueDate?: string;
  dueDayOfMonth: number;
  categoryId: string;
  accountId?: string;
  autoLog: boolean;
  lastPaidMonthKey?: string;
  isActive: boolean;
  color: string;
  icon: string;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  generationCounter?: number;
  isDirty?: boolean;
}

export interface CategorySpendItem {
  category: FinanceCategory;
  spent: number;
  budgetLimit: number;
  baseBudgetLimit?: number;
  rolloverAmount?: number;
  percentageOfBudget: number;
  percentageOfTotalSpend: number;
  transactionCount: number;
  status: 'safe' | 'warning' | 'exceeded';
  paceDiffPercentage?: number; // Positive means spending faster than day-of-month pace
}

export interface DailyPacePoint {
  day: number; // 1..31
  dateStr: string;
  cumulativeSpent: number | null; // null for future days in current month
  idealCumulativeBudget: number;
  lastMonthCumulativeSpent: number;
}

export interface NetWorthSummary {
  liquidAssets: number;
  investmentAssets: number;
  friendReceivables: number;
  totalAssets: number;
  creditCardLiabilities: number;
  emiRemainingPrincipal: number;
  friendPayables: number;
  totalLiabilities: number;
  netWorth: number;
}

export interface MonthlyFinanceSummary {
  monthKey: string;
  totalIncome: number;
  totalSpent: number;
  totalInvested: number;
  monthlyBudget: number;
  expectedIncome: number;
  remainingUnpaidEmis: number;
  remainingUnpaidCommitments: number;
  plannedDebtInstallmentsDue: number;
  remainingUnpaidBills: number;
  remainingPlannedSips: number;
  safeToSpendMonthly: number;
  safeToSpendDaily: number;
  remainingDaysInMonth: number;
  dayOfMonthProgressPct: number;
  netSavings: number;
  savingsRate: number;
  cashSavings?: number;
  cashSavingsRate?: number;
  investmentRate?: number;
  dailySpendLimit?: {
    budgetDailyLimit: number | null;
    cashDailyLimit: number | null;
    cashThrough?: string;
    status: 'combined' | 'budget_estimate' | 'cash_estimate' | 'setup';
    missingSchedule: boolean;
    shortfall: number;
  };
  needsReviewCount: number;
  categoryBreakdown: CategorySpendItem[];
}

export interface FinancialObligationItem {
  id: string;
  sourceId: string;
  type: 'emi' | 'commitment' | 'debt' | 'bill' | 'sip' | 'credit_card';
  title: string;
  subtitle: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  daysUntilDue: number;
  isOverdue: boolean;
  status: 'pending' | 'paid';
}

export interface FinanceTransactionFormData {
  title: string;
  merchantName?: string;
  rawMerchant?: string;
  amount: number;
  type: FinanceTransactionType;
  categoryId: string;
  subcategory?: string;
  accountId: string;
  toAccountId?: string;
  date: string;
  notes?: string;
  tags?: string[];
  isRecurring?: boolean;
  recurrenceRule?: string;
  needsReview?: boolean;
  splitGroupId?: string | null;
  linkedCommitmentId?: string | null;
  commitmentContributionType?: CommitmentContributionType | null;
  linkedDebtId?: string | null;
  linkedEmiId?: string | null;
  linkedSipId?: string | null;
  linkedGoalId?: string | null;
  statementCycleKey?: string | null;
  paidStatementId?: string | null;
  isCreditCardPayment?: boolean;
  /** Internal caller flag to skip auto-creating a duplicate Junk Food meal when caller already links a meal. */
  skipAutoDietBridge?: boolean;
}

export interface FinanceFilterState {
  searchQuery: string;
  type: 'all' | FinanceTransactionType;
  categoryId: string | 'all';
  accountId: string | 'all';
  commitmentId: string | 'all';
  debtId: string | 'all';
  tag: string | 'all';
  needsReview: 'all' | 'only_review';
  dateFrom?: string;
  dateTo?: string;
  minAmount?: number;
  maxAmount?: number;
}

// ============================================
// PHASE 2 LIFE OS — FITNESS, DIET, BIO & SUPPLEMENTS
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

export type {
  DraftExercise,
  DraftSet,
  PreviousExerciseHistory,
  PreviousSetEntry,
  WorkoutDraft,
  WorkoutTemplate,
  WorkoutTemplateConflictKind,
  WorkoutTemplateConflictRecord,
  WorkoutTemplateExercise,
  WorkoutTemplateFormData,
  WorkoutTemplateSetTarget,
} from '@habitflow/core';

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


