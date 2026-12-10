import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { db } from '@/lib/db';
import { AddTransactionModal } from '../AddTransactionModal';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';

vi.mock('@/providers/auth-provider', () => ({
  useAuth: () => ({
    user: { id: 'test-user', email: 'split@example.com' },
    isLoading: false,
    isAuthenticated: true,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

async function seedSplitModalFixtures(userId: string) {
  const now = '2026-12-10T10:00:00.000Z';
  await db.financeAccounts.put({
    id: 'acc_card',
    userId,
    name: 'Flex Card',
    type: 'credit_card',
    balance: 0,
    creditLimit: 50000,
    billingDay: 15,
    dueDay: 2,
    currency: 'INR',
    color: '#0ea5e9',
    icon: 'CreditCard',
    isDefault: true,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });

  await db.financeCategories.bulkPut([
    {
      id: 'cat_food',
      userId,
      name: 'Food & Dining',
      slug: 'food-dining',
      type: 'expense',
      icon: 'Utensils',
      color: '#f97316',
      monthlyBudgetLimit: 5000,
      subcategories: [],
      order: 0,
      isSystem: true,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'cat_debt',
      userId,
      name: 'EMIs & Debt Repayment',
      slug: 'emis-debt-repayment',
      type: 'expense',
      icon: 'Repeat',
      color: '#10b981',
      monthlyBudgetLimit: 0,
      subcategories: [],
      order: 1,
      isSystem: true,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // Seed duplicate personName records to confirm quick chips deduplicate cleanly
  await db.debtRecords.bulkPut([
    {
      id: 'debt_aadi_1',
      userId,
      personName: 'aadi',
      direction: 'lent',
      title: 'Everyday Split: Chai',
      principalAmount: 60,
      totalRepaidAmount: 0,
      remainingAmount: 60,
      startDate: '2026-12-09',
      repaymentSchedule: 'flexible',
      status: 'active',
      bucketType: 'everyday_split',
      color: '#10b981',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'debt_aadi_2',
      userId,
      personName: 'Aadi',
      direction: 'lent',
      title: 'Long-term loan',
      principalAmount: 500,
      totalRepaidAmount: 0,
      remainingAmount: 500,
      startDate: '2026-12-01',
      repaymentSchedule: 'flexible',
      status: 'active',
      bucketType: 'long_term_loan',
      color: '#10b981',
      createdAt: now,
      updatedAt: now,
    },
  ]);
}

describe('AddTransactionModal Multi-Friend Split', () => {
  const userId = 'test-user';

  beforeEach(async () => {
    vi.clearAllMocks();
    await Promise.all([
      db.financeTransactions.clear(),
      db.financeAccounts.clear(),
      db.financeCategories.clear(),
      db.financeBudgets.clear(),
      db.monthlyCommitments.clear(),
      db.debtRecords.clear(),
      db.debtInstallments.clear(),
      db.emiTrackers.clear(),
      db.creditCardStatements.clear(),
    ]);

    await seedSplitModalFixtures(userId);
    await useFinanceStore.getState().loadFinanceData(userId);
    await useFitnessStore.getState().loadFitnessData(userId);
  });

  it('adds multiple friends via quick chip & Add friend, auto-distributes equally, supports Exclude me, and persists all split legs', async () => {
    const onOpenChange = vi.fn();
    render(<AddTransactionModal open={true} onOpenChange={onOpenChange} />);

    fireEvent.change(screen.getByLabelText('Transaction Amount in Rupees'), {
      target: { value: '300' },
    });
    fireEvent.change(screen.getByLabelText('Merchant or Description'), {
      target: { value: 'Pizza Party' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Friend Split/i }));

    // Deduplicated quick chip for aadi appears once
    const aadiChips = screen.getAllByRole('button', { name: '+ aadi' });
    expect(aadiChips).toHaveLength(1);
    fireEvent.click(aadiChips[0]);

    expect((screen.getByLabelText('Friend name 1') as HTMLInputElement).value).toBe('aadi');
    expect((screen.getByLabelText('Friend share 1') as HTMLInputElement).value).toBe('150');

    // Add second friend -> equal split across 3 (You + aadi + Rahul) = 100 each
    fireEvent.click(screen.getByRole('button', { name: /Add friend/i }));
    fireEvent.change(screen.getByLabelText('Friend name 2'), {
      target: { value: 'Rahul' },
    });

    expect((screen.getByLabelText('Friend share 1') as HTMLInputElement).value).toBe('100');
    expect((screen.getByLabelText('Friend share 2') as HTMLInputElement).value).toBe('100');
    expect(screen.getByRole('button', { name: 'Save & Split (2 Friends)' })).toBeInTheDocument();

    // Exclude me redistributes 300 across 2 friends (150 each, You pay ₹0)
    fireEvent.click(screen.getByRole('button', { name: /Include me/i }));
    expect((screen.getByLabelText('Friend share 1') as HTMLInputElement).value).toBe('150');
    expect((screen.getByLabelText('Friend share 2') as HTMLInputElement).value).toBe('150');

    // Switch back to Include me (100 each), then customize shares: 120 + 80 (Your share = 100)
    fireEvent.click(screen.getByRole('button', { name: /Exclude me/i }));
    fireEvent.change(screen.getByLabelText('Friend share 1'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Friend share 2'), { target: { value: '80' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save & Split (2 Friends)' }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    const txs = await db.financeTransactions.filter((t) => !t.deletedAt).toArray();
    expect(txs).toHaveLength(3);
    const groupId = txs[0].splitGroupId;
    expect(groupId).toBeTruthy();
    expect(txs.every((t) => t.splitGroupId === groupId)).toBe(true);

    const foodLeg = txs.find((t) => t.categoryId === 'cat_food');
    const aadiLeg = txs.find((t) => t.tags?.includes('aadi') && t.subcategory === 'Friend Split');
    const rahulLeg = txs.find((t) => t.tags?.includes('rahul') && t.subcategory === 'Friend Split');
    expect(foodLeg?.amount).toBe(100);
    expect(aadiLeg?.amount).toBe(120);
    expect(rahulLeg?.amount).toBe(80);

    const debts = await db.debtRecords.filter((d) => !d.deletedAt && d.bucketType === 'everyday_split').toArray();
    const aadiDebt = debts.find((d) => d.personName.toLowerCase() === 'aadi');
    const rahulDebt = debts.find((d) => d.personName.toLowerCase() === 'rahul');
    expect(aadiDebt?.remainingAmount).toBe(180); // 60 initial + 120
    expect(rahulDebt?.remainingAmount).toBe(80);
  }, 15000);

  it('blocks saving and shows inline errors on overallocation and duplicate friend names', async () => {
    const onOpenChange = vi.fn();
    render(<AddTransactionModal open={true} onOpenChange={onOpenChange} />);

    fireEvent.change(screen.getByLabelText('Transaction Amount in Rupees'), {
      target: { value: '100' },
    });
    fireEvent.change(screen.getByLabelText('Merchant or Description'), {
      target: { value: 'Snacks' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Friend Split/i }));
    fireEvent.change(screen.getByLabelText('Friend name 1'), { target: { value: 'Aadi' } });
    fireEvent.change(screen.getByLabelText('Friend share 1'), { target: { value: '80' } });

    fireEvent.click(screen.getByRole('button', { name: /Add friend/i }));
    fireEvent.change(screen.getByLabelText('Friend name 2'), { target: { value: 'Rahul' } });
    fireEvent.change(screen.getByLabelText('Friend share 2'), { target: { value: '60' } });

    expect(screen.getByText('Over by ₹40')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/exceed ₹100/i);

    fireEvent.click(screen.getByRole('button', { name: 'Save & Split (2 Friends)' }));
    expect(toast.error).toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(await db.financeTransactions.filter((t) => !t.deletedAt).toArray()).toHaveLength(0);

    // Duplicate friend name check
    fireEvent.change(screen.getByLabelText('Friend share 1'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Friend share 2'), { target: { value: '40' } });
    fireEvent.change(screen.getByLabelText('Friend name 2'), { target: { value: 'aadi' } });

    expect(screen.getByRole('alert')).toHaveTextContent(/Duplicate friend/i);
    fireEvent.click(screen.getByRole('button', { name: 'Save & Split (2 Friends)' }));
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
