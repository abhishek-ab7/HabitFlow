import { getIstIsoDate } from '../date';
import { classifyTransactionDomain } from '../intelligence/insight-types';
import type {
  FinanceAccount,
  FinanceBudget,
  FinanceCategory,
  FinanceSipPlan,
  FinanceTransaction,
  Goal,
  Habit,
  HabitCompletion,
  MealLog,
  WorkoutSession,
} from '../types';
import { addDays, daysBetween, normalizeIsoDate, parseIsoDate, roundCurrency } from './credit-card-cycles';
import {
  isCountedInPersonalIncome,
  isCountedInPersonalSpend,
  isFriendPassThroughTransaction,
  isReconciliationAdjustmentTransaction,
} from './transaction-classification';

export interface WrappedWeekOption {
  weekStartIso: string;
  weekEndIso: string;
  label: string;
  txCount: number;
  totalSpent: number;
}

export interface WeeklyWrappedInput {
  weekStartIso: string;
  weekEndIso: string;
  transactions: FinanceTransaction[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  sipPlans?: FinanceSipPlan[];
  budgets?: FinanceBudget[];
  habits?: Habit[];
  habitCompletions?: HabitCompletion[];
  mealLogs?: MealLog[];
  workoutSessions?: WorkoutSession[];
  goals?: Goal[];
  todayIso?: string;
}

export interface WeeklyWrappedSlide1Spend {
  totalSpent: number;
  totalIncome: number;
  totalInvested: number;
  txCount: number;
  prevWeekSpent: number;
  deltaAmount: number;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'flat';
  savingsRatePct: number;
}

export interface WeeklyWrappedSlide2TopDriver {
  topCategory: {
    id: string;
    name: string;
    slug: string;
    color: string;
    amount: number;
    sharePct: number;
  } | null;
  topMerchant: { name: string; amount: number; txCount: number } | null;
  topCategories: Array<{ name: string; amount: number; sharePct: number; color: string }>;
}

export interface WeeklyWrappedSlide3Rhythm {
  peakSpendDay: { date: string; dayLabel: string; amount: number } | null;
  noSpendDaysCount: number;
  noSpendDates: string[];
  dailySpendBars: Array<{
    date: string;
    dayShort: string;
    amount: number;
    isPeak: boolean;
    isNoSpend: boolean;
  }>;
  avgDailySpend: number;
}

export interface WeeklyWrappedSlide4LifeOsPulse {
  junkSpendInr: number;
  junkCount: number;
  junkCalories: number;
  sipInvestedInr: number;
  sipCount: number;
  workoutCount: number;
  habitCompletionRatePct: number | null;
  activeSavingsGoalsCount: number;
  dominantTheme: 'junk_alert' | 'sip_momentum' | 'habit_streak' | 'balanced';
}

export interface WeeklyWrappedSlide5Insights {
  personaBadge: string;
  insights: string[];
  watchout: string | null;
}

export interface WeeklyWrappedSlide6ShareCard {
  periodLabel: string;
  headlineMetricLabel: string;
  headlineMetricValue: number;
  noSpendDaysCount: number;
  topCategoryName: string;
  savingsRatePct: number;
  personaBadge: string;
  shareSummaryText: string;
}

export interface WeeklyWrappedDeck {
  weekStartIso: string;
  weekEndIso: string;
  periodLabel: string;
  txFingerprint: string;
  hasData: boolean;
  slide1: WeeklyWrappedSlide1Spend;
  slide2: WeeklyWrappedSlide2TopDriver;
  slide3: WeeklyWrappedSlide3Rhythm;
  slide4: WeeklyWrappedSlide4LifeOsPulse;
  slide5: WeeklyWrappedSlide5Insights;
  slide6: WeeklyWrappedSlide6ShareCard;
  anonymizedNarrationPayload: {
    periodLabel: string;
    totalSpentInr: number;
    prevWeekSpentInr: number;
    deltaPct: number | null;
    totalIncomeInr: number;
    totalInvestedInr: number;
    txCount: number;
    topCategoryName: string | null;
    topCategorySharePct: number;
    topMerchantName: string | null;
    noSpendDaysCount: number;
    peakSpendDayLabel: string | null;
    peakSpendAmountInr: number;
    junkSpendInr: number;
    workoutCount: number;
    habitCompletionRatePct: number | null;
    localInsights: string[];
  };
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getUtcDayOfWeek(isoDate: string): number {
  const { year, month, day } = parseIsoDate(isoDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function getMondayOfWeek(isoDate: string): string {
  const utcDay = getUtcDayOfWeek(isoDate);
  const daysSinceMonday = (utcDay + 6) % 7;
  return addDays(isoDate, -daysSinceMonday);
}

function formatMonthDay(isoDate: string): string {
  const { month, day } = parseIsoDate(isoDate);
  const m = SHORT_MONTHS[month - 1] ?? 'Jan';
  return `${m} ${day}`;
}

function formatPeriodRange(weekStartIso: string, weekEndIso: string): string {
  return `${formatMonthDay(weekStartIso)} – ${formatMonthDay(weekEndIso)}`;
}

function isCountedInWrappedActivity(tx: FinanceTransaction): boolean {
  if (tx.deletedAt) return false;
  if (isCountedInPersonalSpend(tx) || isCountedInPersonalIncome(tx)) return true;
  if (
    tx.type === 'investment' &&
    !isFriendPassThroughTransaction(tx) &&
    !isReconciliationAdjustmentTransaction(tx)
  ) {
    return true;
  }
  return false;
}

export function getAvailableWrappedWeeks(
  transactions: FinanceTransaction[],
  todayIso?: string,
  count: number = 8
): WrappedWeekOption[] {
  const normalizedToday = normalizeIsoDate(todayIso || getIstIsoDate()) || getIstIsoDate();
  const currentMonday = getMondayOfWeek(normalizedToday);
  const safeCount = Math.max(1, Math.min(52, Math.trunc(count || 8)));
  const activeTxs = (transactions ?? []).filter(isCountedInWrappedActivity);

  const options: WrappedWeekOption[] = [];
  for (let i = 0; i < safeCount; i++) {
    const weekStartIso = addDays(currentMonday, -7 * i);
    const weekEndIso = addDays(weekStartIso, 6);
    const weekTxs = activeTxs.filter((tx) => {
      const d = normalizeIsoDate(tx.date);
      return d >= weekStartIso && d <= weekEndIso;
    });
    const totalSpent = roundCurrency(
      weekTxs.filter(isCountedInPersonalSpend).reduce((sum, tx) => sum + Math.max(0, Number(tx.amount) || 0), 0)
    );
    options.push({
      weekStartIso,
      weekEndIso,
      label: i === 0 ? 'This Week' : formatPeriodRange(weekStartIso, weekEndIso),
      txCount: weekTxs.length,
      totalSpent,
    });
  }
  return options;
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function computeDeckFingerprint(params: {
  weekStartIso: string;
  weekEndIso: string;
  weekTxs: FinanceTransaction[];
  workoutCount: number;
  habitCompletionsCount: number;
  junkCalories: number;
}): string {
  const txSig = [...params.weekTxs]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((tx) => `${tx.id}:${tx.amount}:${tx.type}:${normalizeIsoDate(tx.date)}:${tx.categoryId}`)
    .join(',');
  const payload = [
    params.weekStartIso,
    params.weekEndIso,
    String(params.weekTxs.length),
    txSig,
    String(params.workoutCount),
    String(params.habitCompletionsCount),
    String(params.junkCalories),
  ].join('|');
  return `ww-${fnv1aHex(payload)}-${fnv1aHex(payload.split('').reverse().join(''))}`;
}

function buildSlide1(
  weekTxs: FinanceTransaction[],
  prevWeekTxs: FinanceTransaction[]
): {
  slide1: WeeklyWrappedSlide1Spend;
  spendTxs: FinanceTransaction[];
  investmentTxs: FinanceTransaction[];
} {
  const spendTxs = weekTxs.filter(isCountedInPersonalSpend);
  const incomeTxs = weekTxs.filter(isCountedInPersonalIncome);
  const investmentTxs = weekTxs.filter(
    (tx) =>
      tx.type === 'investment' &&
      !isFriendPassThroughTransaction(tx) &&
      !isReconciliationAdjustmentTransaction(tx)
  );

  const totalSpent = roundCurrency(spendTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0));
  const totalIncome = roundCurrency(incomeTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0));
  const totalInvested = roundCurrency(
    investmentTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0)
  );
  const prevWeekSpent = roundCurrency(
    prevWeekTxs
      .filter(isCountedInPersonalSpend)
      .reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0)
  );

