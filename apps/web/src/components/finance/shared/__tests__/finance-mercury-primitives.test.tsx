import React from 'react';
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { FinanceAccount, FinanceTransaction } from '@/lib/types';
import { buildDailyLiquidBalanceSeries } from '../balance-sparkline';
import {
  FinanceAmount,
  FinancePrivacyProvider,
  useFinancePrivacy,
} from '../FinancePrivacyContext';

function makeAccount(id: string, type: FinanceAccount['type'], balance: number): FinanceAccount {
  return {
    id,
    userId: 'u1',
    name: `${type}-${id}`,
    type,
    balance,
    currency: 'INR',
    color: '#10b981',
    icon: 'wallet',
    isDefault: id === 'bank-1',
    archived: false,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  };
}

function makeTx(params: {
  id: string;
  type: FinanceTransaction['type'];
  amount: number;
  date: string;
  accountId: string;
  toAccountId?: string;
}): FinanceTransaction {
  return {
    id: params.id,
    userId: 'u1',
    title: params.id,
    amount: params.amount,
    type: params.type,
    categoryId: 'c1',
    accountId: params.accountId,
    toAccountId: params.toAccountId,
    date: params.date,
    monthKey: params.date.slice(0, 7),
    isRecurring: false,
    tags: [],
    needsReview: false,
    createdAt: `${params.date}T10:00:00.000Z`,
    updatedAt: `${params.date}T10:00:00.000Z`,
  };
}

describe('buildDailyLiquidBalanceSeries', () => {
  it('reconstructs daily liquid balances backwards while keeping liquid-to-liquid transfers neutral', () => {
    const accounts: FinanceAccount[] = [
      makeAccount('bank-1', 'bank', 10000),
      makeAccount('upi-1', 'upi', 2000),
      makeAccount('cc-1', 'credit_card', -1500),
      makeAccount('inv-1', 'investment', 50000),
    ];

    const transactions: FinanceTransaction[] = [
      makeTx({ id: 't-income', type: 'income', amount: 5000, date: '2026-12-15', accountId: 'bank-1' }),
      makeTx({ id: 't-expense', type: 'expense', amount: 1000, date: '2026-12-16', accountId: 'upi-1' }),
      makeTx({ id: 't-cc-exp', type: 'expense', amount: 800, date: '2026-12-16', accountId: 'cc-1' }),
      makeTx({
        id: 't-liq-xfer',
        type: 'transfer',
        amount: 500,
        date: '2026-12-14',
        accountId: 'bank-1',
        toAccountId: 'upi-1',
      }),
      makeTx({
        id: 't-cc-pay',
        type: 'transfer',
        amount: 1500,
        date: '2026-12-16',
        accountId: 'bank-1',
        toAccountId: 'cc-1',
      }),
    ];

    // Current liquid balance = 12,000 on 2026-12-16
    const series = buildDailyLiquidBalanceSeries(12000, transactions, accounts, 5, '2026-12-16');

    expect(series).toHaveLength(5);
    expect(series.map((p) => p.date)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ]);
    // 2026-12-16 closing = 12,000; delta on Dec 16 = -1000 (upi) - 1500 (cc pay) = -2500 -> Dec 15 closing = 14,500
    expect(series[4].balance).toBe(12000);
    expect(series[3].balance).toBe(14500);
    // Dec 15 delta = +5000 -> Dec 14 closing = 9,500
    expect(series[2].balance).toBe(9500);
    // Dec 14 liquid-to-liquid transfer delta = 0 -> Dec 13 closing = 9,500
    expect(series[1].balance).toBe(9500);
  });

  it('returns flat baseline when there are no transactions', () => {
    const series = buildDailyLiquidBalanceSeries(0, [], [], 7, '2026-12-16');
    expect(series).toHaveLength(7);
    expect(series.every((p) => p.balance === 0)).toBe(true);
  });
});

function PrivacyTestHarness() {
  const { isPrivate, togglePrivate } = useFinancePrivacy();
  return (
    <div>
      <span data-testid="state">{isPrivate ? 'private' : 'visible'}</span>
      <FinanceAmount value={12500} prefix="+" />
      <button type="button" onClick={togglePrivate}>
        Toggle
      </button>
    </div>
  );
}

describe('FinancePrivacyContext and FinanceAmount', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders formatted INR outside a provider safely', () => {
    render(<FinanceAmount value={4200} prefix="-" />);
    expect(screen.getByText('-₹4,200')).toBeInTheDocument();
  });

  it('toggles private masking and persists to localStorage', () => {
    render(
      <FinancePrivacyProvider>
        <PrivacyTestHarness />
      </FinancePrivacyProvider>
    );

    expect(screen.getByTestId('state')).toHaveTextContent('visible');
    expect(screen.getByText('+₹12,500')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));

    expect(screen.getByTestId('state')).toHaveTextContent('private');
    expect(screen.getByText('₹••••')).toBeInTheDocument();
    expect(window.localStorage.getItem('habitflow:finance-private-mode')).toBe('1');
  });
});
