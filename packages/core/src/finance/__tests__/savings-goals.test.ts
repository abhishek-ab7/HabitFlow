import { describe, expect, it } from 'vitest';
import type {
  FinanceAccount,
  FinanceSipPlan,
  FinanceTransaction,
  Goal,
} from '../../types';
import { computeSavingsGoalProgress } from '../savings-goals';

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    userId: 'u1',
    title: 'Emergency Fund',
    areaOfLife: 'finance',
    priority: 'high',
    status: 'in_progress',
    startDate: '2026-01-01',
    deadline: '2026-12-31',
    isFocus: true,
    createdAt: '2026-01-01T00:00:00Z',
    archived: false,
    financialLink: {
      type: 'savings_target',
      targetAmount: 100000,
      startingAmount: 10000,
      linkedAccountIds: ['acc-save'],
      linkedSipIds: ['sip-liquid'],
    },
    ...overrides,
  };
}

const ACCOUNTS: FinanceAccount[] = [
  {
    id: 'acc-save',
    userId: 'u1',
    name: 'IDFC Savings',
    type: 'bank',
    balance: 25000,
    currency: 'INR',
    color: '#22c55e',
    icon: 'landmark',
    isDefault: false,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-main',
    userId: 'u1',
    name: 'HDFC Main',
    type: 'bank',
    balance: 50000,
    currency: 'INR',
    color: '#3b82f6',
    icon: 'landmark',
    isDefault: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const SIPS: FinanceSipPlan[] = [
  {
    id: 'sip-liquid',
    userId: 'u1',
    name: 'Liquid Fund',
    assetClass: 'debt_mf',
    monthlyAmount: 5000,
    sipDayOfMonth: 5,
    startDate: '2026-01-05',
    totalInvested: 14000,
    currentValue: 15000,
    isActive: true,
    color: '#8b5cf6',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('savings-goals', () => {
  it('computes combined startingAmount, linked accounts, linked SIPs, and net deposits without double-counting linked transfers', () => {
    const transactions: FinanceTransaction[] = [
      {
        id: 'tx-dep',
        userId: 'u1',
        title: 'Goal Deposit',
        amount: 20000,
        type: 'investment',
        categoryId: 'cat-inv',
        accountId: 'acc-main',
        date: '2026-06-15',
        monthKey: '2026-06',
        tags: ['savings-deposit'],
        isRecurring: false,
        linkedGoalId: 'goal-1',
        createdAt: '2026-06-15T10:00:00Z',
        updatedAt: '2026-06-15T10:00:00Z',
      },
      {
        id: 'tx-withdraw',
        userId: 'u1',
        title: 'Emergency Withdrawal',
        amount: 5000,
        type: 'income',
        categoryId: 'cat-inv',
        accountId: 'acc-main',
        date: '2026-07-01',
        monthKey: '2026-07',
        tags: ['savings-withdrawal'],
        isRecurring: false,
        linkedGoalId: 'goal-1',
        createdAt: '2026-07-01T10:00:00Z',
        updatedAt: '2026-07-01T10:00:00Z',
      },
      {
        // Transfer into linked account 'acc-save' -> must NOT double count in netDepositContributions
        id: 'tx-transfer-linked',
        userId: 'u1',
        title: 'Transfer to IDFC Savings',
        amount: 10000,
        type: 'transfer',
        categoryId: 'cat-inv',
        accountId: 'acc-main',
        toAccountId: 'acc-save',
        date: '2026-07-05',
        monthKey: '2026-07',
        tags: [],
        isRecurring: false,
        linkedGoalId: 'goal-1',
        createdAt: '2026-07-05T10:00:00Z',
        updatedAt: '2026-07-05T10:00:00Z',
      },
      {
        // Soft-deleted deposit must be ignored
        id: 'tx-deleted',
        userId: 'u1',
        title: 'Deleted Deposit',
        amount: 99999,
        type: 'investment',
        categoryId: 'cat-inv',
        accountId: 'acc-main',
        date: '2026-07-10',
        monthKey: '2026-07',
        tags: [],
        isRecurring: false,
        linkedGoalId: 'goal-1',
        deletedAt: '2026-07-11T00:00:00Z',
        createdAt: '2026-07-10T10:00:00Z',
        updatedAt: '2026-07-11T00:00:00Z',
      },
    ];

    const progress = computeSavingsGoalProgress(makeGoal(), {
      accounts: ACCOUNTS,
      sipPlans: SIPS,
      transactions,
      todayIso: '2026-07-15',
    });

    // 10,000 (start) + 25,000 (acc-save) + 15,000 (sip) + (20,000 - 5,000) = 65,000
    expect(progress.startingAmount).toBe(10000);
    expect(progress.linkedAccountsTotal).toBe(25000);
    expect(progress.linkedSipsTotal).toBe(15000);
    expect(progress.netDepositContributions).toBe(15000);
    expect(progress.currentAmount).toBe(65000);
    expect(progress.remainingAmount).toBe(35000);
    expect(progress.progressPct).toBe(65);
    expect(progress.isCompleted).toBe(false);
    expect(progress.isOverdue).toBe(false);
    expect(progress.isOnTrack).toBe(true);
    expect(progress.requiredMonthlyPace).toBeGreaterThan(0);

    // Deposits sorted newest-first
    expect(progress.deposits.map((d) => d.transaction.id)).toEqual([
      'tx-transfer-linked',
      'tx-withdraw',
      'tx-dep',
    ]);
    expect(progress.deposits[0].countsInNetContributions).toBe(false);
    expect(progress.deposits[1].direction).toBe('withdrawal');
    expect(progress.deposits[1].signedAmount).toBe(-5000);
  });

  it('handles completed goals and overdue incomplete goals cleanly', () => {
    const completed = computeSavingsGoalProgress(
      makeGoal({
        financialLink: { type: 'savings_target', targetAmount: 50000, startingAmount: 55000 },
      }),
      {
        accounts: [],
        sipPlans: [],
        transactions: [],
        todayIso: '2026-12-26',
      }
    );
    expect(completed.isCompleted).toBe(true);
    expect(completed.progressPct).toBe(100);
    expect(completed.remainingAmount).toBe(0);
    expect(completed.requiredMonthlyPace).toBe(0);
    expect(completed.isOverdue).toBe(false);
    expect(completed.isOnTrack).toBe(true);

    const overdue = computeSavingsGoalProgress(
      makeGoal({
        deadline: '2026-12-20',
        financialLink: { type: 'savings_target', targetAmount: 100000, startingAmount: 20000 },
      }),
      {
        accounts: [],
        sipPlans: [],
        transactions: [],
        todayIso: '2026-12-26',
      }
    );
    expect(overdue.isCompleted).toBe(false);
    expect(overdue.isOverdue).toBe(true);
    expect(overdue.daysRemaining).toBe(0);
    expect(overdue.requiredMonthlyPace).toBe(80000);
  });
});
