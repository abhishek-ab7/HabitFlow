import { describe, expect, it } from 'vitest';
import type { FinanceTransaction } from '../../types';
import {
  isCountedInPersonalIncome,
  isCountedInPersonalSpend,
  isFriendPassThroughTransaction,
  isReconciliationAdjustmentTransaction,
} from '../transaction-classification';

function makeTx(overrides: Partial<FinanceTransaction>): FinanceTransaction {
  return {
    id: 'tx-1',
    userId: 'user-1',
    title: 'Coffee',
    amount: 200,
    type: 'expense',
    categoryId: 'cat-1',
    accountId: 'acc-1',
    date: '2026-12-16',
    monthKey: '2026-12',
    tags: [],
    isRecurring: false,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
    ...overrides,
  };
}

describe('transaction classification for Safe-to-Spend and Pace', () => {
  it('excludes friend split shares and friend lending from personal spend', () => {
    const splitShare = makeTx({
      title: "aadi's Share: mela",
      subcategory: 'Friend Split',
      tags: ['split', 'aadi', 'friend-share'],
    });
    const friendLoan = makeTx({
      title: 'Lent to Ritik ghosal (Rent)',
      tags: ['friend-lending'],
    });

    expect(isFriendPassThroughTransaction(splitShare)).toBe(true);
    expect(isCountedInPersonalSpend(splitShare)).toBe(false);
    expect(isFriendPassThroughTransaction(friendLoan)).toBe(true);
    expect(isCountedInPersonalSpend(friendLoan)).toBe(false);
  });

  it('excludes friend debt repayments and tab settlements from personal income', () => {
    const debtRepayment = makeTx({
      type: 'income',
      title: "Debt Repayment Received from Brother's Friend",
      subcategory: 'Friend Debt Repayment',
      tags: ['debt-installment'],
      linkedDebtId: 'debt-1',
    });
    const salary = makeTx({
      type: 'income',
      title: 'Income',
      amount: 19000,
    });

    expect(isCountedInPersonalIncome(debtRepayment)).toBe(false);
    expect(isCountedInPersonalIncome(salary)).toBe(true);
  });

  it('excludes credit-card unbilled and balance reconciliation adjustments from personal spend', () => {
    const unbilledAdj = makeTx({
      title: 'Unbilled Spend Adjustment - Flex',
      amount: 2612,
    });
    const taggedAdj = makeTx({
      title: 'Manual card sync',
      tags: ['balance-adjustment'],
    });
    const normalExpense = makeTx({
      title: 'Swiggy',
      amount: 190,
    });

    expect(isReconciliationAdjustmentTransaction(unbilledAdj)).toBe(true);
    expect(isCountedInPersonalSpend(unbilledAdj)).toBe(false);
    expect(isReconciliationAdjustmentTransaction(taggedAdj)).toBe(true);
    expect(isCountedInPersonalSpend(taggedAdj)).toBe(false);
    expect(isCountedInPersonalSpend(normalExpense)).toBe(true);
  });
});
