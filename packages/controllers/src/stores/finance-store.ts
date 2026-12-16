import { applyTransactionBalance, insertFinanceTransaction } from '../vault-mutations';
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
import { getControllersRuntime, loadTableFields, resolveRuntimeUserId } from '../runtime';
import {
  createFinanceRecord,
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

function mergeAccounts(accounts: FinanceAccount[], changed: FinanceAccount[]) {
  const byId = new Map(changed.map((account) => [account.id, account]));
  return accounts.map((a) => byId.get(a.id) ?? a);
}

async function changeTransaction(id: string, patch: Partial<FinanceTransaction>) {
  const db = getControllersRuntime().db;
  const result = await db.transaction(['financeTransactions', 'financeAccounts'], async (tx) => {
    const table = tx.getTable<FinanceTransaction>('financeTransactions');
    const old = await table.get(id);
    if (!old || old.deletedAt || old.userId !== resolveRuntimeUserId()) return;
    const row = { ...old, ...patch, id, userId: old.userId, updatedAt: new Date().toISOString() };
    row.monthKey = row.date.slice(0, 7);
    const accounts: FinanceAccount[] = [];
    if (row.deletedAt || row.type !== old.type || row.amount !== old.amount ||
        row.accountId !== old.accountId || row.toAccountId !== old.toAccountId) {
      accounts.push(...await applyTransactionBalance(tx, old, -1));
      if (!row.deletedAt) accounts.push(...await applyTransactionBalance(tx, row));
    }
    await table.update(id, { ...patch, id, userId: row.userId, updatedAt: row.updatedAt, monthKey: row.monthKey });
    return { row, accounts };
  });
  return result;
}

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  ...EMPTY_FINANCE_LISTS,
  selectedMonthKey: getIstMonthKey(),
  isLoading: false,
  error: null,

  setSelectedMonthKey: (monthKey) => set({ selectedMonthKey: monthKey }),

  loadFinance: async (tables) => {
    set({ isLoading: true, error: null });
    try {
      const uid = resolveRuntimeUserId();
      const db = getControllersRuntime().db;
      const fields = await loadTableFields<FinanceStoreState>({
        financeAccounts: async () => ({ accounts: await db.getTable<FinanceAccount>('financeAccounts').getActive(uid) }),
        financeCategories: async () => ({ categories: (await db.getTable<FinanceCategory>('financeCategories').getActive(uid)).sort((a, b) => a.order - b.order) }),
        financeTransactions: async () => ({ transactions: (await db.getTable<FinanceTransaction>('financeTransactions').getActive(uid)).sort((a, b) => b.date.localeCompare(a.date)) }),
        financeBudgets: async () => ({ budgets: await db.getTable<FinanceBudget>('financeBudgets').getActive(uid) }),
        creditCardStatements: async () => ({ creditCardStatements: await db.getTable<CreditCardStatement>('creditCardStatements').getActive(uid) }),
        monthlyCommitments: async () => ({ monthlyCommitments: await db.getTable<MonthlyCommitment>('monthlyCommitments').getActive(uid) }),
        debtRecords: async () => ({ debtRecords: await db.getTable<DebtRecord>('debtRecords').getActive(uid) }),
        debtInstallments: async () => ({ debtInstallments: await db.getTable<DebtInstallment>('debtInstallments').getActive(uid) }),
        emiTrackers: async () => ({ emiTrackers: await db.getTable<EmiTracker>('emiTrackers').getActive(uid) }),
        financeSipPlans: async () => ({ financeSipPlans: await db.getTable<FinanceSipPlan>('financeSipPlans').getActive(uid) }),
        financeRecurringBills: async () => ({ financeRecurringBills: await db.getTable<FinanceRecurringBill>('financeRecurringBills').getActive(uid) }),
        financeCategorizationRules: async () => ({ financeCategorizationRules: await db.getTable<FinanceCategorizationRule>('financeCategorizationRules').getActive(uid) }),
        financeNetWorthSnapshots: async () => ({ financeNetWorthSnapshots: await db.getTable<FinanceNetWorthSnapshot>('financeNetWorthSnapshots').getActive(uid) }),
      }, tables);
      if (uid === resolveRuntimeUserId()) set({ ...fields, isLoading: false });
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
    const db = getControllersRuntime().db;
    const { row, accounts } = await db.transaction(['financeTransactions', 'financeAccounts'], (tx) =>
      insertFinanceTransaction(tx, data, resolveRuntimeUserId()));
    set((s) => ({ transactions: [row, ...s.transactions], accounts: mergeAccounts(s.accounts, accounts) }));
    return row;
  },
  splitTransactionWithFriend: (params) => splitTransactionWithFriendInStore(set, params),
  updateTransaction: async (id, patch) => {
    const result = await changeTransaction(id, patch);
    if (!result) return undefined;
    set((s) => ({
      transactions: s.transactions.map((t) => t.id === id ? result.row : t),
      accounts: mergeAccounts(s.accounts, result.accounts),
    }));
    return result.row;
  },
  deleteTransaction: async (id) => {
    const result = await changeTransaction(id, { deletedAt: new Date().toISOString() });
    if (result) set((s) => ({
      transactions: s.transactions.filter((t) => t.id !== id),
      accounts: mergeAccounts(s.accounts, result.accounts),
    }));
  },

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