  const deltaAmount = roundCurrency(totalSpent - prevWeekSpent);
  const deltaPct =
    prevWeekSpent > 0 ? Math.round(((totalSpent - prevWeekSpent) / prevWeekSpent) * 100) : null;
  const direction: WeeklyWrappedSlide1Spend['direction'] =
    deltaAmount > 0 ? 'up' : deltaAmount < 0 ? 'down' : 'flat';
  const savingsRatePct =
    totalIncome > 0
      ? Math.max(0, Math.min(100, Math.round(((totalIncome - totalSpent) / totalIncome) * 100)))
      : 0;

  return {
    slide1: {
      totalSpent,
      totalIncome,
      totalInvested,
      txCount: spendTxs.length + incomeTxs.length + investmentTxs.length,
      prevWeekSpent,
      deltaAmount,
      deltaPct,
      direction,
      savingsRatePct,
    },
    spendTxs,
    investmentTxs,
  };
}

function buildSlide2(
  spendTxs: FinanceTransaction[],
  catMap: Map<string, FinanceCategory>,
  totalSpent: number
): WeeklyWrappedSlide2TopDriver {
  const catTotals = new Map<string, number>();
  const merchantTotals = new Map<string, { name: string; amount: number; txCount: number }>();

  for (const tx of spendTxs) {
    const amt = Math.max(0, Number(tx.amount) || 0);
    const catKey = tx.categoryId || 'uncategorized';
    catTotals.set(catKey, roundCurrency((catTotals.get(catKey) ?? 0) + amt));

    const displayMerchant = (tx.merchantName || tx.title || 'Expense').trim() || 'Expense';
    const mKey = displayMerchant.toLowerCase();
    const existing = merchantTotals.get(mKey);
    if (existing) {
      existing.amount = roundCurrency(existing.amount + amt);
      existing.txCount += 1;
    } else {
      merchantTotals.set(mKey, { name: displayMerchant, amount: amt, txCount: 1 });
    }
  }

  const rankedCategories = Array.from(catTotals.entries())
    .map(([id, amount]) => {
      const cat = catMap.get(id);
      return {
        id,
        name: cat?.name ?? 'Other',
        slug: cat?.slug ?? 'other',
        color: cat?.color ?? '#64748b',
        amount,
        sharePct: totalSpent > 0 ? Math.round((amount / totalSpent) * 100) : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const rankedMerchants = Array.from(merchantTotals.values()).sort((a, b) => b.amount - a.amount);

  return {
    topCategory: rankedCategories[0] ?? null,
    topMerchant: rankedMerchants[0] ?? null,
    topCategories: rankedCategories.slice(0, 4).map(({ name, amount, sharePct, color }) => ({
      name,
      amount,
      sharePct,
      color,
    })),
  };
}

function buildSlide3(
  weekStartIso: string,
  weekEndIso: string,
  todayIso: string,
  spendTxs: FinanceTransaction[],
  totalSpent: number
): WeeklyWrappedSlide3Rhythm {
  const dailyMap = new Map<string, number>();
  for (const tx of spendTxs) {
    const d = normalizeIsoDate(tx.date);
    dailyMap.set(d, roundCurrency((dailyMap.get(d) ?? 0) + Math.max(0, Number(tx.amount) || 0)));
  }

  const effectiveCutoff = weekEndIso < todayIso ? weekEndIso : todayIso;
  const days: Array<{ date: string; dayShort: string; dayFull: string; amount: number; elapsed: boolean }> = [];
  let maxAmount = 0;

  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStartIso, i);
    const utcDay = getUtcDayOfWeek(date);
    const amount = dailyMap.get(date) ?? 0;
    const elapsed = date <= effectiveCutoff;
    if (elapsed && amount > maxAmount) maxAmount = amount;
    days.push({
      date,
      dayShort: SHORT_DAYS[utcDay],
      dayFull: FULL_DAYS[utcDay],
      amount,
      elapsed,
    });
  }

  let peakSpendDay: WeeklyWrappedSlide3Rhythm['peakSpendDay'] = null;
  if (maxAmount > 0) {
    const peak = days.find((d) => d.elapsed && d.amount === maxAmount);
    if (peak) {
      peakSpendDay = {
        date: peak.date,
        dayLabel: `${peak.dayFull} (${formatMonthDay(peak.date)})`,
        amount: peak.amount,
      };
    }
  }

  const noSpendDates = days.filter((d) => d.elapsed && d.amount === 0).map((d) => d.date);
  const elapsedCount = Math.max(1, Math.min(7, daysBetween(weekStartIso, effectiveCutoff) + 1));

  return {
    peakSpendDay,
    noSpendDaysCount: noSpendDates.length,
    noSpendDates,
    dailySpendBars: days.map((d) => ({
      date: d.date,
      dayShort: d.dayShort,
      amount: d.amount,
      isPeak: peakSpendDay !== null && d.date === peakSpendDay.date,
      isNoSpend: d.elapsed && d.amount === 0,
    })),
    avgDailySpend: effectiveCutoff >= weekStartIso ? Math.round(totalSpent / elapsedCount) : 0,
  };
}

function buildSlide4(params: {
  weekStartIso: string;
  weekEndIso: string;
  todayIso: string;
  spendTxs: FinanceTransaction[];
  investmentTxs: FinanceTransaction[];
  catMap: Map<string, FinanceCategory>;
  mealLogs: MealLog[];
  workoutSessions: WorkoutSession[];
  habits: Habit[];
  habitCompletions: HabitCompletion[];
  goals: Goal[];
}): { slide4: WeeklyWrappedSlide4LifeOsPulse; weekHabitCompletionsCount: number } {
  const {
    weekStartIso,
    weekEndIso,
    todayIso,
    spendTxs,
    investmentTxs,
    catMap,
    mealLogs,
    workoutSessions,
    habits,
    habitCompletions,
    goals,
  } = params;

  const junkTxs = spendTxs.filter((tx) => classifyTransactionDomain(tx, catMap).isJunkTx);
  const junkSpendInr = roundCurrency(
    junkTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0)
  );
  const junkCount = junkTxs.length;

  const weekJunkMeals = mealLogs.filter((m) => {
    if (m.deletedAt || !m.isJunk) return false;
    const d = normalizeIsoDate(m.date);
    return d >= weekStartIso && d <= weekEndIso;
  });
  const junkCalories = Math.round(
    weekJunkMeals.reduce((s, m) => s + Math.max(0, Number(m.calories) || 0), 0)
  );

  const sipInvestedInr = roundCurrency(
    investmentTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0)
  );
  const sipCount = investmentTxs.length;

