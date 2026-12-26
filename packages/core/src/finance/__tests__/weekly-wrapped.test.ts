import { describe, expect, it } from 'vitest';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  Goal,
  Habit,
  HabitCompletion,
  MealLog,
  WorkoutSession,
} from '../../types';
import {
  buildWeeklyWrappedDeck,
  getAvailableWrappedWeeks,
} from '../weekly-wrapped';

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
    id: 'cat-junk',
    userId: 'u1',
    name: 'Junk Food',
    slug: 'junk-food',
    type: 'expense',
    icon: 'pizza',
    color: '#ef4444',
    monthlyBudgetLimit: 1500,
    subcategories: [],
    order: 2,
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
    balance: 30000,
    currency: 'INR',
    color: '#3b82f6',
    icon: 'smartphone',
    isDefault: true,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

function makeTx(overrides: Partial<FinanceTransaction>): FinanceTransaction {
  return {
    id: 'tx-1',
    userId: 'u1',
    title: 'Expense',
    amount: 100,
    type: 'expense',
    categoryId: 'cat-food',
    accountId: 'acc-upi',
    date: '2026-12-22',
    monthKey: '2026-12',
    tags: [],
    isRecurring: false,
    createdAt: '2026-12-22T00:00:00Z',
    updatedAt: '2026-12-22T00:00:00Z',
    ...overrides,
  };
}

