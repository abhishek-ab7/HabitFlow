import type {
  CommitmentContributionType,
  FinanceCategory,
  FinanceTransactionType,
} from './finance-core';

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
  linkedDebtInstallmentId?: string | null;
  linkedEmiId?: string | null;
  linkedSipId?: string | null;
  linkedGoalId?: string | null;
  statementCycleKey?: string | null;
  paidStatementId?: string | null;
  isCreditCardPayment?: boolean;
  dedupKey?: string | null;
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

