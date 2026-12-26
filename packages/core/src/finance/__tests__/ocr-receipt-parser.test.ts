import { describe, expect, it } from 'vitest';
import type { FinanceAccount, FinanceCategory, FinanceTransaction } from '../../types';
import { parseOcrTextToTransactions } from '../ocr-receipt-parser';

const CATEGORIES: FinanceCategory[] = [
  {
    id: 'cat-food',
    userId: 'u1',
    name: 'Food & Dining',
    slug: 'food-dining',
    type: 'expense',
    icon: 'utensils',
    color: '#f97316',
    monthlyBudgetLimit: 5000,
    subcategories: [],
    order: 1,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-transport',
    userId: 'u1',
    name: 'Transport & Fuel',
    slug: 'transport-fuel',
    type: 'expense',
    icon: 'car',
    color: '#3b82f6',
    monthlyBudgetLimit: 3000,
    subcategories: [],
    order: 2,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-grocery',
    userId: 'u1',
    name: 'Groceries',
    slug: 'groceries-household',
    type: 'expense',
    icon: 'shopping-basket',
    color: '#22c55e',
    monthlyBudgetLimit: 6000,
    subcategories: [],
    order: 3,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-inv',
    userId: 'u1',
    name: 'Income & Savings',
    slug: 'investments-savings',
    type: 'both',
    icon: 'trending-up',
    color: '#8b5cf6',
    monthlyBudgetLimit: 0,
    subcategories: [],
    order: 4,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const ACCOUNTS: FinanceAccount[] = [
  {
    id: 'acc-upi',
    userId: 'u1',
    name: 'GPay UPI',
    type: 'upi',
    balance: 20000,
    currency: 'INR',
    color: '#3b82f6',
    icon: 'smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('ocr-receipt-parser', () => {
  it('parses a single UPI confirmation screenshot and rejects failed/pending ones', () => {
    const valid = parseOcrTextToTransactions(
      {
        fullText: `Payment Successful
Paid to Zomato
₹450
24 Dec 2026
UPI Ref: 435612349876
Paid via HDFC UPI`,
        fileName: 'gpay.jpg',
        sourceImageIndex: 0,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(valid).toHaveLength(1);
    expect(valid[0].amount).toBe(450);
    expect(valid[0].date).toBe('2026-12-24');
    expect(valid[0].referenceId).toBe('435612349876');
    expect(valid[0].categorySlug).toBe('food-dining');
    expect(valid[0].extractionSource).toBe('offline_ocr');
    expect(valid[0].isMultiTransactionImage).toBe(false);
    expect(valid[0].confidence).toBeGreaterThan(0);
    expect(valid[0].confidence).toBeLessThanOrEqual(1);

    const failed = parseOcrTextToTransactions(
      {
        fullText: `Payment Failed
Paid to Zomato
₹450
24 Dec 2026`,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );
    expect(failed).toHaveLength(0);
  });

  it('extracts only Grand Total on itemized paper bills with GST/Subtotal', () => {
    const res = parseOcrTextToTransactions(
      {
        fullText: `Spice Kitchen Restaurant
18 Dec 2026
Paneer Tikka 320
Butter Naan 120
Subtotal 440
CGST 2.5% 11
SGST 2.5% 11
Grand Total ₹462
Thank you!`,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(res).toHaveLength(1);
    expect(res[0].amount).toBe(462);
    expect(res[0].date).toBe('2026-12-18');
    expect(res[0].merchantName).toContain('Spice Kitchen');
    expect(res[0].isMultiTransactionImage).toBe(false);
  });

  it('clusters multi-column OCR bounding boxes by Y-coordinate and propagates sticky date headers', () => {
    const res = parseOcrTextToTransactions(
      {
        fullText: '',
        lines: [
          { text: '25 Dec 2026', boundingBox: { left: 20, top: 40, width: 150, height: 22 } },
          // Row 1: left column merchant + right column amount at ~same Y
          { text: 'Zomato', boundingBox: { left: 20, top: 90, width: 120, height: 24 } },
          { text: '-₹340', boundingBox: { left: 420, top: 92, width: 90, height: 24 } },
          // Row 2: credit entry
          { text: 'Rahul Sharma', boundingBox: { left: 20, top: 145, width: 180, height: 24 } },
          { text: '+₹1,500', boundingBox: { left: 400, top: 146, width: 110, height: 24 } },
          // Failed row should be skipped
          { text: 'Uber India', boundingBox: { left: 20, top: 200, width: 140, height: 24 } },
          { text: '-₹210', boundingBox: { left: 420, top: 202, width: 90, height: 24 } },
          { text: 'Failed', boundingBox: { left: 430, top: 230, width: 70, height: 18 } },
          // Previous day header + row
          { text: '24 Dec 2026', boundingBox: { left: 20, top: 280, width: 150, height: 22 } },
          { text: 'Blinkit', boundingBox: { left: 20, top: 330, width: 120, height: 24 } },
          { text: '-₹620', boundingBox: { left: 420, top: 332, width: 90, height: 24 } },
          { text: 'Avl Bal ₹18,400', boundingBox: { left: 20, top: 390, width: 200, height: 20 } },
        ],
        sourceImageIndex: 1,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(res).toHaveLength(3);
    expect(res.every((r) => r.isMultiTransactionImage === true)).toBe(true);
    expect(res.every((r) => r.confidence > 0 && r.confidence <= 1)).toBe(true);
    expect(res.every((r) => r.sourceImageIndex === 1)).toBe(true);

    expect(res[0]).toMatchObject({
      amount: 340,
      type: 'expense',
      date: '2026-12-25',
      categorySlug: 'food-dining',
    });
    expect(res[1]).toMatchObject({
      amount: 1500,
      type: 'income',
      date: '2026-12-25',
    });
    expect(res[2]).toMatchObject({
      amount: 620,
      type: 'expense',
      date: '2026-12-24',
      categorySlug: 'groceries-household',
    });
  });

  it('attaches duplicate warnings against existing transactions', () => {
    const existing: FinanceTransaction[] = [
      {
        id: 'existing-1',
        userId: 'u1',
        title: 'Zomato',
        amount: 340,
        type: 'expense',
        categoryId: 'cat-food',
        accountId: 'acc-upi',
        date: '2026-12-25',
        monthKey: '2026-12',
        tags: [],
        isRecurring: false,
        createdAt: '2026-12-25T00:00:00Z',
        updatedAt: '2026-12-25T00:00:00Z',
      },
    ];

    const res = parseOcrTextToTransactions(
      {
        fullText: '25 Dec 2026\nZomato -₹340\nUber -₹180',
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
        existingTransactions: existing,
      }
    );

    expect(res).toHaveLength(2);
    expect(res[0].duplicateWarning).toBeDefined();
    expect(res[0].duplicateWarning!.existingTxId).toBe('existing-1');
    expect(res[1].duplicateWarning).toBeUndefined();
  });

  it('propagates Mon DD, YYYY sticky date headers without creating phantom year transactions', () => {
    const res = parseOcrTextToTransactions(
      {
        fullText: 'Dec 24, 2026\nZomato -₹340\nUber -₹120',
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(res).toHaveLength(2);
    expect(res[0]).toMatchObject({ amount: 340, date: '2026-12-24', categorySlug: 'food-dining' });
    expect(res[1]).toMatchObject({ amount: 120, date: '2026-12-24', categorySlug: 'transport-fuel' });
  });

  it('extracts split-line Grand Total on GST receipts instead of Subtotal', () => {
    const res = parseOcrTextToTransactions(
      {
        fullText: `Spice Kitchen
Subtotal ₹380
CGST ₹9.50
SGST ₹9.50
Grand Total
₹399`,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(res).toHaveLength(1);
    expect(res[0].amount).toBe(399);
  });

  it('skips multi-row failed entries even when separated from Failed status by a timestamp line', () => {
    const res = parseOcrTextToTransactions(
      {
        fullText: `25 Dec 2026
Zomato -₹340
2:30 PM
Failed
Swiggy -₹250`,
      },
      {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      }
    );

    expect(res).toHaveLength(1);
    expect(res[0]).toMatchObject({
      amount: 250,
      date: '2026-12-25',
      categorySlug: 'food-dining',
    });
    expect(res[0].title.toLowerCase()).toContain('swiggy');
  });
});
