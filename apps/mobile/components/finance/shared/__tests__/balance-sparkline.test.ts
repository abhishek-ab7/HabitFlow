import { describe, expect, it } from 'vitest';
import type { FinanceAccount, FinanceTransaction } from '@habitflow/core';
import {
  buildMobileLiquidBalanceSeries,
  buildSparklineSvgPaths,
} from '../balance-sparkline';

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

describe('buildMobileLiquidBalanceSeries', () => {
  it('reconstructs daily liquid balances backwards while keeping liquid-to-liquid transfers neutral', () => {
    const accounts: FinanceAccount[] = [
      makeAccount('bank-1', 'bank', 10000),
      makeAccount('upi-1', 'upi', 2000),
      makeAccount('cc-1', 'credit_card', -1500),
      makeAccount('inv-1', 'investment', 50000),
    ];

    const transactions: FinanceTransaction[] = [
      makeTx({ id: 't-inc', type: 'income', amount: 5000, date: '2026-12-15', accountId: 'bank-1' }),
      makeTx({ id: 't-exp', type: 'expense', amount: 1000, date: '2026-12-16', accountId: 'upi-1' }),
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

    const series = buildMobileLiquidBalanceSeries(12000, transactions, accounts, 5, '2026-12-16');

    expect(series).toHaveLength(5);
    expect(series.map((p) => p.date)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
    ]);
    expect(series[4].balance).toBe(12000);
    expect(series[3].balance).toBe(14500);
    expect(series[2].balance).toBe(9500);
    expect(series[1].balance).toBe(9500);
  });

  it('returns flat baseline when there are no transactions', () => {
    const series = buildMobileLiquidBalanceSeries(0, [], [], 7, '2026-12-16');
    expect(series).toHaveLength(7);
    expect(series.every((p) => p.balance === 0)).toBe(true);
  });
});

describe('buildSparklineSvgPaths', () => {
  it('generates valid SVG line and closed area paths for varying balances', () => {
    const points = [
      { date: '2026-12-14', label: '14 Dec', balance: 5000 },
      { date: '2026-12-15', label: '15 Dec', balance: 9500 },
      { date: '2026-12-16', label: '16 Dec', balance: 12000 },
    ];
    const result = buildSparklineSvgPaths(points, 300, 84, 8);

    expect(result.linePath.startsWith('M 0 ')).toBe(true);
    expect(result.linePath).toContain('L 150 ');
    expect(result.linePath).toContain('L 300 ');
    expect(result.areaPath.endsWith('L 0 84.0 Z')).toBe(true);
    expect(result.startLabel).toBe('14 Dec');
    expect(result.endLabel).toBe('16 Dec');
  });

  it('centers flat balances without NaN coordinates', () => {
    const points = [
      { date: '2026-12-15', label: '15 Dec', balance: 1000 },
      { date: '2026-12-16', label: '16 Dec', balance: 1000 },
    ];
    const result = buildSparklineSvgPaths(points, 200, 80);

    expect(result.linePath).toBe('M 0 44 L 200 44');
    expect(result.linePath).not.toContain('NaN');
    expect(result.areaPath).not.toContain('NaN');
  });
});
