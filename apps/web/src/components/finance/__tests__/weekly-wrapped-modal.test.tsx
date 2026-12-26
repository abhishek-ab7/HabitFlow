import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getIstIsoDate } from '@habitflow/core';
import { useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import { useHabitStore } from '@/lib/stores/habit-store';
import type { FinanceAccount, FinanceCategory, FinanceTransaction } from '@/lib/types';
import { FinancePrivacyProvider } from '../shared/FinancePrivacyContext';
import { WeeklyWrappedBanner } from '../overview/WeeklyWrappedBanner';
import { WeeklyWrappedModal, renderWrappedShareCanvas } from '../wrapped/WeeklyWrappedModal';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('@/hooks/use-feedback', () => ({
  useFeedback: () => ({
    tap: vi.fn(),
    coin: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  }),
}));

const TODAY = getIstIsoDate();
const MONTH_KEY = TODAY.slice(0, 7);
const NOW = `${TODAY}T10:00:00.000Z`;

const ACCOUNT: FinanceAccount = {
  id: 'acc_upi',
  userId: 'u1',
  name: 'GPay UPI',
  type: 'upi',
  balance: 12000,
  currency: 'INR',
  color: '#10b981',
  icon: 'Smartphone',
  isDefault: true,
  archived: false,
  createdAt: NOW,
  updatedAt: NOW,
};

const CATEGORY: FinanceCategory = {
  id: 'cat_food',
  userId: 'u1',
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
  createdAt: NOW,
  updatedAt: NOW,
};

const SAMPLE_TX: FinanceTransaction = {
  id: 'tx_swiggy_1',
  userId: 'u1',
  title: 'Swiggy Dinner',
  merchantName: 'Swiggy',
  amount: 450,
  type: 'expense',
  categoryId: 'cat_food',
  accountId: 'acc_upi',
  date: TODAY,
  monthKey: MONTH_KEY,
  tags: [],
  isRecurring: false,
  createdAt: NOW,
  updatedAt: NOW,
};

describe('Weekly Wrapped UI & Modal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();

    useFinanceStore.setState({
      currentUserId: 'u1',
      accounts: [ACCOUNT],
      categories: [CATEGORY],
      transactions: [SAMPLE_TX],
      sipPlans: [],
      budgets: [],
      hasLoaded: true,
      isLoading: false,
    });

    useHabitStore.setState({
      habits: [],
      completions: [],
      loadedRange: null,
      loadHabits: vi.fn().mockResolvedValue(undefined),
      loadCompletions: vi.fn().mockResolvedValue(undefined),
    });

    useFitnessStore.setState({
      mealLogs: [],
      workoutSessions: [],
      hasLoaded: false,
      loadFitnessData: vi.fn().mockResolvedValue(undefined),
    });

    useGoalStore.setState({
      goals: [],
      hasLoadedGoals: true,
    });

    useGamificationStore.setState({
      settings: {
        id: 'set_1',
        userId: 'u1',
        theme: 'system',
        weekStartsOn: 1,
        showMotivationalQuotes: false,
        defaultCategory: 'health',
        createdAt: NOW,
        xp: 0,
        level: 1,
        gems: 0,
        streakShield: 0,
        showFitness: true,
        showFinance: true,
        habitOnlyMode: false,
      },
    });
  });

  it('WeeklyWrappedBanner shows teaser and opens modal on click', () => {
    const onOpenWrapped = vi.fn();
    render(
      <FinancePrivacyProvider>
        <WeeklyWrappedBanner onOpenWrapped={onOpenWrapped} />
      </FinancePrivacyProvider>
    );

    expect(screen.getByText('Weekly Wrapped')).toBeInTheDocument();
    expect(screen.getByText(/₹450/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open Weekly Wrapped/i }));
    expect(onOpenWrapped).toHaveBeenCalledTimes(1);
  });

  it('lazy-loads habit & fitness stores on open, navigates 6 slides via keyboard, and closes on Escape', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });
    vi.stubGlobal('fetch', fetchMock);

    const onOpenChange = vi.fn();
    render(
      <FinancePrivacyProvider>
        <WeeklyWrappedModal open={true} onOpenChange={onOpenChange} />
      </FinancePrivacyProvider>
    );

    expect(useHabitStore.getState().loadHabits).toHaveBeenCalledTimes(1);
    expect(useHabitStore.getState().loadCompletions).toHaveBeenCalledTimes(1);
    expect(useFitnessStore.getState().loadFitnessData).toHaveBeenCalledTimes(1);

    // Slide 1 visible immediately even when /api/ai/weekly-wrapped returns 503
    expect(screen.getByText(/01 · Week vs Last Week/i)).toBeInTheDocument();
    expect(screen.getByText(/You spent ₹450 this week/i)).toBeInTheDocument();

    // Navigate forward via ArrowRight across all 6 slides
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/02 · Top Category & Merchant/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/03 · Spend Rhythm & No-Spend Days/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/04 · Life OS Pulse/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/05 · Smart Insights & Persona/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText(/06 · Shareable Recap Card/i)).toBeInTheDocument();

    // Navigate back with ArrowLeft
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByText(/05 · Smart Insights & Persona/i)).toBeInTheDocument();

    // Escape closes modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    vi.unstubAllGlobals();
  });

  it('fetches and caches /api/ai/weekly-wrapped narration and masks amounts in Privacy Mode', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        badgeTitle: 'Mindful Maverick',
        slideHeadlines: [
          'Kept outflow crisp at ₹450',
          'Food & Dining led at 100%',
          'Six zero-spend days stacked',
          'Life OS rhythm staying steady',
          'Clean discipline across the board',
          'Share your disciplined week',
        ],
        aiTakeaway: 'You kept weekly spending to ₹450 with strong zero-spend consistency.',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <FinancePrivacyProvider>
        <WeeklyWrappedModal open={true} onOpenChange={vi.fn()} />
      </FinancePrivacyProvider>
    );

    await waitFor(() => {
      expect(screen.getByText(/Kept outflow crisp at ₹450/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Toggle Privacy Mode inside the modal
    fireEvent.click(screen.getByRole('button', { name: /Mask amounts/i }));
    expect(screen.queryByText(/₹450/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/₹••••/).length).toBeGreaterThan(0);

    // Jump to Slide 6 and verify Copy Text masks ₹ amounts
    fireEvent.click(screen.getByRole('tab', { name: /Slide 6: Share Recap/i }));
    fireEvent.click(screen.getByRole('button', { name: /Copy Text/i }));

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain('₹••••');
    expect(copied).not.toContain('450');

    // Verify localStorage cache entry exists via Storage API
    const cacheKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('habitflow:wrapped-ai:')) cacheKeys.push(k);
    }
    expect(cacheKeys).toHaveLength(1);
    expect(JSON.parse(window.localStorage.getItem(cacheKeys[0]) || '{}')).toMatchObject({
      badgeTitle: 'Mindful Maverick',
    });

    vi.unstubAllGlobals();
  });

  it('renderWrappedShareCanvas masks currency amounts when isPrivate is true', () => {
    const fillTextCalls: string[] = [];
    const mockCtx = {
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      measureText: (t: string) => ({ width: t.length * 14 }),
      fillText: (text: string) => {
        fillTextCalls.push(text);
      },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
    } as unknown as CanvasRenderingContext2D;

    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => mockCtx,
    } as unknown as HTMLCanvasElement;

    renderWrappedShareCanvas(fakeCanvas, {
      deck: {
        weekStartIso: '2026-12-21',
        weekEndIso: '2026-12-27',
        periodLabel: 'Dec 21 – Dec 27',
        txFingerprint: 'ww-test',
        hasData: true,
        slide1: {
          totalSpent: 1250,
          totalIncome: 5000,
          totalInvested: 500,
          txCount: 2,
          prevWeekSpent: 1000,
          deltaAmount: 250,
          deltaPct: 25,
          direction: 'up',
          savingsRatePct: 75,
        },
        slide2: { topCategory: null, topMerchant: null, topCategories: [] },
        slide3: { peakSpendDay: null, noSpendDaysCount: 5, noSpendDates: [], dailySpendBars: [], avgDailySpend: 250 },
        slide4: {
          junkSpendInr: 0,
          junkCount: 0,
          junkCalories: 0,
          sipInvestedInr: 500,
          sipCount: 1,
          workoutCount: 2,
          habitCompletionRatePct: 80,
          activeSavingsGoalsCount: 1,
          dominantTheme: 'balanced',
        },
        slide5: {
          personaBadge: 'Disciplined Builder',
          insights: ['Spent ₹1,250 total.'],
          watchout: null,
        },
        slide6: {
          periodLabel: 'Dec 21 – Dec 27',
          headlineMetricLabel: 'Weekly Spend',
          headlineMetricValue: 1250,
          noSpendDaysCount: 5,
          topCategoryName: 'Food',
          savingsRatePct: 75,
          personaBadge: 'Disciplined Builder',
          shareSummaryText: 'Total Spent: ₹1,250',
        },
        anonymizedNarrationPayload: {
          periodLabel: 'Dec 21 – Dec 27',
          totalSpentInr: 1250,
          prevWeekSpentInr: 1000,
          deltaPct: 25,
          totalIncomeInr: 5000,
          totalInvestedInr: 500,
          txCount: 2,
          topCategoryName: 'Food',
          topCategorySharePct: 100,
          topMerchantName: 'Swiggy',
          noSpendDaysCount: 5,
          peakSpendDayLabel: null,
          peakSpendAmountInr: 0,
          junkSpendInr: 0,
          workoutCount: 2,
          habitCompletionRatePct: 80,
          localInsights: [],
        },
      },
      aiNarration: null,
      isPrivate: true,
    });

    expect(fakeCanvas.width).toBe(1080);
    expect(fakeCanvas.height).toBe(1350);
    expect(fillTextCalls.join(' ')).toContain('₹••••');
    expect(fillTextCalls.join(' ')).not.toContain('1,250');
    expect(fillTextCalls.join(' ')).not.toContain('500');
  });

  it('preserves localPrivate and slideIndex across week-picker changes and background transaction updates, and masks Slide 5 ₹ amounts', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        badgeTitle: 'Treat Hunter',
        slideHeadlines: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6'],
        aiTakeaway: 'Your ₹450 snack spend is easy to trim next week.',
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <FinancePrivacyProvider>
        <WeeklyWrappedModal open={true} onOpenChange={vi.fn()} />
      </FinancePrivacyProvider>
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    // Toggle Privacy Mode ON locally and jump to Slide 5
    fireEvent.click(screen.getByRole('button', { name: /Mask amounts/i }));
    fireEvent.click(screen.getByRole('tab', { name: /Slide 5: Smart Insights/i }));

    expect(screen.getByText(/05 · Smart Insights & Persona/i)).toBeInTheDocument();
    expect(screen.getByText(/Your ₹•••• snack spend is easy to trim next week\./i)).toBeInTheDocument();
    expect(screen.queryByText(/₹450/)).not.toBeInTheDocument();

    // Switch week via week-picker dropdown: slideIndex (Slide 5) and localPrivate (Show amounts button) MUST persist
    const weekSelect = screen.getByLabelText('Select week') as HTMLSelectElement;
    const secondWeekValue = weekSelect.options[1]?.value;
    expect(secondWeekValue).toBeTruthy();
    fireEvent.change(weekSelect, { target: { value: secondWeekValue } });

    expect(screen.getByText(/05 · Smart Insights & Persona/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show amounts/i })).toHaveAttribute('aria-pressed', 'true');

    // Background transaction store update while open MUST NOT reset slideIndex or localPrivate
    act(() => {
      useFinanceStore.setState({
        transactions: [
          SAMPLE_TX,
          {
            ...SAMPLE_TX,
            id: 'tx_swiggy_2',
            amount: 300,
          },
        ],
      });
    });

    expect(screen.getByText(/05 · Smart Insights & Persona/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Show amounts/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/₹450/)).not.toBeInTheDocument();
    expect(screen.queryByText(/₹750/)).not.toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
