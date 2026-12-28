import { describe, expect, it } from 'vitest';
import {
  advanceRecurringBillDueDate,
  appendAiFinanceActionLog,
  buildDebtPayoffItems,
  buildRecurringBillAlerts,
  checkAiFinanceAccess,
  computeTransactionDedupKey,
  createFinancePinCredentials,
  DEFAULT_FINANCE_PRIVACY_POLICY,
  evaluateAiFinanceWrite,
  evaluateFinanceSurfaceAccess,
  evaluateSmartCaptureTransaction,
  isDuplicateFinanceTransaction,
  markAiFinanceActionUndone,
  recurringBillDueDate,
  redactSensitiveFinanceText,
  sanitizeFinanceContextForAi,
  shouldAutoLockFinance,
  suggestNextRecurringBillDueDate,
  suggestRulesFromCorrections,
  verifyFinancePin,
  type EmiTracker,
  type FinanceCategorizationRule,
  type FinanceRecurringBill,
  type FinanceTransaction,
} from '../../index';

describe('Finance privacy, PIN, and auto-lock', () => {
  it('hashes and verifies 4-6 digit Finance PINs offline and rejects wrong or malformed PINs', () => {
    const creds = createFinancePinCredentials('4829');
    expect(creds.pinHash).not.toContain('4829');
    expect(verifyFinancePin('4829', creds.pinHash, creds.pinSalt)).toBe(true);
    expect(verifyFinancePin('4820', creds.pinHash, creds.pinSalt)).toBe(false);
    expect(() => createFinancePinCredentials('12')).toThrow();
    expect(() => createFinancePinCredentials('abcd')).toThrow();
  });

  it('enforces configurable auto-lock timeouts including immediate and 1-minute default', () => {
    expect(DEFAULT_FINANCE_PRIVACY_POLICY.lockTimeoutSeconds).toBe(60);
    expect(shouldAutoLockFinance(1000, 1001, 0)).toBe(true);
    expect(shouldAutoLockFinance(1000, 30_000, 60)).toBe(false);
    expect(shouldAutoLockFinance(1000, 61_000, 60)).toBe(true);
  });

  it('enforces Balanced privacy defaults and protects details/AI even when summaries are customized', () => {
    const lockedPolicy = {
      ...DEFAULT_FINANCE_PRIVACY_POLICY,
      lockEnabled: true,
      showHomeSummary: true,
      showBudgetProgress: true,
      aiFinanceOptIn: true,
    };

    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: true,
        isUnlocked: false,
        isForeground: true,
        policy: lockedPolicy,
        surface: 'home_summary',
      }).allowed
    ).toBe(true);

    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: true,
        isUnlocked: false,
        isForeground: true,
        policy: lockedPolicy,
        surface: 'quick_expense',
      }).allowed
    ).toBe(true);

    for (const protectedSurface of [
      'finance_details',
      'transactions',
      'account_balances',
      'financial_edits',
      'ai_analysis',
    ] as const) {
      expect(
        evaluateFinanceSurfaceAccess({
          showFinance: true,
          isUnlocked: false,
          isForeground: true,
          policy: lockedPolicy,
          surface: protectedSurface,
        }).allowed
      ).toBe(false);
    }

    // Immediate hide when switching tabs/apps
    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: true,
        isUnlocked: true,
        isForeground: false,
        policy: lockedPolicy,
        surface: 'finance_details',
      }).allowed
    ).toBe(false);
  });

  it('continues authorized background capture and bill reminders when Finance is hidden while blocking widgets & AI', () => {
    const policy = { ...DEFAULT_FINANCE_PRIVACY_POLICY, aiFinanceOptIn: true };
    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: false,
        isUnlocked: true,
        isForeground: true,
        policy,
        surface: 'background_capture',
        backgroundCaptureAuthorized: true,
      }).allowed
    ).toBe(true);
    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: false,
        isUnlocked: true,
        isForeground: true,
        policy,
        surface: 'bill_reminders',
      })
    ).toMatchObject({ allowed: true, redacted: true });
    expect(
      evaluateFinanceSurfaceAccess({
        showFinance: false,
        isUnlocked: true,
        isForeground: true,
        policy,
        surface: 'widget_totals',
      }).allowed
    ).toBe(false);
    expect(
      checkAiFinanceAccess({ showFinance: false, isFinanceLocked: false, aiFinanceOptIn: true }).allowed
    ).toBe(false);
  });

  it('redacts sensitive identifiers (account numbers, UPI IDs, IFSC, raw bank SMS, credentials) for AI', () => {
    const raw =
      'Paid via alice.verma@okaxis from A/c XX4321 IFSC HDFC0001234 Ref No 123456789012. Imported from SMS/Notification: Rs.450 debited from 987654321098';
    const cleaned = redactSensitiveFinanceText(raw);
    expect(cleaned).not.toContain('alice.verma@okaxis');
    expect(cleaned).not.toContain('XX4321');
    expect(cleaned).not.toContain('HDFC0001234');
    expect(cleaned).not.toContain('987654321098');
    expect(cleaned).not.toContain('123456789012');

    const sanitized = sanitizeFinanceContextForAi({
      merchant: 'D-Mart',
      amount: 450,
      upiId: 'secret@ybl',
      rawText: 'full bank sms',
      pinHash: 'abc',
      notes: 'Paid to merchant@icici',
    }) as Record<string, unknown>;
    expect(sanitized.merchant).toBe('D-Mart');
    expect(sanitized.amount).toBe(450);
    expect(sanitized.upiId).toBeUndefined();
    expect(sanitized.rawText).toBeUndefined();
    expect(sanitized.pinHash).toBeUndefined();
    expect(String(sanitized.notes)).not.toContain('merchant@icici');
  });
});

