import { create } from 'zustand';
import {
  calculateMonthlySummary,
  calculateNetWorthSummary,
  calculateUpcomingFinancialObligations,
  getIstMonthKey,
  type CreditCardStatement,
  type DebtInstallment,
  type DebtRecord,
  type EmiTracker,
  type FinanceAccount,
  type FinanceBudget,
  type FinanceCategorizationRule,
  type FinanceCategory,
  type FinanceNetWorthSnapshot,
  type FinanceRecurringBill,
  type FinanceSipPlan,
  type FinanceTransaction,
  type MonthlyCommitment,
} from '@habitflow/core';
import { resolveRuntimeUserId } from '../runtime';
import {
  createFinanceRecord,
  loadActiveUserRows,
  softDeleteFinanceRecord,
  updateFinanceRecord,
} from './finance-store-helpers';
import { splitTransactionWithFriendInStore } from './finance-split-helpers';
import type {
  FinanceStoreState,
  SafeToSpendSnapshot,
  SplitTransactionWithFriendParams,
  SplitTransactionWithFriendResult,
} from './finance-store-types';

export type {
  FinanceStoreState,
  SafeToSpendSnapshot,
  SplitTransactionWithFriendParams,
  SplitTransactionWithFriendResult,
};

const EMPTY_FINANCE_LISTS = {
  accounts: [] as FinanceAccount[],
  categories: [] as FinanceCategory[],
  transactions: [] as FinanceTransaction[],
  budgets: [] as FinanceBudget[],
  creditCardStatements: [] as CreditCardStatement[],
  monthlyCommitments: [] as MonthlyCommitment[],
  debtRecords: [] as DebtRecord[],
  debtInstallments: [] as DebtInstallment[],
  emiTrackers: [] as EmiTracker[],
  financeSipPlans: [] as FinanceSipPlan[],
  financeRecurringBills: [] as FinanceRecurringBill[],
  financeCategorizationRules: [] as FinanceCategorizationRule[],
  financeNetWorthSnapshots: [] as FinanceNetWorthSnapshot[],
};

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  ...EMPTY_FINANCE_LISTS,
  selectedMonthKey: getIstMonthKey(),
  isLoading: false,
  error: null,

  setSelectedMonthKey: (monthKey) => set({ selectedMonthKey: monthKey }),

  loadFinance: async () => {
    set({ isLoading: true, error: null });
    try {
      const uid = resolveRuntimeUserId();
      const [
        accounts, categories, transactions, budgets, creditCardStatements,
        monthlyCommitments, debtRecords, debtInstallments, emiTrackers,
        financeSipPlans, financeRecurringBills, financeCategorizationRules, financeNetWorthSnapshots,
      ] = await Promise.all([
        loadActiveUserRows<FinanceAccount>('financeAccounts', uid),
        loadActiveUserRows<FinanceCategory>('financeCategories', uid),
        loadActiveUserRows<FinanceTransaction>('financeTransactions', uid),
        loadActiveUserRows<FinanceBudget>('financeBudgets', uid),
        loadActiveUserRows<CreditCardStatement>('creditCardStatements', uid),
        loadActiveUserRows<MonthlyCommitment>('monthlyCommitments', uid),
        loadActiveUserRows<DebtRecord>('debtRecords', uid),
        loadActiveUserRows<DebtInstallment>('debtInstallments', uid),
        loadActiveUserRows<EmiTracker>('emiTrackers', uid),
        loadActiveUserRows<FinanceSipPlan>('financeSipPlans', uid),
        loadActiveUserRows<FinanceRecurringBill>('financeRecurringBills', uid),
        loadActiveUserRows<FinanceCategorizationRule>('financeCategorizationRules', uid),
        loadActiveUserRows<FinanceNetWorthSnapshot>('financeNetWorthSnapshots', uid),
      ]);

      set({
        accounts,
        categories: [...categories].sort((a, b) => a.order - b.order),
        transactions: [...transactions].sort((a, b) => b.date.localeCompare(a.date)),
        budgets,
        creditCardStatements,
        monthlyCommitments,
        debtRecords,
        debtInstallments,
        emiTrackers,
        financeSipPlans,
        financeRecurringBills,
        financeCategorizationRules,
        financeNetWorthSnapshots,
        isLoading: false,
      });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load finance data', isLoading: false });
      throw err;
    }
  },

  createAccount: async (data) => {
    const row = await createFinanceRecord<FinanceAccount>('financeAccounts', data);
    set((s) => ({ accounts: [...s.accounts, row] }));
    return row;
  },
  updateAccount: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('financeAccounts', get().accounts, id, patch);
    set({ accounts: nextList });
    return updated;
  },
  deleteAccount: async (id) => set({ accounts: await softDeleteFinanceRecord('financeAccounts', get().accounts, id) }),

  createCategory: async (data) => {
    const row = await createFinanceRecord<FinanceCategory>('financeCategories', data);
    set((s) => ({ categories: [...s.categories, row].sort((a, b) => a.order - b.order) }));
    return row;
  },
  updateCategory: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('financeCategories', get().categories, id, patch);
    set({ categories: nextList });
    return updated;
  },
  deleteCategory: async (id) => set({ categories: await softDeleteFinanceRecord('financeCategories', get().categories, id) }),

  createTransaction: async (data) => {
    const date = data.date.slice(0, 10);
    const row = await createFinanceRecord<FinanceTransaction>('financeTransactions', {
      ...data,
      date,
      monthKey: date.slice(0, 7),
      tags: data.tags ?? [],
      isRecurring: Boolean(data.isRecurring),
    });
    set((s) => ({ transactions: [row, ...s.transactions] }));
    return row;
  },
  splitTransactionWithFriend: (params) => splitTransactionWithFriendInStore(get, params),
  updateTransaction: async (id, patch) => {
    const nextPatch = patch.date ? { ...patch, monthKey: patch.date.slice(0, 7) } : patch;
    const { updated, nextList } = await updateFinanceRecord('financeTransactions', get().transactions, id, nextPatch);
    set({ transactions: nextList });
    return updated;
  },
  deleteTransaction: async (id) =>
    set({ transactions: await softDeleteFinanceRecord('financeTransactions', get().transactions, id) }),

  upsertBudget: async (data) => {
    const existing = get().budgets.find((b) => b.monthKey === data.monthKey);
    if (existing) {
      const { updated, nextList } = await updateFinanceRecord('financeBudgets', get().budgets, existing.id, data);
      set({ budgets: nextList });
      return updated!;
    }
    const row = await createFinanceRecord<FinanceBudget>('financeBudgets', data);
    set((s) => ({ budgets: [...s.budgets, row] }));
    return row;
  },
  deleteBudget: async (id) => set({ budgets: await softDeleteFinanceRecord('financeBudgets', get().budgets, id) }),

  createCreditCardStatement: async (data) => {
    const row = await createFinanceRecord<CreditCardStatement>('creditCardStatements', data);
    set((s) => ({ creditCardStatements: [...s.creditCardStatements, row] }));
    return row;
  },
  updateCreditCardStatement: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('creditCardStatements', get().creditCardStatements, id, patch);
    set({ creditCardStatements: nextList });
    return updated;
  },
  deleteCreditCardStatement: async (id) =>
    set({ creditCardStatements: await softDeleteFinanceRecord('creditCardStatements', get().creditCardStatements, id) }),

  createCommitment: async (data) => {
    const row = await createFinanceRecord<MonthlyCommitment>('monthlyCommitments', data);
    set((s) => ({ monthlyCommitments: [...s.monthlyCommitments, row] }));
    return row;
  },
  updateCommitment: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('monthlyCommitments', get().monthlyCommitments, id, patch);
    set({ monthlyCommitments: nextList });
    return updated;
  },
  deleteCommitment: async (id) =>
    set({ monthlyCommitments: await softDeleteFinanceRecord('monthlyCommitments', get().monthlyCommitments, id) }),

  createDebtRecord: async (data) => {
    const row = await createFinanceRecord<DebtRecord>('debtRecords', data);
    set((s) => ({ debtRecords: [...s.debtRecords, row] }));
    return row;
  },
  updateDebtRecord: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('debtRecords', get().debtRecords, id, patch);
    set({ debtRecords: nextList });
    return updated;
  },
  deleteDebtRecord: async (id) =>
    set({ debtRecords: await softDeleteFinanceRecord('debtRecords', get().debtRecords, id) }),

  createDebtInstallment: async (data) => {
    const row = await createFinanceRecord<DebtInstallment>('debtInstallments', data);
    set((s) => ({ debtInstallments: [...s.debtInstallments, row] }));
    return row;
  },
  deleteDebtInstallment: async (id) =>
    set({ debtInstallments: await softDeleteFinanceRecord('debtInstallments', get().debtInstallments, id) }),

  createEmiTracker: async (data) => {
    const row = await createFinanceRecord<EmiTracker>('emiTrackers', data);
    set((s) => ({ emiTrackers: [...s.emiTrackers, row] }));
    return row;
  },
  updateEmiTracker: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('emiTrackers', get().emiTrackers, id, patch);
    set({ emiTrackers: nextList });
    return updated;
  },
  deleteEmiTracker: async (id) =>
    set({ emiTrackers: await softDeleteFinanceRecord('emiTrackers', get().emiTrackers, id) }),

  createSipPlan: async (data) => {
    const row = await createFinanceRecord<FinanceSipPlan>('financeSipPlans', data);
    set((s) => ({ financeSipPlans: [...s.financeSipPlans, row] }));
    return row;
  },
  updateSipPlan: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('financeSipPlans', get().financeSipPlans, id, patch);
    set({ financeSipPlans: nextList });
    return updated;
  },
  deleteSipPlan: async (id) =>
    set({ financeSipPlans: await softDeleteFinanceRecord('financeSipPlans', get().financeSipPlans, id) }),

  createRecurringBill: async (data) => {
    const row = await createFinanceRecord<FinanceRecurringBill>('financeRecurringBills', data);
    set((s) => ({ financeRecurringBills: [...s.financeRecurringBills, row] }));
    return row;
  },
  updateRecurringBill: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('financeRecurringBills', get().financeRecurringBills, id, patch);
    set({ financeRecurringBills: nextList });
    return updated;
  },
  deleteRecurringBill: async (id) =>
    set({ financeRecurringBills: await softDeleteFinanceRecord('financeRecurringBills', get().financeRecurringBills, id) }),

  createCategorizationRule: async (data) => {
    const row = await createFinanceRecord<FinanceCategorizationRule>('financeCategorizationRules', data);
    set((s) => ({ financeCategorizationRules: [...s.financeCategorizationRules, row] }));
    return row;
  },
  updateCategorizationRule: async (id, patch) => {
    const { updated, nextList } = await updateFinanceRecord('financeCategorizationRules', get().financeCategorizationRules, id, patch);
    set({ financeCategorizationRules: nextList });
    return updated;
  },
  deleteCategorizationRule: async (id) =>
    set({ financeCategorizationRules: await softDeleteFinanceRecord('financeCategorizationRules', get().financeCategorizationRules, id) }),

  createNetWorthSnapshot: async (data) => {
    const row = await createFinanceRecord<FinanceNetWorthSnapshot>('financeNetWorthSnapshots', data);
    set((s) => ({ financeNetWorthSnapshots: [...s.financeNetWorthSnapshots, row] }));
    return row;
  },
  deleteNetWorthSnapshot: async (id) =>
    set({ financeNetWorthSnapshots: await softDeleteFinanceRecord('financeNetWorthSnapshots', get().financeNetWorthSnapshots, id) }),

  getMonthlySummary: (monthKey = get().selectedMonthKey, referenceDate) => {
    const s = get();
    return calculateMonthlySummary({
      monthKey,
      transactions: s.transactions,
      categories: s.categories,
      budgets: s.budgets,
      commitments: s.monthlyCommitments,
      emiTrackers: s.emiTrackers,
      debtRecords: s.debtRecords,
      debtInstallments: s.debtInstallments,
      recurringBills: s.financeRecurringBills,
      sipPlans: s.financeSipPlans,
      referenceDate,
    });
  },

  getSafeToSpend: (monthKey = get().selectedMonthKey, referenceDate) => {
    const summary = get().getMonthlySummary(monthKey, referenceDate);
    return {
      monthKey: summary.monthKey,
      safeToSpendMonthly: summary.safeToSpendMonthly,
      safeToSpendDaily: summary.safeToSpendDaily,
      remainingDaysInMonth: summary.remainingDaysInMonth,
      totalSpent: summary.totalSpent,
      monthlyBudget: summary.monthlyBudget,
    };
  },

  getNetWorthSummary: () => {
    const s = get();
    return calculateNetWorthSummary({
      accounts: s.accounts,
      sipPlans: s.financeSipPlans,
      debtRecords: s.debtRecords,
      emiTrackers: s.emiTrackers,
      transactions: s.transactions,
      creditCardStatements: s.creditCardStatements,
    });
  },

  getUpcomingObligations: (referenceDate, withinDays = 7) => {
    const s = get();
    return calculateUpcomingFinancialObligations({
      transactions: s.transactions,
      commitments: s.monthlyCommitments,
      emiTrackers: s.emiTrackers,
      debtRecords: s.debtRecords,
      debtInstallments: s.debtInstallments,
      recurringBills: s.financeRecurringBills,
      sipPlans: s.financeSipPlans,
      currentDate: referenceDate,
      withinDays,
    });
  },

  resetStore: () =>
    set({ ...EMPTY_FINANCE_LISTS, selectedMonthKey: getIstMonthKey(), isLoading: false, error: null }),
}));
