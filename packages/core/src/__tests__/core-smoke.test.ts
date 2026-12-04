import { describe, it, expect, afterEach } from 'vitest';
import {
  PACKAGE_NAME,
  generateUuid,
  setUuidGenerator,
  getIstIsoDate,
  getIstMonthKey,
  getNowIso,
  parseSingleSmsOrNotification,
  parseSmsOrNotificationBatch,
  parseUniversalCapture,
  calculateCurrentStreak,
  computeUnified3DayAlerts,
  computeLifeOsAnalytics,
  type FinanceAccount,
  type FinanceCategory,
  type Habit,
  type HabitCompletion,
  type FinanceRecurringBill,
} from '../index';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('@habitflow/core smoke suite', () => {
  afterEach(() => {
    setUuidGenerator(null);
  });

  it('exports canonical package name and generates RFC 4122 v4 UUIDs', () => {
    expect(PACKAGE_NAME).toBe('@habitflow/core');

    const id1 = generateUuid();
    const id2 = generateUuid();
    expect(id1).toMatch(UUID_V4_REGEX);
    expect(id2).toMatch(UUID_V4_REGEX);
    expect(id1).not.toBe(id2);

    setUuidGenerator(() => '00000000-0000-4000-8000-000000000001');
    expect(generateUuid()).toBe('00000000-0000-4000-8000-000000000001');
  });

  it('computes IST dates accurately across UTC midnight boundaries', () => {
    // 2026-11-30 20:00:00 UTC === 2026-12-01 01:30:00 IST
    const utcLateEvening = new Date('2026-11-30T20:00:00.000Z');
    expect(getIstIsoDate(utcLateEvening)).toBe('2026-12-01');
    expect(getIstMonthKey(utcLateEvening)).toBe('2026-12');
    expect(getNowIso()).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('parses Indian HDFC UPI bank SMS and ignores OTP messages', () => {
    const categories: FinanceCategory[] = [
      {
        id: 'cat-food',
        userId: 'u1',
        name: 'Food & Dining',
        slug: 'food-dining',
        type: 'expense',
        icon: 'Utensils',
        color: '#f97316',
        monthlyBudgetLimit: 10000,
        subcategories: [],
        order: 0,
        isSystem: true,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];
    const accounts: FinanceAccount[] = [
      {
        id: 'acc-hdfc',
        userId: 'u1',
        name: 'HDFC Bank',
        type: 'bank',
        balance: 50000,
        currency: 'INR',
        icon: 'Landmark',
        color: '#2563eb',
        isDefault: true,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const hdfcSms =
      'Rs.450.00 spent on HDFC Bank A/c XX4321 via UPI to SWIGGY on 01-12-26. Ref No 633512345678.';
    const parsed = parseSingleSmsOrNotification(hdfcSms, categories, accounts);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(450);
    expect(parsed?.type).toBe('expense');
    expect(parsed?.id).toMatch(UUID_V4_REGEX);

    const otpSms = 'Your OTP for HDFC Bank login is 482910. Do not share with anyone.';
    expect(parseSingleSmsOrNotification(otpSms, categories, accounts)).toBeNull();

    const batch = parseSmsOrNotificationBatch(`${hdfcSms}\n\n${otpSms}`, categories, accounts);
    expect(batch.length).toBe(1);
    expect(batch[0].amount).toBe(450);
  });

  it('parses multi-domain universal quick capture input', () => {
    const result = parseUniversalCapture('spent 250 on coffee and ate 4 boiled eggs', {
      todayIso: '2026-12-01',
    });
    expect(result.actions.length).toBeGreaterThanOrEqual(1);
    const hasExpense = result.actions.some((a) => a.kind === 'expense');
    expect(hasExpense).toBe(true);
  });

  it('calculates current habit streak for consecutive daily completions', () => {
    const habit: Habit = {
      id: 'h1',
      userId: 'u1',
      name: 'Morning Run',
      category: 'health',
      frequencyType: 'daily',
      scheduledDays: [0, 1, 2, 3, 4, 5, 6],
      targetDaysPerWeek: 7,
      icon: 'Flame',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      archived: false,
      order: 0,
    };
    const refDate = new Date('2026-12-01T12:00:00Z');
    const completions: HabitCompletion[] = ['2026-12-01', '2026-11-30', '2026-11-29'].map(
      (date, idx) => ({
        id: `c-${idx}`,
        userId: 'u1',
        habitId: 'h1',
        date,
        completed: true,
        status: 'completed',
        completedAt: '2026-12-01T12:00:00Z',
      })
    );

    const streak = calculateCurrentStreak(completions, refDate, habit);
    expect(streak).toBe(3);
  });

  it('computes unified 3-day advance alerts for upcoming recurring bills', () => {
    const bills: FinanceRecurringBill[] = [
      {
        id: 'bill-wifi',
        userId: 'u1',
        name: 'Airtel Fiber Wi-Fi',
        amount: 999,
        cadence: 'monthly',
        dueDayOfMonth: 3,
        categoryId: 'cat-utilities',
        autoLog: false,
        color: '#eab308',
        icon: 'Zap',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-11-01T00:00:00Z',
      },
    ];

    const alerts = computeUnified3DayAlerts({
      todayIso: '2026-12-01',
      recurringBills: bills,
    });

    expect(alerts.some((a) => a.title.includes('Airtel Fiber Wi-Fi'))).toBe(true);
  });

  it('builds a complete Life OS analytics snapshot across all pillars', () => {
    const snapshot = computeLifeOsAnalytics({
      range: '30d',
      referenceDate: new Date('2026-12-01T06:00:00Z'),
      habits: [],
      completions: [],
      moodLogs: [],
      tasks: [],
      goals: [],
      milestones: [],
      accounts: [],
      categories: [],
      transactions: [],
      budgets: [],
      commitments: [],
      debtRecords: [],
      emiTrackers: [],
      sipPlans: [],
      recurringBills: [],
      creditCardStatements: [],
      fitnessProfile: null,
      dailyLogs: [],
      mealLogs: [],
      workoutSessions: [],
      supplementInventory: [],
      supplementLogs: [],
      settings: {
        habitOnlyMode: false,
        showFinance: true,
        showFitness: true,
        weekStartsOn: 1,
      },
    });

    expect(snapshot.window.range).toBe('30d');
    expect(snapshot.lifeOsScore).toBeGreaterThanOrEqual(0);
    expect(snapshot.lifeOsScore).toBeLessThanOrEqual(100);
    expect(
      snapshot.weights.habitsPct + snapshot.weights.financePct + snapshot.weights.fitnessPct
    ).toBe(100);
  });

  it('computes netWorth creditCardLiabilities from cycle outstanding when paid statements leave positive card balance', () => {
    const accounts: FinanceAccount[] = [
      {
        id: 'acc-upi',
        userId: 'u1',
        name: 'UPI',
        type: 'upi',
        balance: 5000,
        currency: 'INR',
        icon: 'Smartphone',
        color: '#10b981',
        isDefault: false,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'acc-slice',
        userId: 'u1',
        name: 'Slice',
        type: 'credit_card',
        balance: 20651,
        creditLimit: 50000,
        billingDay: 20,
        statementDay: 20,
        dueDay: 5,
        currency: 'INR',
        icon: 'CreditCard',
        color: '#f43f5e',
        isDefault: true,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const snapshot = computeLifeOsAnalytics({
      range: '30d',
      referenceDate: new Date('2026-12-04T06:00:00Z'),
      habits: [],
      completions: [],
      moodLogs: [],
      tasks: [],
      goals: [],
      milestones: [],
      accounts,
      categories: [],
      transactions: [
        {
          id: 'tx-pay',
          userId: 'u1',
          title: 'Payment: Slice',
          amount: 21690,
          type: 'transfer',
          categoryId: 'cat-1',
          accountId: 'acc-upi',
          toAccountId: 'acc-slice',
          date: '2026-12-04',
          monthKey: '2026-12',
          tags: [],
          isRecurring: false,
          isCreditCardPayment: true,
          paidStatementId: 'acc-slice_2026-11',
          createdAt: '2026-12-04T06:00:00Z',
          updatedAt: '2026-12-04T06:00:00Z',
        },
        {
          id: 'tx-unbilled',
          userId: 'u1',
          title: 'Coffee',
          amount: 500,
          type: 'expense',
          categoryId: 'cat-1',
          accountId: 'acc-slice',
          date: '2026-12-04',
          monthKey: '2026-12',
          tags: [],
          isRecurring: false,
          createdAt: '2026-12-04T06:00:00Z',
          updatedAt: '2026-12-04T06:00:00Z',
        },
      ],
      budgets: [],
      commitments: [],
      debtRecords: [],
      emiTrackers: [],
      sipPlans: [],
      recurringBills: [],
      creditCardStatements: [
        {
          id: 'acc-slice_2026-11',
          userId: 'u1',
          accountId: 'acc-slice',
          cycleKey: '2026-11',
          periodStart: '2026-10-21',
          periodEnd: '2026-11-20',
          dueDate: '2026-12-05',
          calculatedAmount: 0,
          manualAdjustment: 21690,
          totalDue: 21690,
          carriedForwardAmount: 0,
          paidAmount: 21690,
          remainingDue: 0,
          status: 'paid',
          createdAt: '2026-11-21T00:00:00Z',
          updatedAt: '2026-12-04T06:00:00Z',
        },
      ],
      fitnessProfile: null,
      dailyLogs: [],
      mealLogs: [],
      workoutSessions: [],
      supplementInventory: [],
      supplementLogs: [],
      settings: {
        habitOnlyMode: false,
        showFinance: true,
        showFitness: true,
        weekStartsOn: 1,
      },
    });

    expect(snapshot.finance.netWorth.creditCardLiabilities).toBe(500);
    expect(snapshot.finance.netWorth.netWorth).toBe(4500);
  });
});