  const workoutCount = workoutSessions.filter((w) => {
    if (w.deletedAt) return false;
    const d = normalizeIsoDate(w.date);
    return d >= weekStartIso && d <= weekEndIso;
  }).length;

  const activeHabits = habits.filter((h) => !h.archived);
  const activeHabitIds = new Set(activeHabits.map((h) => h.id));
  const effectiveCutoff = weekEndIso < todayIso ? weekEndIso : todayIso;

  const countableCompletions = habitCompletions.filter((c) => {
    if (!activeHabitIds.has(c.habitId)) return false;
    const d = normalizeIsoDate(c.date);
    return d >= weekStartIso && d <= effectiveCutoff && c.completed && c.status !== 'frozen';
  });

  let habitCompletionRatePct: number | null = null;
  if (activeHabits.length > 0 && effectiveCutoff >= weekStartIso) {
    const elapsedDays = Math.max(1, Math.min(7, daysBetween(weekStartIso, effectiveCutoff) + 1));
    const totalExpected = activeHabits.reduce((sum, h) => {
      const target = Math.min(7, Math.max(1, h.targetDaysPerWeek ?? 7));
      return sum + Math.max(1, Math.round((target / 7) * elapsedDays));
    }, 0);
    habitCompletionRatePct =
      totalExpected > 0
        ? Math.min(100, Math.round((countableCompletions.length / totalExpected) * 100))
        : 0;
  }