describe('Unified recurring bills, zero-interest loans, and duplicate prevention', () => {
  const baseBill = {
    id: 'b1',
    userId: 'u1',
    name: 'Health Insurance',
    amount: 12_000,
    cadence: 'half_yearly',
    dueDayOfMonth: 31,
    categoryId: 'cat-1',
    autoLog: false,
    isActive: true,
    color: '#06b6d4',
    icon: 'Zap',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  } as FinanceRecurringBill;

  it('supports half-yearly and custom schedules, clamps short months, advances due dates, and never alerts on unconfirmed dates', () => {
    // Unconfirmed half-yearly bill produces NO alerts and NO guessed due date
    expect(recurringBillDueDate(baseBill, '2026-08')).toBeUndefined();
    expect(
      buildRecurringBillAlerts({ todayIso: '2026-08-30', year: 2026, currentMonthIndex: 7 }, baseBill)
    ).toHaveLength(0);

    // Confirmed half-yearly bill fires only every 6 months and clamps Feb 31 -> Feb 28/29
    const confirmed: FinanceRecurringBill = { ...baseBill, nextDueDate: '2026-08-31' };
    expect(recurringBillDueDate(confirmed, '2026-08')).toBe('2026-08-31');
    expect(recurringBillDueDate(confirmed, '2026-09')).toBeUndefined();
    expect(recurringBillDueDate(confirmed, '2027-02')).toBe('2027-02-28');
    expect(advanceRecurringBillDueDate(confirmed, '2026-08-31')).toBe('2027-02-28');

    // Custom 2-month interval
    const custom: FinanceRecurringBill = {
      ...baseBill,
      cadence: 'custom',
      intervalMonths: 2,
      nextDueDate: '2026-08-15',
      dueDayOfMonth: 15,
    };
    expect(recurringBillDueDate(custom, '2026-09')).toBeUndefined();
    expect(recurringBillDueDate(custom, '2026-10')).toBe('2026-10-15');

    // Smart date suggestion from previous payment history
    const priorTx = {
      id: 't1',
      title: 'Health Insurance renewal',
      amount: 12_000,
      type: 'expense',
      date: '2026-02-28',
      monthKey: '2026-02',
      tags: [],
    } as unknown as FinanceTransaction;
    expect(suggestNextRecurringBillDueDate(baseBill, [priorTx], '2026-05-01')).toBe('2026-08-31');
  });

  it('preserves 0% interest on zero-interest EMI loans instead of applying 12% default', () => {
    const noCostEmi = {
      id: 'e1',
      loanName: 'No-Cost Laptop EMI',
      lenderName: 'HDFC',
      principalAmount: 60_000,
      interestRateAnnual: 0,
      emiAmount: 10_000,
      tenureMonths: 6,
      paidMonths: 1,
      status: 'active',
    } as unknown as EmiTracker;
    const items = buildDebtPayoffItems([noCostEmi], [], []);
    expect(items[0]?.apr).toBe(0);
  });

  it('deduplicates SMS and UPI notifications for the same transaction', () => {
    const existing = {
      id: 'tx-1',
      title: 'D-Mart Groceries',
      merchantName: 'D-Mart',
      amount: 450,
      type: 'expense',
      date: '2026-12-22',
      monthKey: '2026-12',
      tags: ['upi-auto', 'ref:UTR99887766'],
      dedupKey: computeTransactionDedupKey({
        amount: 450,
        date: '2026-12-22',
        merchant: 'D-Mart',
        referenceId: 'UTR99887766',
        type: 'expense',
      }),
    } as unknown as FinanceTransaction;

    expect(
      isDuplicateFinanceTransaction(
        { amount: 450, date: '2026-12-22', merchant: 'UPI PAID TO D-MART', referenceId: 'UTR99887766', type: 'expense' },
        [existing]
      )
    ).toBe(true);

    expect(
      isDuplicateFinanceTransaction(
        { amount: 450, date: '2026-12-23', merchant: 'D-Mart', type: 'expense' },
        [existing]
      )
    ).toBe(true);

    expect(
      isDuplicateFinanceTransaction(
        { amount: 120, date: '2026-12-22', merchant: 'Uber', type: 'expense' },
        [existing]
      )
    ).toBe(false);
  });
});

