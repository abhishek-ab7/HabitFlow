import { describe, expect, it } from 'vitest';
import {
  analyzeFriendSplitRows,
  distributeEqualFriendShares,
  getUniqueFriendNames,
  normalizeFriendSplitEntries,
  planFriendSplit,
  type DebtRecord,
} from '../index';

describe('friend-split-helpers', () => {
  it('offsets outstanding borrowed debts in date order before increasing a lent balance', () => {
    const debt: DebtRecord = {
      id: 'older', userId: 'me', personName: 'Jane', direction: 'borrowed', title: 'Dinner',
      principalAmount: 20, totalRepaidAmount: 0, remainingAmount: 20, startDate: '2026-12-01',
      repaymentSchedule: 'flexible', status: 'active', bucketType: 'everyday_split',
      color: '#fff', createdAt: '', updatedAt: '',
    };
    let nextId = 0;
    const result = planFriendSplit({
      txData: { title: 'Lunch', amount: 100, type: 'expense', accountId: 'bank', categoryId: 'food', date: '2026-12-10' },
      friendName: 'Jane', friendShareAmount: 60,
    }, {
      userId: 'me', now: '2026-12-10', newId: () => String(nextId++), categories: [],
      debtRecords: [
        { ...debt, id: 'lent', direction: 'lent' },
        { ...debt, id: 'newer', startDate: '2026-12-03' }, debt,
      ],
    });
    expect(result.installments.map(i => i.debtId)).toEqual(['older', 'newer']);
    expect(result.debt).toMatchObject({ id: 'lent', remainingAmount: 40 });
    expect(result.transactions.map(t => t.amount)).toEqual([40, 20, 20, 20]);
  });

  it('distributes equal shares in whole rupees and absorbs remainder cleanly', () => {
    expect(distributeEqualFriendShares(100, 2, true)).toEqual([33, 33]);
    expect(distributeEqualFriendShares(100, 2, false)).toEqual([50, 50]);
    expect(distributeEqualFriendShares(100, 3, false)).toEqual([34, 33, 33]);
    expect(distributeEqualFriendShares(0, 2, true)).toEqual([0, 0]);
  });

  it('deduplicates friend names case-insensitively and prefers everyday_split entries first', () => {
    const names = getUniqueFriendNames([
      { personName: 'Rahul', bucketType: 'long_term_loan' },
      { personName: 'aadi', bucketType: 'everyday_split' },
      { personName: 'Aadi', bucketType: 'long_term_loan' },
      { personName: '  rahul  ', bucketType: 'everyday_split' },
    ]);
    expect(names).toEqual(['aadi', 'rahul']);
  });

  it('validates multi-friend rows, detects duplicates/overallocation, and allows ₹0 personal share', () => {
    const okZeroSelf = analyzeFriendSplitRows(
      [
        { id: '1', friendName: 'Aadi', amountStr: '120' },
        { id: '2', friendName: 'Rahul', amountStr: '80' },
      ],
      200
    );
    expect(okZeroSelf.isValidToSubmit).toBe(true);
    expect(okZeroSelf.myShare).toBe(0);
    expect(okZeroSelf.totalFriendsShare).toBe(200);

    const over = analyzeFriendSplitRows(
      [
        { id: '1', friendName: 'Aadi', amountStr: '80' },
        { id: '2', friendName: 'Rahul', amountStr: '60' },
      ],
      100
    );
    expect(over.isValidToSubmit).toBe(false);
    expect(over.isOverAllocated).toBe(true);
    expect(over.overBy).toBe(40);

    const dup = analyzeFriendSplitRows(
      [
        { id: '1', friendName: 'Aadi', amountStr: '40' },
        { id: '2', friendName: 'aadi', amountStr: '40' },
      ],
      100
    );
    expect(dup.isValidToSubmit).toBe(false);
    expect(dup.duplicateNamesLower.has('aadi')).toBe(true);
  });

  it('normalizes multi-friend entries and rejects duplicate names or overallocation', () => {
    expect(() =>
      normalizeFriendSplitEntries({
        rawEntries: [
          { friendName: 'Aadi', friendShareAmount: 60 },
          { friendName: 'Rahul', friendShareAmount: 50 },
        ],
        isMulti: true,
        totalOutflow: 100,
        debtRecords: [],
      })
    ).toThrow(/exceed total amount/i);
  });
});
