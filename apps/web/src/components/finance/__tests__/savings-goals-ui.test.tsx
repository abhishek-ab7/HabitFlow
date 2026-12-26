import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { db } from '@/lib/db';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import type { FinanceAccount, FinanceCategory, Goal } from '@/lib/types';
import { FinancePrivacyProvider } from '../shared/FinancePrivacyContext';
import { SavingsGoalsSection } from '../trackers/SavingsGoalsSection';
import { SavingsGoalModal } from '../trackers/SavingsGoalModal';
import { SavingsDepositModal } from '../trackers/SavingsDepositModal';
import { OverviewSavingsGoalsCard } from '../overview/OverviewSavingsGoalsCard';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/hooks/use-feedback', () => ({
  useFeedback: () => ({
    tap: vi.fn(),
    coin: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  }),
}));

const NOW = '2026-12-20T10:00:00.000Z';

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal_emergency',
    userId: 'u1',
    title: 'Emergency Fund',
    areaOfLife: 'finance',
    priority: 'high',
    status: 'in_progress',
    startDate: '2026-10-01',
    deadline: '2027-06-01',
    isFocus: false,
    createdAt: NOW,
    archived: false,
    financialLink: {
      type: 'savings_target',
      targetAmount: 100000,
      startingAmount: 20000,
    },
    ...overrides,
  };
}

const SAMPLE_ACCOUNT: FinanceAccount = {
  id: 'acc_hdfc',
  userId: 'u1',
  name: 'HDFC Bank',
  type: 'bank',
  balance: 80000,
  currency: 'INR',
  color: '#3b82f6',
  icon: 'Landmark',
  isDefault: true,
  archived: false,
  createdAt: NOW,
  updatedAt: NOW,
};

const SAMPLE_CATEGORY: FinanceCategory = {
  id: 'cat_inv',
  userId: 'u1',
  name: 'Savings & Income',
  slug: 'investments-savings',
  type: 'both',
  icon: 'TrendingUp',
  color: '#14b8a6',
  monthlyBudgetLimit: 0,
  subcategories: [],
  order: 0,
  isSystem: true,
  archived: false,
  createdAt: NOW,
  updatedAt: NOW,
};

