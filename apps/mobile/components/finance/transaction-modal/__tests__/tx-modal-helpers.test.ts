import { describe, expect, it } from 'vitest';
import type { FinanceCategory, FinanceTransaction } from '@habitflow/core';
import {
  computeHalfSplitRows,
  computeSuggestedTags,
  resolveAutoTitle,
  shiftIsoDate,
} from '../tx-modal-helpers';

describe('tx-modal-helpers', () => {
  it('resolveAutoTitle falls back appropriately by transaction type and category', () => {
    expect(resolveAutoTitle('  Swiggy  ', 'expense', 'Food & Dining')).toBe('Swiggy');
    expect(resolveAutoTitle('', 'expense', 'Food & Dining')).toBe('Food & Dining');
    expect(resolveAutoTitle('', 'expense')).toBe('Expense');
    expect(resolveAutoTitle('', 'transfer', 'Other')).toBe('Account Transfer');
    expect(resolveAutoTitle('', 'income', 'Salary')).toBe('Income');
    expect(resolveAutoTitle('', 'investment', 'Mutual Funds')).toBe('Investment / SIP');
  });

  it('computeSuggestedTags ranks history tags, skips system tags, and includes defaults', () => {
    const txs = [
      { id: '1', deletedAt: null, tags: ['office', 'ref:123', 'sms-import'] },
      { id: '2', deletedAt: null, tags: ['office', 'lunch'] },
      { id: '3', deletedAt: '2026-12-01T00:00:00.000Z', tags: ['deleted-tag'] },
    ] as unknown as FinanceTransaction[];

    const result = computeSuggestedTags(txs);
    expect(result[0]).toBe('office');
    expect(result).toContain('lunch');
    expect(result).toContain('work');
    expect(result).not.toContain('ref:123');
    expect(result).not.toContain('sms-import');
    expect(result).not.toContain('deleted-tag');
    expect(result.length).toBeLessThanOrEqual(8);
  });

  it('computeHalfSplitRows creates two distinct category rows summing to the total', () => {
    const categories = [
      { id: 'cat-1', name: 'Food' },
      { id: 'cat-2', name: 'Groceries' },
    ] as FinanceCategory[];

    const rows = computeHalfSplitRows({
      catId: 'cat-1',
      activeCategories: categories,
      numericAmount: 101.01,
    });

    expect(rows).toHaveLength(2);
    expect(rows[0].categoryId).toBe('cat-1');
    expect(rows[1].categoryId).toBe('cat-2');
    expect(rows[0].id).not.toBe(rows[1].id);
    const total = Number(rows[0].amountStr) + Number(rows[1].amountStr);
    expect(Math.round(total * 100) / 100).toBe(101.01);
  });

  it('shiftIsoDate shifts dates across month and year boundaries without timezone drift', () => {
    expect(shiftIsoDate('2026-12-23', -1)).toBe('2026-12-22');
    expect(shiftIsoDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(shiftIsoDate('2026-12-31', 1)).toBe('2027-01-01');
  });
});
