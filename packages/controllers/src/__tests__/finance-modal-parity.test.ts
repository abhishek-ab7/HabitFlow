import { beforeEach, describe, expect, it } from 'vitest';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  configureControllersRuntime,
  resetControllersRuntime,
  useFinanceStore,
  useFitnessStore,
} from '../index';

function createMemoryKv(): KeyValueStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('finance & fitness transaction modal parity actions', () => {
  const userId = 'user-parity-1';

  beforeEach(() => {
    resetControllersRuntime();
    configureControllersRuntime({
      db: createMemoryDatabaseAdapter(),
      kv: createMemoryKv(),
      getUserId: () => userId,
    });
    useFinanceStore.getState().resetStore();
    useFitnessStore.getState().resetStore();
  });

  it('setDefaultAccount switches isDefault exclusively across user accounts', async () => {
    const a1 = await useFinanceStore.getState().createAccount({
      name: 'UPI Bank',
      type: 'upi',
      balance: 5000,
      currency: 'INR',
      color: '#10b981',
      icon: 'Smartphone',
      isDefault: true,
      archived: false,
    });
    const a2 = await useFinanceStore.getState().createAccount({
      name: 'Slice Card',
      type: 'credit_card',
      balance: 0,
      currency: 'INR',
      color: '#0ea5e9',
      icon: 'CreditCard',
      isDefault: false,
      archived: false,
    });

    await useFinanceStore.getState().setDefaultAccount(a2.id);

    const accounts = useFinanceStore.getState().accounts;
    expect(accounts.find((a) => a.id === a1.id)?.isDefault).toBe(false);
    expect(accounts.find((a) => a.id === a2.id)?.isDefault).toBe(true);

    await useFinanceStore.getState().loadFinance();
    const reloaded = useFinanceStore.getState().accounts;
    expect(reloaded.find((a) => a.id === a1.id)?.isDefault).toBe(false);
    expect(reloaded.find((a) => a.id === a2.id)?.isDefault).toBe(true);
  });

  it('applyCategorizationRules matches active rules and returns categoryId and tags', async () => {
    const foodCat = await useFinanceStore.getState().createCategory({
      name: 'Food & Dining',
      slug: 'food-dining',
      type: 'expense',
      icon: 'Utensils',
      color: '#f59e0b',
      monthlyBudgetLimit: 5000,
      subcategories: [],
      order: 0,
      isSystem: true,
      archived: false,
    });

    await useFinanceStore.getState().createCategorizationRule({
      matchPattern: 'swiggy',
      cleanMerchantName: 'Swiggy',
      categoryId: foodCat.id,
      defaultTags: ['delivery', 'food'],
      isActive: true,
    });

    const match = useFinanceStore.getState().applyCategorizationRules('Paid 420 Swiggy dinner');
    expect(match.categoryId).toBe(foodCat.id);
    expect(match.cleanMerchantName).toBe('Swiggy');
    expect(match.tags).toEqual(['delivery', 'food']);
    expect(useFinanceStore.getState().applyCategorizationRules('Random merchant')).toEqual({});
  });

  it('addSplitTransactions creates linked multi-split rows and adjusts account balance once', async () => {
    const acc = await useFinanceStore.getState().createAccount({
      name: 'Axis Bank',
      type: 'bank',
      balance: 1000,
      currency: 'INR',
      color: '#3b82f6',
      icon: 'Landmark',
      isDefault: true,
      archived: false,
    });
    const food = await useFinanceStore.getState().createCategory({
      name: 'Food',
      slug: 'food',
      type: 'expense',
      icon: 'Utensils',
      color: '#f59e0b',
      monthlyBudgetLimit: 0,
      subcategories: [],
      order: 0,
      isSystem: false,
      archived: false,
    });
    const home = await useFinanceStore.getState().createCategory({
      name: 'Groceries',
      slug: 'groceries',
      type: 'expense',
      icon: 'ShoppingBasket',
      color: '#10b981',
      monthlyBudgetLimit: 0,
      subcategories: [],
      order: 1,
      isSystem: false,
      archived: false,
    });

    const created = await useFinanceStore.getState().addSplitTransactions({
      base: {
        title: 'BigBasket Order',
        type: 'expense',
        accountId: acc.id,
        date: '2026-12-23',
        tags: ['weekly'],
      },
      splits: [
        { categoryId: food.id, amount: 300, note: 'Snacks' },
        { categoryId: home.id, amount: 700, note: 'Veggies' },
      ],
    });

    expect(created).toHaveLength(2);
    expect(created[0].splitGroupId).toBeTruthy();
    expect(created[0].splitGroupId).toBe(created[1].splitGroupId);
    expect(created[0].title).toBe('BigBasket Order (Food)');
    expect(created[1].title).toBe('BigBasket Order (Groceries)');
    expect(created[0].tags).toEqual(expect.arrayContaining(['weekly', 'multi-split']));
    expect(useFinanceStore.getState().accounts.find((a) => a.id === acc.id)?.balance).toBe(0);
  });

  it('createTransaction with linkedDebtId creates offset installment and deleteTransaction reverts it', async () => {
    const acc = await useFinanceStore.getState().createAccount({
      name: 'Cash',
      type: 'cash',
      balance: 2000,
      currency: 'INR',
      color: '#10b981',
      icon: 'Banknote',
      isDefault: true,
      archived: false,
    });
    const cat = await useFinanceStore.getState().createCategory({
      name: 'Other',
      slug: 'other',
      type: 'expense',
      icon: 'Tag',
      color: '#64748b',
      monthlyBudgetLimit: 0,
      subcategories: [],
      order: 0,
      isSystem: false,
      archived: false,
    });
    const debt = await useFinanceStore.getState().createDebtRecord({
      personName: 'Rahul',
      direction: 'borrowed',
      title: 'Trip split',
      principalAmount: 500,
      totalRepaidAmount: 0,
      remainingAmount: 500,
      startDate: '2026-12-01',
      repaymentSchedule: 'flexible',
      status: 'active',
      bucketType: 'everyday_split',
      color: '#f43f5e',
    });

    const tx = await useFinanceStore.getState().createTransaction({
      title: 'Paid Rahul dinner',
      amount: 500,
      type: 'expense',
      categoryId: cat.id,
      accountId: acc.id,
      date: '2026-12-23',
      linkedDebtId: debt.id,
    });

    expect(tx.linkedDebtInstallmentId).toBeTruthy();
    const updatedDebt = useFinanceStore.getState().debtRecords.find((d) => d.id === debt.id);
    expect(updatedDebt?.totalRepaidAmount).toBe(500);
    expect(updatedDebt?.remainingAmount).toBe(0);
    expect(updatedDebt?.status).toBe('settled');
    expect(useFinanceStore.getState().debtInstallments).toHaveLength(1);
    expect(useFinanceStore.getState().debtInstallments[0].paymentMethod).toBe('offset_expense');

    await useFinanceStore.getState().deleteTransaction(tx.id);
    const revertedDebt = useFinanceStore.getState().debtRecords.find((d) => d.id === debt.id);
    expect(revertedDebt?.totalRepaidAmount).toBe(0);
    expect(revertedDebt?.remainingAmount).toBe(500);
    expect(revertedDebt?.status).toBe('active');
    expect(useFinanceStore.getState().debtInstallments).toHaveLength(0);
  });

  it('restockSupplement increments servings and updates linked transaction metadata', async () => {
    const supp = await useFitnessStore.getState().addSupplement({
      name: 'Whey Isolate',
      category: 'protein',
      totalServings: 30,
      remainingServings: 4,
      costInr: 2200,
    });

    const updated = await useFitnessStore.getState().restockSupplement(supp.id, {
      servingsAdded: 30,
      costInr: 2499,
      linkedTransactionId: 'tx-whey-1',
      date: '2026-12-23',
    });

    expect(updated?.totalServings).toBe(60);
    expect(updated?.remainingServings).toBe(34);
    expect(updated?.costInr).toBe(2499);
    expect(updated?.linkedTransactionId).toBe('tx-whey-1');
    expect(updated?.lastRestockedAt).toBe('2026-12-23');
  });
});
