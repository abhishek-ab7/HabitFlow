import type { SyncTableName } from '@habitflow/storage';
import type {
  CreditCardStatement,
  DebtInstallment,
  DebtRecord,
  EmiTracker,
  FinanceAccount,
  FinanceBudget,
  FinanceCategorizationRule,
  FinanceCategory,
  FinanceNetWorthSnapshot,
  FinanceRecurringBill,
  FinanceSipPlan,
  FinanceTransaction,
  FinanceTransactionFormData,
  FinancialObligationItem,
  FriendSplitRequest,
  MonthlyCommitment,
  MonthlyFinanceSummary,
  NetWorthSummaryResult,
} from '@habitflow/core';
import type { SoftDeletableEntity } from './finance-store-helpers';

export type NewFinanceEntity<T extends SoftDeletableEntity> = Omit<
  T,
  'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'
> & { id?: string };

export interface SafeToSpendSnapshot {
  monthKey: string;
  safeToSpendMonthly: number;
  safeToSpendDaily: number;
  remainingDaysInMonth: number;
  totalSpent: number;
  monthlyBudget: number;
}

export type SplitTransactionWithFriendParams = FriendSplitRequest;

export interface SplitTransactionWithFriendResult {
  transaction: FinanceTransaction;
  debt: DebtRecord;
  debts: DebtRecord[];
  transactions: FinanceTransaction[];
}

export interface FinanceStoreState {
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  creditCardStatements: CreditCardStatement[];
  monthlyCommitments: MonthlyCommitment[];
  debtRecords: DebtRecord[];
  debtInstallments: DebtInstallment[];
  emiTrackers: EmiTracker[];
  financeSipPlans: FinanceSipPlan[];
  financeRecurringBills: FinanceRecurringBill[];
  financeCategorizationRules: FinanceCategorizationRule[];
  financeNetWorthSnapshots: FinanceNetWorthSnapshot[];
  selectedMonthKey: string;
  isLoading: boolean;
  error: string | null;

  loadFinance: (tables?: readonly SyncTableName[]) => Promise<void>;
  setSelectedMonthKey: (monthKey: string) => void;

  createAccount: (data: NewFinanceEntity<FinanceAccount>) => Promise<FinanceAccount>;
  updateAccount: (id: string, patch: Partial<FinanceAccount>) => Promise<FinanceAccount | undefined>;
  deleteAccount: (id: string) => Promise<void>;

  createCategory: (data: NewFinanceEntity<FinanceCategory>) => Promise<FinanceCategory>;
  updateCategory: (id: string, patch: Partial<FinanceCategory>) => Promise<FinanceCategory | undefined>;
  deleteCategory: (id: string) => Promise<void>;

  createTransaction: (data: FinanceTransactionFormData) => Promise<FinanceTransaction>;
  addSplitTransactions: (params: {
    base: Omit<FinanceTransactionFormData, 'amount' | 'categoryId'>;
    splits: Array<{ categoryId: string; amount: number; subcategory?: string; note?: string }>;
  }) => Promise<FinanceTransaction[]>;
  splitTransactionWithFriend: (
    params: SplitTransactionWithFriendParams
  ) => Promise<SplitTransactionWithFriendResult>;
  updateTransaction: (id: string, patch: Partial<FinanceTransaction>) => Promise<FinanceTransaction | undefined>;
  deleteTransaction: (id: string) => Promise<void>;
  setDefaultAccount: (accountId: string) => Promise<void>;
  applyCategorizationRules: (rawTextOrMerchant: string) => {
    rule?: FinanceCategorizationRule;
    categoryId?: string;
    cleanMerchantName?: string;
    tags?: string[];
  };

  upsertBudget: (data: NewFinanceEntity<FinanceBudget>) => Promise<FinanceBudget>;
  deleteBudget: (id: string) => Promise<void>;

  createCreditCardStatement: (data: NewFinanceEntity<CreditCardStatement>) => Promise<CreditCardStatement>;
  updateCreditCardStatement: (id: string, patch: Partial<CreditCardStatement>) => Promise<CreditCardStatement | undefined>;
  deleteCreditCardStatement: (id: string) => Promise<void>;

  createCommitment: (data: NewFinanceEntity<MonthlyCommitment>) => Promise<MonthlyCommitment>;
  updateCommitment: (id: string, patch: Partial<MonthlyCommitment>) => Promise<MonthlyCommitment | undefined>;
  deleteCommitment: (id: string) => Promise<void>;

  createDebtRecord: (data: NewFinanceEntity<DebtRecord>) => Promise<DebtRecord>;
  updateDebtRecord: (id: string, patch: Partial<DebtRecord>) => Promise<DebtRecord | undefined>;
  deleteDebtRecord: (id: string) => Promise<void>;

  createDebtInstallment: (data: NewFinanceEntity<DebtInstallment>) => Promise<DebtInstallment>;
  deleteDebtInstallment: (id: string) => Promise<void>;

  createEmiTracker: (data: NewFinanceEntity<EmiTracker>) => Promise<EmiTracker>;
  updateEmiTracker: (id: string, patch: Partial<EmiTracker>) => Promise<EmiTracker | undefined>;
  deleteEmiTracker: (id: string) => Promise<void>;

  createSipPlan: (data: NewFinanceEntity<FinanceSipPlan>) => Promise<FinanceSipPlan>;
  updateSipPlan: (id: string, patch: Partial<FinanceSipPlan>) => Promise<FinanceSipPlan | undefined>;
  deleteSipPlan: (id: string) => Promise<void>;

  createRecurringBill: (data: NewFinanceEntity<FinanceRecurringBill>) => Promise<FinanceRecurringBill>;
  updateRecurringBill: (id: string, patch: Partial<FinanceRecurringBill>) => Promise<FinanceRecurringBill | undefined>;
  deleteRecurringBill: (id: string) => Promise<void>;

  createCategorizationRule: (data: NewFinanceEntity<FinanceCategorizationRule>) => Promise<FinanceCategorizationRule>;
  updateCategorizationRule: (id: string, patch: Partial<FinanceCategorizationRule>) => Promise<FinanceCategorizationRule | undefined>;
  deleteCategorizationRule: (id: string) => Promise<void>;

  createNetWorthSnapshot: (data: NewFinanceEntity<FinanceNetWorthSnapshot>) => Promise<FinanceNetWorthSnapshot>;
  deleteNetWorthSnapshot: (id: string) => Promise<void>;

  getMonthlySummary: (monthKey?: string, referenceDate?: string) => MonthlyFinanceSummary;
  getSafeToSpend: (monthKey?: string, referenceDate?: string) => SafeToSpendSnapshot;
  getNetWorthSummary: () => NetWorthSummaryResult;
  getUpcomingObligations: (referenceDate?: string, withinDays?: number) => FinancialObligationItem[];
  resetStore: () => void;
}
