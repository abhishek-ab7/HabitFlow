import { describe, expect, it } from 'vitest';
import type {
  FinanceAccount,
  FinanceCategorizationRule,
  FinanceCategory,
  FinanceTransaction,
  MonthlyCommitment,
} from '../../types';
import {
  parseOfflineExpenseText,
  parseOfflineMultiExpenseText,
} from '../offline-expense-parser';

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
    subcategories: ['Online Delivery'],
    order: 1,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-junk',
    userId: 'u1',
    name: 'Junk Food',
    slug: 'junk-food',
    type: 'expense',
    icon: 'pizza',
    color: '#ef4444',
    monthlyBudgetLimit: 1500,
    subcategories: ['Fast Food & Street'],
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
    subcategories: ['Supermarket'],
    order: 3,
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
    order: 4,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-medical',
    userId: 'u1',
    name: 'Medical & Supplements',
    slug: 'medical-supplements',
    type: 'expense',
    icon: 'pill',
    color: '#10b981',
    monthlyBudgetLimit: 4000,
    subcategories: [],
    order: 5,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-inv',
    userId: 'u1',
    name: 'Investments & Savings',
    slug: 'investments-savings',
    type: 'both',
    icon: 'trending-up',
    color: '#8b5cf6',
    monthlyBudgetLimit: 0,
    subcategories: [],
    order: 6,
    isSystem: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'cat-shopping',
    userId: 'u1',
    name: 'Shopping',
    slug: 'shopping-personal-care',
    type: 'expense',
    icon: 'shopping-bag',
    color: '#ec4899',
    monthlyBudgetLimit: 4000,
    subcategories: [],
    order: 7,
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
    name: 'HDFC UPI',
    type: 'upi',
    balance: 25000,
    currency: 'INR',
    color: '#3b82f6',
    icon: 'smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-cc',
    userId: 'u1',
    name: 'Slice Credit Card',
    type: 'credit_card',
    balance: 5000,
    creditLimit: 50000,
    currency: 'INR',
    color: '#a855f7',
    icon: 'credit-card',
    isDefault: false,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'acc-cash',
    userId: 'u1',
    name: 'Wallet Cash',
    type: 'cash',
    balance: 1500,
    currency: 'INR',
    color: '#22c55e',
    icon: 'banknote',
    isDefault: false,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('offline-expense-parser', () => {
  it('parses Hinglish expenses, k-suffix amounts, and relative dates in IST', () => {
    const res = parseOfflineExpenseText('kal momos khaya 120 cash se', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });

    expect(res).not.toBeNull();
    expect(res!.amount).toBe(120);
    expect(res!.date).toBe('2026-12-25');
    expect(res!.type).toBe('expense');
    expect(res!.categorySlug).toBe('junk-food');
    expect(res!.accountId).toBe('acc-cash');
    expect(res!.paymentMethodType).toBe('cash');
    expect(res!.confidence).toBeGreaterThanOrEqual(0);
    expect(res!.confidence).toBeLessThanOrEqual(100);
  });

  it('supports k multiplier, Indian comma grouping, and parso / N din pehle', () => {
    const kRes = parseOfflineExpenseText('parso 1.5k whey protein kharida Slice card pe', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(kRes).not.toBeNull();
    expect(kRes!.amount).toBe(1500);
    expect(kRes!.date).toBe('2026-12-24');
    expect(kRes!.categorySlug).toBe('medical-supplements');
    expect(kRes!.accountId).toBe('acc-cc');
    expect(kRes!.paymentMethodType).toBe('credit_card');

    const dinPehle = parseOfflineExpenseText('3 din pehle sabzi 1,250/-', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(dinPehle).not.toBeNull();
    expect(dinPehle!.amount).toBe(1250);
    expect(dinPehle!.date).toBe('2026-12-23');
    expect(dinPehle!.categorySlug).toBe('groceries-household');
  });

  it('detects income and investment transactions accurately', () => {
    const income = parseOfflineExpenseText('salary credited ₹75,000 bank', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(income).not.toBeNull();
    expect(income!.type).toBe('income');
    expect(income!.amount).toBe(75000);

    const sip = parseOfflineExpenseText('Groww Nifty 50 SIP 5000', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(sip).not.toBeNull();
    expect(sip!.type).toBe('investment');
    expect(sip!.amount).toBe(5000);
  });

  it('rejects OTPs, failed alerts, and empty/zero-amount inputs', () => {
    expect(
      parseOfflineExpenseText('Your OTP for txn of Rs 500 is 482910. Do not share.', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();

    expect(
      parseOfflineExpenseText('UPI payment of Rs 340 to Zomato failed', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();

    expect(
      parseOfflineExpenseText('paid chai', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();
  });

  it('applies learned merchant memory from rules first, then historical transactions', () => {
    const rules: FinanceCategorizationRule[] = [
      {
        id: 'rule-1',
        userId: 'u1',
        matchPattern: 'blue tokai',
        cleanMerchantName: 'Blue Tokai Coffee',
        categoryId: 'cat-food',
        subcategory: 'Specialty Coffee',
        defaultTags: ['coffee'],
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const history: FinanceTransaction[] = [
      {
        id: 'hist-1',
        userId: 'u1',
        title: 'Namma Yatri Auto',
        merchantName: 'Namma Yatri',
        amount: 95,
        type: 'expense',
        categoryId: 'cat-transport',
        accountId: 'acc-cc',
        date: '2026-12-10',
        monthKey: '2026-12',
        tags: [],
        isRecurring: false,
        createdAt: '2026-12-10T00:00:00Z',
        updatedAt: '2026-12-10T00:00:00Z',
      },
    ];

    const ruleRes = parseOfflineExpenseText('blue tokai 290', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      rules,
      existingTransactions: history,
    });
    expect(ruleRes!.title).toBe('Blue Tokai Coffee');
    expect(ruleRes!.matchedRuleId).toBe('rule-1');
    expect(ruleRes!.categoryId).toBe('cat-food');
    expect(ruleRes!.tags).toEqual(['coffee']);

    const histRes = parseOfflineExpenseText('namma yatri 110', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      rules,
      existingTransactions: history,
    });
    expect(histRes!.learnedFromHistory).toBe(true);
    expect(histRes!.categoryId).toBe('cat-transport');
    expect(histRes!.accountId).toBe('acc-cc');
  });

  it('flags ±24h / ±2% and UTR duplicate warnings', () => {
    const existing: FinanceTransaction[] = [
      {
        id: 'tx-dup-1',
        userId: 'u1',
        title: 'Zomato',
        amount: 340,
        type: 'expense',
        categoryId: 'cat-food',
        accountId: 'acc-upi',
        date: '2026-12-25',
        monthKey: '2026-12',
        tags: ['ref:432198765432'],
        isRecurring: false,
        createdAt: '2026-12-25T12:00:00Z',
        updatedAt: '2026-12-25T12:00:00Z',
      },
    ];

    const nearDup = parseOfflineExpenseText('Zomato 345 today', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      existingTransactions: existing,
    });
    expect(nearDup!.duplicateWarning).toBeDefined();
    expect(nearDup!.duplicateWarning!.existingTxId).toBe('tx-dup-1');

    const utrDup = parseOfflineExpenseText('Paid Rs 340 to Zomato UTR 432198765432 on 2026-12-20', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      existingTransactions: existing,
    });
    expect(utrDup!.duplicateWarning).toBeDefined();
    expect(utrDup!.duplicateWarning!.reason).toContain('432198765432');
  });

  it('splits multi-expense lines only when segments independently carry amounts', () => {
    const multi = parseOfflineMultiExpenseText('chai 20, samosa 30 and auto 60', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(multi).toHaveLength(3);
    expect(multi.map((m) => m.amount)).toEqual([20, 30, 60]);

    const singleCommaItem = parseOfflineMultiExpenseText('Bread, butter and milk 180', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(singleCommaItem).toHaveLength(1);
    expect(singleCommaItem[0].amount).toBe(180);
    expect(singleCommaItem[0].categorySlug).toBe('groceries-household');
  });

  it('detects commitment keywords from active MonthlyCommitments', () => {
    const commitments: MonthlyCommitment[] = [
      {
        id: 'com-1',
        userId: 'u1',
        title: 'Mom Monthly Allowance',
        recipientName: 'Sunita',
        relationship: 'Mother',
        monthlyTargetAmount: 10000,
        dueDayOfMonth: 5,
        category: 'family_support',
        autoRolloverOverpayment: true,
        icon: 'heart',
        color: '#f43f5e',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];
    const res = parseOfflineExpenseText('sent 5000 to Sunita via UPI', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      commitments,
    });
    expect(res!.suggestedCommitmentKeyword).toBe('sunita');
  });

  it('rejects negative amounts while keeping /- suffix valid', () => {
    expect(
      parseOfflineExpenseText('chai -100', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();

    expect(
      parseOfflineExpenseText('-250 Swiggy', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();

    expect(
      parseOfflineExpenseText('-₹1200 uber', {
        todayIso: '2026-12-26',
        categories: CATEGORIES,
        accounts: ACCOUNTS,
      })
    ).toBeNull();

    const slashDash = parseOfflineExpenseText('chai 100/-', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(slashDash).not.toBeNull();
    expect(slashDash!.amount).toBe(100);
  });

  it('strips Ref No. and UTR No. with periods and extracts referenceId without mistaking it for amount', () => {
    const refDot = parseOfflineExpenseText('Paid Rs 250 to Swiggy Ref No. 4356123', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(refDot).not.toBeNull();
    expect(refDot!.amount).toBe(250);
    expect(refDot!.referenceId).toBe('4356123');

    const utrDot = parseOfflineExpenseText('Zomato 340 UTR No. 99887766', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(utrDot).not.toBeNull();
    expect(utrDot!.amount).toBe(340);
    expect(utrDot!.referenceId).toBe('99887766');
  });

  it('parses DD Mon <amount> without swallowing a 3-digit amount as a year', () => {
    const zomato = parseOfflineExpenseText('Zomato 24 Dec 340', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(zomato).not.toBeNull();
    expect(zomato!.amount).toBe(340);
    expect(zomato!.date).toBe('2026-12-24');
    expect(zomato!.title).toBe('Zomato');

    const bare = parseOfflineExpenseText('24 Dec 450', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
    });
    expect(bare).not.toBeNull();
    expect(bare!.amount).toBe(450);
    expect(bare!.date).toBe('2026-12-24');
  });

  it('detects ±2% duplicate boundary symmetrically (980 vs 1000 and 1020 vs 1000)', () => {
    const existing1000: FinanceTransaction[] = [
      {
        id: 'tx-1000',
        userId: 'u1',
        title: 'Groceries',
        amount: 1000,
        type: 'expense',
        categoryId: 'cat-grocery',
        accountId: 'acc-upi',
        date: '2026-12-25',
        monthKey: '2026-12',
        tags: [],
        isRecurring: false,
        createdAt: '2026-12-25T10:00:00Z',
        updatedAt: '2026-12-25T10:00:00Z',
      },
    ];

    const minus2Pct = parseOfflineExpenseText('Groceries 980 today', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      existingTransactions: existing1000,
    });
    expect(minus2Pct!.duplicateWarning).toBeDefined();
    expect(minus2Pct!.duplicateWarning!.existingTxId).toBe('tx-1000');

    const plus2Pct = parseOfflineExpenseText('Groceries 1020 today', {
      todayIso: '2026-12-26',
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      existingTransactions: existing1000,
    });
    expect(plus2Pct!.duplicateWarning).toBeDefined();
    expect(plus2Pct!.duplicateWarning!.existingTxId).toBe('tx-1000');
  });
});