describe('Smart capture rules, AI write confirmation, and Undo log', () => {
  const approvedRule: FinanceCategorizationRule = {
    id: 'rule-dmart',
    userId: 'u1',
    matchPattern: 'd-mart',
    cleanMerchantName: 'D-Mart',
    categoryId: 'cat-groceries',
    accountId: 'acc-upi',
    autoApprove: true,
    maxAutoAmount: 2_000,
    trustedMerchant: true,
    approvedAt: '2026-12-01T00:00:00Z',
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };

  it('auto-records approved merchants within cap and routes over-limit or unfamiliar merchants to review', () => {
    const auto = evaluateSmartCaptureTransaction({
      candidate: { title: 'UPI D-Mart Store', amount: 450, type: 'expense', date: '2026-12-22', confidence: 90 },
      rules: [approvedRule],
      existingTransactions: [],
    });
    expect(auto).toMatchObject({ action: 'auto_record', categoryId: 'cat-groceries', cleanMerchantName: 'D-Mart' });

    const overCap = evaluateSmartCaptureTransaction({
      candidate: { title: 'D-Mart Bulk', amount: 25_000, type: 'expense', date: '2026-12-22', confidence: 90 },
      rules: [approvedRule],
      existingTransactions: [],
    });
    expect(overCap).toMatchObject({ action: 'review_queue', reason: 'exceeds_rule_amount_limit' });

    const unfamiliar = evaluateSmartCaptureTransaction({
      candidate: { title: 'Unknown Electronics', amount: 25_000, type: 'expense', date: '2026-12-22', confidence: 90 },
      rules: [approvedRule],
      existingTransactions: [],
    });
    expect(unfamiliar).toMatchObject({ action: 'review_queue', reason: 'unfamiliar_merchant' });
  });

  it('learns suggested rules from repeated user corrections without auto-activating them', () => {
    const suggestions = suggestRulesFromCorrections({
      corrections: [
        { rawMerchant: 'Uber Trip', cleanMerchantName: 'Uber', categoryId: 'cat-transport', amount: 120, date: '2026-12-20' },
        { rawMerchant: 'Uber Trip', cleanMerchantName: 'Uber', categoryId: 'cat-transport', amount: 180, date: '2026-12-21' },
      ],
      existingRules: [approvedRule],
    });
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      matchPattern: 'uber trip',
      cleanMerchantName: 'Uber',
      categoryId: 'cat-transport',
      correctionCount: 2,
    });
  });

  it('auto-executes AI writes only for approved rules, confirms all other changes, and supports undo history', () => {
    const autoDecision = evaluateAiFinanceWrite({
      proposal: {
        id: 'p1',
        kind: 'create_transaction',
        summary: 'D-Mart ₹450',
        payload: {},
        transactionPreview: { title: 'D-Mart', amount: 450, type: 'expense', date: '2026-12-22' },
      },
      rules: [approvedRule],
      existingTransactions: [],
    });
    expect(autoDecision.executionMode).toBe('auto_approved_rule');

    const confirmBudget = evaluateAiFinanceWrite({
      proposal: { id: 'p2', kind: 'update_budget', summary: 'Set budget ₹30,000', payload: { totalBudget: 30_000 } },
      rules: [approvedRule],
      existingTransactions: [],
    });
    expect(confirmBudget.executionMode).toBe('requires_confirmation');

    const log1 = appendAiFinanceActionLog([], {
      id: 'act-1',
      timestamp: '2026-12-22T10:00:00Z',
      kind: 'create_transaction',
      summary: 'D-Mart ₹450',
      executionMode: 'auto_approved_rule',
      status: 'applied',
      entityTable: 'financeTransactions',
      entityId: 'tx-99',
    });
    const undone = markAiFinanceActionUndone(log1, 'act-1', '2026-12-22T10:01:00Z');
    expect(undone[0]).toMatchObject({ id: 'act-1', status: 'undone', undoneAt: '2026-12-22T10:01:00Z' });
  });
});