describe('weekly-wrapped', () => {
  it('generates 8 Monday-Sunday week options and computes weekly spend totals', () => {
    const txs: FinanceTransaction[] = [
      makeTx({ id: 't1', date: '2026-12-22', amount: 500 }),
      makeTx({ id: 't2', date: '2026-12-23', amount: 250 }),
      // Friend pass-through should NOT count in totalSpent
      makeTx({
        id: 't3',
        date: '2026-12-23',
        amount: 2000,
        tags: ['friend-share'],
        subcategory: 'Friend Split',
      }),
    ];

    const weeks = getAvailableWrappedWeeks(txs, '2026-12-26', 8);
    expect(weeks).toHaveLength(8);
    expect(weeks[0].weekStartIso).toBe('2026-12-21'); // Monday
    expect(weeks[0].weekEndIso).toBe('2026-12-27');   // Sunday
    expect(weeks[0].label).toBe('This Week');
    expect(weeks[0].totalSpent).toBe(750);
    expect(weeks[0].txCount).toBe(2);
    expect(weeks[1].weekStartIso).toBe('2026-12-14');
    expect(weeks[1].weekEndIso).toBe('2026-12-20');
  });

  it('builds a deterministic 6-slide deck excluding friend splits/reconciliations and tracks Life OS pulse', () => {
    const txs: FinanceTransaction[] = [
      // Current week: Dec 21 - Dec 27 (today = Dec 26 -> 6 elapsed days: 21..26)
      makeTx({ id: 'w1', date: '2026-12-21', amount: 400, title: 'Zomato', merchantName: 'Zomato', categoryId: 'cat-food' }),
      makeTx({ id: 'w2', date: '2026-12-23', amount: 1200, title: 'Dominos', merchantName: 'Dominos', categoryId: 'cat-junk' }),
      makeTx({ id: 'w3', date: '2026-12-25', amount: 5000, type: 'investment', title: 'Nifty SIP' }),
      makeTx({ id: 'w4', date: '2026-12-21', amount: 20000, type: 'income', title: 'Freelance Payout' }),
      // Excluded friend split & reconciliation adjustment
      makeTx({ id: 'w-friend', date: '2026-12-24', amount: 3000, tags: ['friend-share'] }),
      makeTx({ id: 'w-adj', date: '2026-12-24', amount: 900, title: 'Balance Adjustment - HDFC' }),
      // Previous week: Dec 14 - Dec 20
      makeTx({ id: 'p1', date: '2026-12-15', amount: 2000, title: 'Groceries' }),
    ];

    const meals: MealLog[] = [
      {
        id: 'm1',
        userId: 'u1',
        date: '2026-12-23',
        mealType: 'dinner',
        name: 'Pizza',
        calories: 850,
        proteinG: 28,
        carbsG: 90,
        fatG: 38,
        quantityMultiplier: 1,
        isJunk: true,
        source: 'finance_bridge',
        loggedAt: '2026-12-23T20:00:00Z',
        createdAt: '2026-12-23T20:00:00Z',
        updatedAt: '2026-12-23T20:00:00Z',
      },
    ];

    const workouts: WorkoutSession[] = [
      {
        id: 'wo1',
        userId: 'u1',
        date: '2026-12-22',
        title: 'Push Day',
        workoutType: 'push',
        durationMinutes: 55,
        exercises: [],
        source: 'manual',
        createdAt: '2026-12-22T07:00:00Z',
        updatedAt: '2026-12-22T07:00:00Z',
      },
    ];

    const habits: Habit[] = [
      {
        id: 'h1',
        userId: 'u1',
        name: 'No Junk',
        category: 'health',
        targetDaysPerWeek: 7,
        createdAt: '2026-01-01T00:00:00Z',
        archived: false,
        order: 1,
      },
    ];

    const habitCompletions: HabitCompletion[] = [
      { id: 'hc1', userId: 'u1', habitId: 'h1', date: '2026-12-21', completed: true },
      { id: 'hc2', userId: 'u1', habitId: 'h1', date: '2026-12-22', completed: true },
      { id: 'hc3', userId: 'u1', habitId: 'h1', date: '2026-12-24', completed: true },
    ];

    const goals: Goal[] = [
      {
        id: 'g1',
        userId: 'u1',
        title: 'Bike Fund',
        areaOfLife: 'finance',
        priority: 'medium',
        status: 'in_progress',
        startDate: '2026-01-01',
        deadline: '2027-06-01',
        isFocus: true,
        createdAt: '2026-01-01T00:00:00Z',
        archived: false,
        financialLink: { type: 'savings_target', targetAmount: 200000 },
      },
    ];

    const deck = buildWeeklyWrappedDeck({
      weekStartIso: '2026-12-21',
      weekEndIso: '2026-12-27',
      todayIso: '2026-12-26',
      transactions: txs,
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      mealLogs: meals,
      workoutSessions: workouts,
      habits,
      habitCompletions,
      goals,
    });

    // Slide 1
    expect(deck.slide1.totalSpent).toBe(1600);
    expect(deck.slide1.prevWeekSpent).toBe(2000);
    expect(deck.slide1.deltaAmount).toBe(-400);
    expect(deck.slide1.deltaPct).toBe(-20);
    expect(deck.slide1.direction).toBe('down');
    expect(deck.slide1.totalIncome).toBe(20000);
    expect(deck.slide1.totalInvested).toBe(5000);
    expect(deck.slide1.savingsRatePct).toBe(92);

    // Slide 2
    expect(deck.slide2.topCategory?.name).toBe('Junk Food');
    expect(deck.slide2.topCategory?.amount).toBe(1200);
    expect(deck.slide2.topMerchant?.name).toBe('Dominos');

    // Slide 3: Elapsed days Dec 21..Dec 26 (6 days). Spend on Dec 21 & Dec 23 -> 4 no-spend days!
    expect(deck.slide3.peakSpendDay?.date).toBe('2026-12-23');
    expect(deck.slide3.peakSpendDay?.amount).toBe(1200);
    expect(deck.slide3.noSpendDaysCount).toBe(4);

    // Slide 4
    expect(deck.slide4.junkSpendInr).toBe(1200);
    expect(deck.slide4.junkCalories).toBe(850);
    expect(deck.slide4.sipInvestedInr).toBe(5000);
    expect(deck.slide4.workoutCount).toBe(1);
    expect(deck.slide4.habitCompletionRatePct).toBe(50);
    expect(deck.slide4.activeSavingsGoalsCount).toBe(1);
    expect(deck.slide4.dominantTheme).toBe('junk_alert');

    // Slide 5 & 6
    expect(deck.slide5.insights.length).toBeGreaterThanOrEqual(2);
    expect(deck.slide6.shareSummaryText).toContain('HabitFlow Weekly Wrapped');

    // Fingerprint determinism & invalidation
    const deck2 = buildWeeklyWrappedDeck({
      weekStartIso: '2026-12-21',
      weekEndIso: '2026-12-27',
      todayIso: '2026-12-26',
      transactions: txs,
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      mealLogs: meals,
      workoutSessions: workouts,
      habits,
      habitCompletions,
      goals,
    });
    expect(deck2.txFingerprint).toBe(deck.txFingerprint);

    const deckChanged = buildWeeklyWrappedDeck({
      weekStartIso: '2026-12-21',
      weekEndIso: '2026-12-27',
      todayIso: '2026-12-26',
      transactions: [...txs, makeTx({ id: 'w5', date: '2026-12-26', amount: 90 })],
      categories: CATEGORIES,
      accounts: ACCOUNTS,
      mealLogs: meals,
      workoutSessions: workouts,
      habits,
      habitCompletions,
      goals,
    });
    expect(deckChanged.txFingerprint).not.toBe(deck.txFingerprint);
  });
});