  const activeSavingsGoalsCount = goals.filter(
    (g) =>
      !g.archived &&
      g.status !== 'completed' &&
      g.areaOfLife === 'finance' &&
      g.financialLink?.type === 'savings_target'
  ).length;

  const totalSpent = spendTxs.reduce((s, t) => s + Math.max(0, Number(t.amount) || 0), 0);
  let dominantTheme: WeeklyWrappedSlide4LifeOsPulse['dominantTheme'] = 'balanced';
  if (junkSpendInr >= 1000 || (totalSpent > 0 && junkSpendInr / totalSpent >= 0.25)) {
    dominantTheme = 'junk_alert';
  } else if (sipInvestedInr > 0) {
    dominantTheme = 'sip_momentum';
  } else if ((habitCompletionRatePct !== null && habitCompletionRatePct >= 70) || workoutCount >= 3) {
    dominantTheme = 'habit_streak';
  }

  return {
    slide4: {
      junkSpendInr,
      junkCount,
      junkCalories,
      sipInvestedInr,
      sipCount,
      workoutCount,
      habitCompletionRatePct,
      activeSavingsGoalsCount,
      dominantTheme,
    },
    weekHabitCompletionsCount: countableCompletions.length,
  };
}

function buildSlide5And6(params: {
  periodLabel: string;
  slide1: WeeklyWrappedSlide1Spend;
  slide2: WeeklyWrappedSlide2TopDriver;
  slide3: WeeklyWrappedSlide3Rhythm;
  slide4: WeeklyWrappedSlide4LifeOsPulse;
}): { slide5: WeeklyWrappedSlide5Insights; slide6: WeeklyWrappedSlide6ShareCard } {
  const { periodLabel, slide1, slide2, slide3, slide4 } = params;

  let personaBadge = 'Balanced Tracker';
  if (slide1.txCount === 0) {
    personaBadge = 'Quiet Week';
  } else if (slide4.sipInvestedInr > 0 && slide3.noSpendDaysCount >= 2) {
    personaBadge = 'Disciplined Builder';
  } else if (slide4.sipInvestedInr >= slide1.totalSpent && slide4.sipInvestedInr > 0) {
    personaBadge = 'Wealth Compounder';
  } else if (slide4.junkSpendInr >= 1000) {
    personaBadge = 'Treat Hunter';
  } else if (slide3.noSpendDaysCount >= 3) {
    personaBadge = 'Mindful Spender';
  } else if (slide1.deltaPct !== null && slide1.deltaPct <= -15) {
    personaBadge = 'Spend Optimizer';
  }

  const insights: string[] = [];
  if (slide1.deltaPct !== null) {
    const absPct = Math.abs(slide1.deltaPct);
    if (slide1.direction === 'down') {
      insights.push(`You cut spending by ${absPct}% (₹${Math.abs(slide1.deltaAmount).toLocaleString('en-IN')}) vs last week.`);
    } else if (slide1.direction === 'up') {
      insights.push(`Spending rose ${absPct}% (+₹${slide1.deltaAmount.toLocaleString('en-IN')}) compared to last week.`);
    } else {
      insights.push('Your weekly spend held steady right in line with last week.');
    }
  } else if (slide1.totalSpent > 0) {
    insights.push(`Logged ₹${slide1.totalSpent.toLocaleString('en-IN')} across ${slide1.txCount} transactions this week.`);
  }

  if (slide2.topCategory) {
    insights.push(
      `${slide2.topCategory.name} led your outflow at ${slide2.topCategory.sharePct}% of total spend.`
    );
  }

  if (slide3.noSpendDaysCount > 0) {
    const dayWord = slide3.noSpendDaysCount === 1 ? 'day' : 'days';
    insights.push(`You stacked ${slide3.noSpendDaysCount} zero-spend ${dayWord} this week.`);
  }

  if (slide4.sipInvestedInr > 0) {
    insights.push(`Invested ₹${slide4.sipInvestedInr.toLocaleString('en-IN')} toward long-term compounding.`);
  } else if (slide4.workoutCount > 0) {
    insights.push(`Completed ${slide4.workoutCount} workout${slide4.workoutCount === 1 ? '' : 's'} alongside your budget tracking.`);
  }

  if (insights.length === 0) {
    insights.push('Log expenses or import SMS to unlock personalized weekly patterns.');
  }

  let watchout: string | null = null;
  if (slide4.junkSpendInr >= 1000) {
    watchout = `Junk & fast-food orders hit ₹${slide4.junkSpendInr.toLocaleString('en-IN')} this week.`;
  } else if (slide1.deltaPct !== null && slide1.deltaPct >= 25) {
    watchout = `Weekly spend jumped ${slide1.deltaPct}% above last week's pace.`;
  }

  const topCategoryName = slide2.topCategory?.name ?? 'None';
  const shareSummaryText = [
    `HabitFlow Weekly Wrapped (${periodLabel})`,
    `Badge: ${personaBadge}`,
    `Total Spent: ₹${slide1.totalSpent.toLocaleString('en-IN')}`,
    `No-Spend Days: ${slide3.noSpendDaysCount}/7`,
    `Top Category: ${topCategoryName}`,
    slide4.sipInvestedInr > 0 ? `Invested: ₹${slide4.sipInvestedInr.toLocaleString('en-IN')}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    slide5: {
      personaBadge,
      insights: insights.slice(0, 4),
      watchout,
    },
    slide6: {
      periodLabel,
      headlineMetricLabel: 'Weekly Spend',
      headlineMetricValue: slide1.totalSpent,
      noSpendDaysCount: slide3.noSpendDaysCount,
      topCategoryName,
      savingsRatePct: slide1.savingsRatePct,
      personaBadge,
      shareSummaryText,
    },
  };
}

export function buildWeeklyWrappedDeck(input: WeeklyWrappedInput): WeeklyWrappedDeck {
  const weekStartIso = normalizeIsoDate(input.weekStartIso);
  const weekEndIso = normalizeIsoDate(input.weekEndIso);
  const todayIso = normalizeIsoDate(input.todayIso || getIstIsoDate()) || getIstIsoDate();
  const prevStartIso = addDays(weekStartIso, -7);
  const prevEndIso = addDays(weekEndIso, -7);
  const periodLabel = formatPeriodRange(weekStartIso, weekEndIso);

  const activeTxs = (input.transactions ?? []).filter((tx) => !tx.deletedAt);
  const weekTxs = activeTxs.filter((tx) => {
    const d = normalizeIsoDate(tx.date);
    return d >= weekStartIso && d <= weekEndIso;
  });
  const prevWeekTxs = activeTxs.filter((tx) => {
    const d = normalizeIsoDate(tx.date);
    return d >= prevStartIso && d <= prevEndIso;
  });

  const activeCategories = (input.categories ?? []).filter((c) => !c.deletedAt && !c.archived);
  const catMap = new Map<string, FinanceCategory>(activeCategories.map((c) => [c.id, c]));

  const { slide1, spendTxs, investmentTxs } = buildSlide1(weekTxs, prevWeekTxs);
  const slide2 = buildSlide2(spendTxs, catMap, slide1.totalSpent);
  const slide3 = buildSlide3(weekStartIso, weekEndIso, todayIso, spendTxs, slide1.totalSpent);
  const { slide4, weekHabitCompletionsCount } = buildSlide4({
    weekStartIso,
    weekEndIso,
    todayIso,
    spendTxs,
    investmentTxs,
    catMap,
    mealLogs: input.mealLogs ?? [],
    workoutSessions: input.workoutSessions ?? [],
    habits: input.habits ?? [],
    habitCompletions: input.habitCompletions ?? [],
    goals: input.goals ?? [],
  });

  const { slide5, slide6 } = buildSlide5And6({
    periodLabel,
    slide1,
    slide2,
    slide3,
    slide4,
  });

  const txFingerprint = computeDeckFingerprint({
    weekStartIso,
    weekEndIso,
    weekTxs,
    workoutCount: slide4.workoutCount,
    habitCompletionsCount: weekHabitCompletionsCount,
    junkCalories: slide4.junkCalories,
  });

  return {
    weekStartIso,
    weekEndIso,
    periodLabel,
    txFingerprint,
    hasData: slide1.txCount > 0 || slide4.workoutCount > 0 || weekHabitCompletionsCount > 0,
    slide1,
    slide2,
    slide3,
    slide4,
    slide5,
    slide6,
    anonymizedNarrationPayload: {
      periodLabel,
      totalSpentInr: slide1.totalSpent,
      prevWeekSpentInr: slide1.prevWeekSpent,
      deltaPct: slide1.deltaPct,
      totalIncomeInr: slide1.totalIncome,
      totalInvestedInr: slide1.totalInvested,
      txCount: slide1.txCount,
      topCategoryName: slide2.topCategory?.name ?? null,
      topCategorySharePct: slide2.topCategory?.sharePct ?? 0,
      topMerchantName: slide2.topMerchant?.name ?? null,
      noSpendDaysCount: slide3.noSpendDaysCount,
      peakSpendDayLabel: slide3.peakSpendDay?.dayLabel ?? null,
      peakSpendAmountInr: slide3.peakSpendDay?.amount ?? 0,
      junkSpendInr: slide4.junkSpendInr,
      workoutCount: slide4.workoutCount,
      habitCompletionRatePct: slide4.habitCompletionRatePct,
      localInsights: slide5.insights,
    },
  };
}