describe('Finance Savings Goals UI', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    window.localStorage.removeItem('habitflow:finance-private-mode');
    await Promise.all([
      db.financeAccounts.clear(),
      db.financeCategories.clear(),
      db.financeTransactions.clear(),
      db.financeSipPlans.clear(),
      db.goals.clear(),
    ]);

    await db.financeAccounts.put(SAMPLE_ACCOUNT);
    await db.financeCategories.put(SAMPLE_CATEGORY);

    useFinanceStore.setState({
      currentUserId: 'u1',
      accounts: [SAMPLE_ACCOUNT],
      categories: [SAMPLE_CATEGORY],
      sipPlans: [],
      transactions: [
        {
          id: 'tx_dep_1',
          userId: 'u1',
          title: 'Savings Deposit: Emergency Fund',
          amount: 15000,
          type: 'investment',
          categoryId: 'cat_inv',
          accountId: 'acc_hdfc',
          date: '2026-12-10',
          monthKey: '2026-12',
          tags: ['savings-deposit'],
          isRecurring: false,
          linkedGoalId: 'goal_emergency',
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
      hasLoaded: true,
      isLoading: false,
    });

    useGoalStore.setState({
      goals: [
        makeGoal(),
        makeGoal({
          id: 'goal_debt_ignored',
          title: 'Car Debt Payoff',
          financialLink: { type: 'debt_payoff', targetAmount: 50000 },
        }),
        makeGoal({
          id: 'goal_career_ignored',
          title: 'Learn Rust',
          areaOfLife: 'career',
          financialLink: undefined,
        }),
        makeGoal({
          id: 'goal_archived_ignored',
          title: 'Archived Goa Trip',
          archived: true,
        }),
      ],
      hasLoadedGoals: true,
      isLoading: false,
    });
  });

  it('filters to active finance savings_target goals and displays computed progress', () => {
    render(
      <FinancePrivacyProvider>
        <SavingsGoalsSection />
      </FinancePrivacyProvider>
    );

    expect(screen.getByText('Emergency Fund')).toBeInTheDocument();
    expect(screen.queryByText('Car Debt Payoff')).not.toBeInTheDocument();
    expect(screen.queryByText('Learn Rust')).not.toBeInTheDocument();
    expect(screen.queryByText('Archived Goa Trip')).not.toBeInTheDocument();

    // 20,000 starting + 15,000 deposit = 35,000 / 1,00,000 (35%)
    expect(screen.getByText(/35% funded/i)).toBeInTheDocument();
    expect(screen.getAllByText(/₹35,000/).length).toBeGreaterThan(0);
  });

  it('logs deposits and withdrawals with linkedGoalId and proper tags via SavingsDepositModal', async () => {
    const addTxSpy = vi.fn().mockResolvedValue({ id: 'tx_new' });
    const editGoalSpy = vi.fn().mockResolvedValue(undefined);
    useFinanceStore.setState({ addTransaction: addTxSpy });
    useGoalStore.setState({ editGoal: editGoalSpy });

    const goal = makeGoal();
    const onOpenChange = vi.fn();

    const { rerender } = render(
      <FinancePrivacyProvider>
        <SavingsDepositModal open={true} onOpenChange={onOpenChange} goal={goal} initialMode="deposit" />
      </FinancePrivacyProvider>
    );

    fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '5000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log Deposit' }));

    await waitFor(() => expect(addTxSpy).toHaveBeenCalledTimes(1));
    expect(addTxSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 5000,
        type: 'investment',
        tags: ['savings-deposit'],
        linkedGoalId: 'goal_emergency',
      })
    );

    rerender(
      <FinancePrivacyProvider>
        <SavingsDepositModal open={true} onOpenChange={onOpenChange} goal={goal} initialMode="withdrawal" />
      </FinancePrivacyProvider>
    );

    fireEvent.change(screen.getByLabelText('Amount (₹)'), { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log Withdrawal' }));

    await waitFor(() => expect(addTxSpy).toHaveBeenCalledTimes(2));
    expect(addTxSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        amount: 2000,
        type: 'income',
        tags: ['savings-withdrawal'],
        linkedGoalId: 'goal_emergency',
      })
    );
  });

  it('creates a new finance savings_target goal via SavingsGoalModal', async () => {
    const addGoalSpy = vi.fn().mockResolvedValue(makeGoal({ id: 'g_new', title: 'Japan Trip' }));
    useGoalStore.setState({ addGoal: addGoalSpy });
    const onOpenChange = vi.fn();

    render(
      <FinancePrivacyProvider>
        <SavingsGoalModal open={true} onOpenChange={onOpenChange} />
      </FinancePrivacyProvider>
    );

    fireEvent.change(screen.getByLabelText('Goal Name'), { target: { value: 'Japan Trip' } });
    fireEvent.change(screen.getByLabelText('Target Amount (₹)'), { target: { value: '250000' } });
    fireEvent.change(screen.getByLabelText('Starting Saved (₹)'), { target: { value: '25000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Savings Goal' }));

    await waitFor(() => expect(addGoalSpy).toHaveBeenCalledTimes(1));
    expect(addGoalSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Japan Trip',
        areaOfLife: 'finance',
        financialLink: expect.objectContaining({
          type: 'savings_target',
          targetAmount: 250000,
          startingAmount: 25000,
        }),
      })
    );
  });

  it('masks OverviewSavingsGoalsCard amounts when Privacy Mode is enabled', () => {
    window.localStorage.setItem('habitflow:finance-private-mode', '1');
    const onOpenSavingsTab = vi.fn();

    render(
      <FinancePrivacyProvider>
        <OverviewSavingsGoalsCard onOpenSavingsTab={onOpenSavingsTab} />
      </FinancePrivacyProvider>
    );

    expect(screen.getByText('Emergency Fund')).toBeInTheDocument();
    expect(screen.getAllByText('₹••••').length).toBeGreaterThan(0);
    expect(screen.queryByText(/₹35,000/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View all/i }));
    expect(onOpenSavingsTab).toHaveBeenCalledTimes(1);
  });

  it('preserves user inputs in SavingsDepositModal when accounts refresh in the background', () => {
    const goal = makeGoal();

    render(
      <FinancePrivacyProvider>
        <SavingsDepositModal open={true} onOpenChange={vi.fn()} goal={goal} initialMode="deposit" />
      </FinancePrivacyProvider>
    );

    const amountInput = screen.getByLabelText('Amount (₹)') as HTMLInputElement;
    const notesInput = screen.getByLabelText('Note (optional)') as HTMLInputElement;
    fireEvent.change(amountInput, { target: { value: '7500' } });
    fireEvent.change(notesInput, { target: { value: 'Bonus transfer' } });

    // Background accounts refresh while modal is open
    act(() => {
      useFinanceStore.setState({
        accounts: [
          { ...SAMPLE_ACCOUNT, balance: 82500 },
        ],
      });
    });

    expect(amountInput.value).toBe('7500');
    expect(notesInput.value).toBe('Bonus transfer');
  });
});
