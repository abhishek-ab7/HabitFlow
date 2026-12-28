import { applyTransactionBalance, insertFinanceTransaction } from '../vault-mutations';
import { create } from 'zustand';
import {
  calculateMonthlySummary,
  calculateNetWorthSummary,
  calculateUpcomingFinancialObligations,
  generateUuid,
  getIstMonthKey,
  getNowIso,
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
  type FinanceTransactionFormData,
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
  const isDeleting = Boolean(patch.deletedAt);
  const tables = isDeleting
    ? (['financeTransactions', 'financeAccounts', 'debtRecords', 'debtInstallments'] as const)
    : (['financeTransactions', 'financeAccounts'] as const);
  const result = await db.transaction(tables, async (tx) => {
    const table = tx.getTable<FinanceTransaction>('financeTransactions');
    const old = await table.get(id);
    if (!old || old.deletedAt || old.userId !== resolveRuntimeUserId()) return;
    const now = getNowIso();
    const row = { ...old, ...patch, id, userId: old.userId, updatedAt: now };
    row.monthKey = row.date.slice(0, 7);
    const accounts: FinanceAccount[] = [];
    if (row.deletedAt || row.type !== old.type || row.amount !== old.amount ||
        row.accountId !== old.accountId || row.toAccountId !== old.toAccountId) {
      accounts.push(...await applyTransactionBalance(tx, old, -1));
      if (!row.deletedAt) accounts.push(...await applyTransactionBalance(tx, row));
    }
    let updatedDebt: DebtRecord | undefined;
    let revertedInstallmentId: string | undefined;
    if (isDeleting && old.linkedDebtId && old.linkedDebtInstallmentId) {
      const debtTable = tx.getTable<DebtRecord>('debtRecords');
      const debt = await debtTable.get(old.linkedDebtId);
      if (debt && !debt.deletedAt) {
        const newRepaid = Math.max(0, debt.totalRepaidAmount - old.amount);
        const newRemaining = Math.max(0, debt.principalAmount - newRepaid);
        const debtPatch: Partial<DebtRecord> = {
          totalRepaidAmount: newRepaid,
          remainingAmount: newRemaining,
          status: newRemaining > 0 ? 'active' : 'settled',
          updatedAt: now,
        };
        await debtTable.update(debt.id, debtPatch);
        updatedDebt = { ...debt, ...debtPatch };
      }
      await tx.getTable<DebtInstallment>('debtInstallments').update(old.linkedDebtInstallmentId, {
        deletedAt: now,
        updatedAt: now,
      });
      revertedInstallmentId = old.linkedDebtInstallmentId;
    }
    await table.update(id, { ...patch, id, userId: row.userId, updatedAt: row.updatedAt, monthKey: row.monthKey });
    return { row, accounts, updatedDebt, revertedInstallmentId };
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
    const uid = resolveRuntimeUserId();
    const db = getControllersRuntime().db;
    const tables = data.linkedDebtId
      ? (['financeTransactions', 'financeAccounts', 'debtRecords', 'debtInstallments'] as const)
      : (['financeTransactions', 'financeAccounts'] as const);
    const { row, accounts, updatedDebt, installment } = await db.transaction(tables, async (tx) => {
      const debt = data.linkedDebtId
        ? await tx.getTable<DebtRecord>('debtRecords').get(data.linkedDebtId)
        : undefined;
      const validDebt = debt && !debt.deletedAt && (!debt.userId || debt.userId === uid) ? debt : undefined;
      const installmentId = validDebt ? generateUuid() : undefined;
      const txPayload = validDebt ? { ...data, linkedDebtInstallmentId: installmentId } : data;
      const inserted = await insertFinanceTransaction(tx, txPayload, uid);
      let nextDebt: DebtRecord | undefined;
      let nextInstallment: DebtInstallment | undefined;
      if (validDebt && installmentId) {
        const now = getNowIso();
        const newRepaid = validDebt.totalRepaidAmount + inserted.row.amount;
        const newRemaining = Math.max(0, validDebt.principalAmount - newRepaid);
        nextInstallment = {
          id: installmentId,
          userId: uid,
          debtId: validDebt.id,
          amount: inserted.row.amount,
          date: inserted.row.date,
          monthKey: inserted.row.monthKey,
          paymentMethod: 'offset_expense',
          transactionId: inserted.row.id,
          note: inserted.row.title,
          balanceAfterPayment: newRemaining,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        const debtPatch: Partial<DebtRecord> = {
          totalRepaidAmount: newRepaid,
          remainingAmount: newRemaining,
          status: newRemaining <= 0 ? 'settled' : 'active',
          updatedAt: now,
        };
        await tx.getTable<DebtInstallment>('debtInstallments').add(nextInstallment);
        await tx.getTable<DebtRecord>('debtRecords').update(validDebt.id, debtPatch);
        nextDebt = { ...validDebt, ...debtPatch };
      }
      return { row: inserted.row, accounts: inserted.accounts, updatedDebt: nextDebt, installment: nextInstallment };
    });
    set((s) => ({
      transactions: [row, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)),
      accounts: mergeAccounts(s.accounts, accounts),
      ...(updatedDebt
        ? { debtRecords: s.debtRecords.map((d) => (d.id === updatedDebt.id ? updatedDebt : d)) }
        : {}),
      ...(installment ? { debtInstallments: [installment, ...s.debtInstallments] } : {}),
    }));
    return row;
  },
  addSplitTransactions: async ({ base, splits }) => {
    const validSplits = splits.filter((s) => s.amount > 0 && s.categoryId);
    if (validSplits.length === 0) return [];
    const uid = resolveRuntimeUserId();
    const db = getControllersRuntime().db;
    const splitGroupId = generateUuid();
    const categoriesById = new Map(get().categories.map((c) => [c.id, c]));
    const { created, changedAccounts } = await db.transaction(
      ['financeTransactions', 'financeAccounts'],
      async (tx) => {
        const createdRows: FinanceTransaction[] = [];
        const accountMap = new Map<string, FinanceAccount>();
        for (let i = 0; i < validSplits.length; i++) {
          const part = validSplits[i];
          const cat = categoriesById.get(part.categoryId);
          const legData: FinanceTransactionFormData = {
            ...base,
            title: `${base.title.trim()} (${cat?.name || `Part ${i + 1}`})`,
            amount: Number(part.amount),
            categoryId: part.categoryId,
            subcategory: part.subcategory ?? base.subcategory,
            notes: [base.notes, part.note].filter(Boolean).join(' · ') || undefined,
            tags: Array.from(new Set([...(base.tags ?? []), 'multi-split'])),
            splitGroupId,
          };
          const { row, accounts } = await insertFinanceTransaction(tx, legData, uid);
          createdRows.push(row);
          for (const acc of accounts) accountMap.set(acc.id, acc);
        }
        return { created: createdRows, changedAccounts: Array.from(accountMap.values()) };
      }
    );
    set((s) => ({
      transactions: [...created, ...s.transactions].sort((a, b) => b.date.localeCompare(a.date)),
      accounts: mergeAccounts(s.accounts, changedAccounts),
    }));
    return created;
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
    const result = await changeTransaction(id, { deletedAt: getNowIso() });
    if (result) set((s) => ({
      transactions: s.transactions.filter((t) => t.id !== id),
      accounts: mergeAccounts(s.accounts, result.accounts),
      ...(result.updatedDebt
        ? { debtRecords: s.debtRecords.map((d) => (d.id === result.updatedDebt!.id ? result.updatedDebt! : d)) }
        : {}),
      ...(result.revertedInstallmentId
        ? { debtInstallments: s.debtInstallments.filter((i) => i.id !== result.revertedInstallmentId) }
        : {}),
    }));
  },
  setDefaultAccount: async (accountId) => {
    const uid = resolveRuntimeUserId();
    const target = get().accounts.find((a) => a.id === accountId && !a.deletedAt && !a.archived);
    if (!target) return;
    const db = getControllersRuntime().db;
    const now = getNowIso();
    const updatedRows = await db.transaction(['financeAccounts'], async (tx) => {
      const table = tx.getTable<FinanceAccount>('financeAccounts');
      const userAccounts = await table.getActive(uid);
      const changed: FinanceAccount[] = [];
      for (const acc of userAccounts) {
        const shouldBeDefault = acc.id === accountId;
        if (Boolean(acc.isDefault) !== shouldBeDefault) {
          const patch = { isDefault: shouldBeDefault, updatedAt: now };
          await table.update(acc.id, patch);
          changed.push({ ...acc, ...patch });
        }
      }
      return changed;
    });
    if (updatedRows.length > 0) {
      set((s) => ({ accounts: mergeAccounts(s.accounts, updatedRows) }));
    }
  },
  applyCategorizationRules: (rawTextOrMerchant) => {
    const normalized = (rawTextOrMerchant || '').toLowerCase();
    if (!normalized) return {};
    const matched = get().financeCategorizationRules.find((r) => {
      if (!r.isActive || r.deletedAt) return false;
      const pattern = r.matchPattern.toLowerCase().trim();
      return Boolean(pattern) && normalized.includes(pattern);
    });
    if (!matched) return {};
    return {
      rule: matched,
      categoryId: matched.categoryId,
      cleanMerchantName: matched.cleanMerchantName,
      tags: matched.defaultTags,
    };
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
      accounts: s.accounts,
      creditCardStatements: s.creditCardStatements,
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
