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
  currentBilledStatement: CreditCardStatement | null; // Most recent unpaid billed statement (e.g., â‚¹22,000 due Dec 5)
  billedStatement?: CreditCardStatement | null;       // Alias for currentBilledStatement
  overdueStatements: CreditCardStatement[];
  unpaidStatements?: CreditCardStatement[];
  unbilledCycle: {
    cycleKey: string;
    periodStart: string;
    periodEnd: string;               // Next bill generation date (e.g., Dec 21)
    dueDate: string;                 // Next bill due date (e.g., Jan 5)
    amount: number;                  // Current unbilled spends (e.g., â‚¹20,000)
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

