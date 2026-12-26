import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  PiggyBank,
  Share2,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react-native';
import type { WeeklyWrappedNarrationOutput } from '@habitflow/ai-contracts';
import {
  buildWeeklyWrappedDeck,
  getAvailableWrappedWeeks,
  getIstIsoDate,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import {
  getControllersRuntime,
  hasControllersRuntime,
  useFinanceStore,
  useFitnessStore,
  useGoalStore,
  useHabitStore,
  usePlatform,
  useUserSettingsStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip } from '../ui';
import { formatInr } from './finance-format';
import { useFinancePrivacy } from './shared/FinancePrivacyContext';

export interface WeeklyWrappedSheetProps {
  visible: boolean;
  onClose: () => void;
}

const SLIDE_COUNT = 6;
const WRAPPED_CACHE_PREFIX = 'habitflow:wrapped-ai:';

const fallbackStore = new Map<string, string>();
const fallbackKv: KeyValueStorageAdapter = {
  getItem: (key) => fallbackStore.get(key) ?? null,
  setItem: (key, value) => {
    fallbackStore.set(key, value);
  },
  removeItem: (key) => {
    fallbackStore.delete(key);
  },
};

function resolveKvAdapter(): KeyValueStorageAdapter {
  return hasControllersRuntime() ? getControllersRuntime().kv : fallbackKv;
}

export function maskWrappedText(text: string, masked: boolean): string {
  if (!masked) return text;
  return text.replace(/₹\s?[\d,]+(?:\.\d+)?/g, '₹••••');
}

function MaskedAmount({
  value,
  masked,
  prefix = '',
  suffix = '',
  style,
}: {
  value: number;
  masked: boolean;
  prefix?: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
}): React.JSX.Element {
  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {masked ? '₹••••' : `${prefix}${formatInr(value)}${suffix}`}
    </Text>
  );
}

const SLIDE_TITLES = [
  'Weekly Spend & Pace',
  'Top Category & Merchant',
  'Spend Rhythm',
  'Life OS Pulse',
  'Smart Insights',
  'Shareable Recap',
];

export function WeeklyWrappedSheet({
  visible,
  onClose,
}: WeeklyWrappedSheetProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens } = useAppTheme();
  const { api } = usePlatform();
  const { isPrivate } = useFinancePrivacy();
  const todayIso = getIstIsoDate();

  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const budgets = useFinanceStore((s) => s.budgets);
  const goals = useGoalStore((s) => s.goals);
  const habits = useHabitStore((s) => s.habits);
  const habitCompletions = useHabitStore((s) => s.completions);
  const mealLogs = useFitnessStore((s) => s.mealLogs);
  const workoutSessions = useFitnessStore((s) => s.workoutSessions);

  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [localMask, setLocalMask] = useState<boolean | null>(null);
  const [narration, setNarration] = useState<WeeklyWrappedNarrationOutput | null>(null);
  const aiFadeAnim = useRef(new Animated.Value(0)).current;

  const masked = localMask ?? isPrivate;

  const availableWeeks = useMemo(
    () => getAvailableWrappedWeeks(transactions, todayIso, 8),
    [transactions, todayIso]
  );

  const activeWeek = availableWeeks[selectedWeekIndex] ?? availableWeeks[0];

  const deck = useMemo(
    () =>
      buildWeeklyWrappedDeck({
        weekStartIso: activeWeek.weekStartIso,
        weekEndIso: activeWeek.weekEndIso,
        transactions,
        categories,
        accounts,
        sipPlans,
        budgets,
        habits,
        habitCompletions,
        mealLogs,
        workoutSessions,
        goals,
        todayIso,
      }),
    [
      activeWeek.weekStartIso,
      activeWeek.weekEndIso,
      transactions,
      categories,
      accounts,
      sipPlans,
      budgets,
      habits,
      habitCompletions,
      mealLogs,
      workoutSessions,
      goals,
      todayIso,
    ]
  );

  useEffect(() => {
    if (!visible) return;
    setSlideIndex(0);
    setSelectedWeekIndex(0);
    setLocalMask(null);

    const visibility = useUserSettingsStore.getState().getModuleVisibility();
    if (visibility.showFitness && useFitnessStore.getState().workoutSessions.length === 0) {
      void useFitnessStore.getState().loadFitness().catch(() => undefined);
    }
    if (useHabitStore.getState().habits.length === 0) {
      void useHabitStore.getState().loadHabits().catch(() => undefined);
    }
    if (visibility.showGoals && useGoalStore.getState().goals.length === 0) {
      void useGoalStore.getState().loadGoals().catch(() => undefined);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const kv = resolveKvAdapter();
    const cacheKey = `${WRAPPED_CACHE_PREFIX}${deck.txFingerprint}`;
    const controller = new AbortController();

    setNarration(null);
    aiFadeAnim.setValue(0);

    void (async () => {
      try {
        const cachedRaw = await Promise.resolve(kv.getItem(cacheKey));
        if (!active) return;

        if (typeof cachedRaw === 'string' && cachedRaw.trim()) {
          try {
            const parsed = JSON.parse(cachedRaw) as WeeklyWrappedNarrationOutput;
            if (parsed?.badgeTitle && Array.isArray(parsed.slideHeadlines) && parsed.aiTakeaway) {
              setNarration(parsed);
              aiFadeAnim.setValue(1);
              return;
            }
          } catch {
            // Ignore corrupt cache entry and re-fetch if online
          }
        }

        if (!deck.hasData) return;

        const net = await NetInfo.fetch();
        const isOnline = net.isConnected !== false && net.isInternetReachable !== false;
        if (!isOnline || !active) return;

        const result = await api.getWeeklyWrappedNarration(
          {
            ...deck.anonymizedNarrationPayload,
            txFingerprint: deck.txFingerprint,
          },
          { signal: controller.signal, timeoutMs: 12_000 }
        );

        if (!active) return;
        await Promise.resolve(kv.setItem(cacheKey, JSON.stringify(result)));
        setNarration(result);
        Animated.timing(aiFadeAnim, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }).start();
      } catch {
        // Offline / 503 / timeout: silently omit AI commentary; instant local stats remain intact.
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [visible, deck.txFingerprint, deck.hasData, deck.anonymizedNarrationPayload, api, aiFadeAnim]);

  const goToSlide = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, nextIdx));
    setSlideIndex(clamped);
    void Haptics.selectionAsync().catch(() => undefined);
  }, []);

  const handleNext = useCallback(() => {
    if (slideIndex < SLIDE_COUNT - 1) {
      goToSlide(slideIndex + 1);
    } else {
      onClose();
    }
  }, [slideIndex, goToSlide, onClose]);

  const handlePrev = useCallback(() => {
    if (slideIndex > 0) {
      goToSlide(slideIndex - 1);
    }
  }, [slideIndex, goToSlide]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 22 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4,
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dx < -45) {
            handleNext();
          } else if (gesture.dx > 45) {
            handlePrev();
          }
        },
      }),
    [handleNext, handlePrev]
  );

  const handleShareRecap = async () => {
    const badge = narration?.badgeTitle || deck.slide6.personaBadge;
    const message = masked
      ? [
          `HabitFlow Weekly Wrapped (${deck.slide6.periodLabel})`,
          `Badge: ${badge}`,
          `Total Spent: ₹••••`,
          `No-Spend Days: ${deck.slide6.noSpendDaysCount}/7`,
          `Top Category: ${deck.slide6.topCategoryName}`,
          `Savings Rate: ${deck.slide6.savingsRatePct}%`,
        ].join('\n')
      : [
          `HabitFlow Weekly Wrapped (${deck.slide6.periodLabel})`,
          `Badge: ${badge}`,
          `Total Spent: ${formatInr(deck.slide6.headlineMetricValue)}`,
          `No-Spend Days: ${deck.slide6.noSpendDaysCount}/7`,
          `Top Category: ${deck.slide6.topCategoryName}`,
          deck.slide4.sipInvestedInr > 0
            ? `Invested: ${formatInr(deck.slide4.sipInvestedInr)}`
            : null,
          narration?.aiTakeaway ? `\n"${narration.aiTakeaway}"` : null,
        ]
          .filter(Boolean)
          .join('\n');

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    await Share.share({
      title: `HabitFlow Weekly Wrapped · ${deck.periodLabel}`,
      message,
    }).catch(() => undefined);
  };

  const rawHeadline = narration?.slideHeadlines?.[slideIndex] ?? null;
  const activeHeadline = rawHeadline ? maskWrappedText(rawHeadline, masked) : null;
  const displayBadge = maskWrappedText(
    narration?.badgeTitle || deck.slide5.personaBadge,
    masked
  );
  const maxDailySpend = useMemo(
    () => Math.max(1, ...deck.slide3.dailySpendBars.map((b) => b.amount)),
    [deck.slide3.dailySpendBars]
  );

  const renderSlideBody = () => {
    switch (slideIndex) {
      case 0: {
        const s1 = deck.slide1;
        const deltaColor =
          s1.direction === 'down'
            ? tokens.success
            : s1.direction === 'up'
              ? tokens.destructive
              : tokens.mutedForeground;

        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              01 · SPEND &amp; CASHFLOW
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Your weekly pulse at a glance'}
            </Text>

            <Card surface="hero" domain="finance" style={styles.heroStatCard}>
              <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Total Spent</Text>
              <MaskedAmount
                value={s1.totalSpent}
                masked={masked}
                style={[styles.heroNumber, { color: tokens.foreground }]}
              />

              <View style={styles.deltaBadgeRow}>
                {s1.direction === 'down' ? (
                  <ArrowDownRight size={15} color={deltaColor} />
                ) : s1.direction === 'up' ? (
                  <ArrowUpRight size={15} color={deltaColor} />
                ) : null}
                <Text style={[styles.deltaLabel, { color: deltaColor }]}>
                  {s1.deltaPct !== null
                    ? `${s1.deltaPct > 0 ? '+' : ''}${s1.deltaPct}% vs last week`
                    : `${s1.txCount} transaction${s1.txCount === 1 ? '' : 's'} logged`}
                </Text>
              </View>
            </Card>

            <View style={styles.gridTwo}>
              <Card style={styles.miniCard}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Income</Text>
                <MaskedAmount
                  value={s1.totalIncome}
                  masked={masked}
                  style={[styles.miniNumber, { color: tokens.success }]}
                />
              </Card>
              <Card style={styles.miniCard}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>Invested</Text>
                <MaskedAmount
                  value={s1.totalInvested}
                  masked={masked}
                  style={[styles.miniNumber, { color: tokens.info }]}
                />
              </Card>
            </View>

            <Card style={styles.miniCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Weekly Savings Rate
                </Text>
                <Text style={[styles.miniNumber, { color: tokens.primary }]}>
                  {s1.savingsRatePct}%
                </Text>
              </View>
            </Card>
          </View>
        );
      }

      case 1: {
        const s2 = deck.slide2;
        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              02 · TOP DRIVERS
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Where your rupees flowed'}
            </Text>

            {s2.topCategory ? (
              <Card surface="hero" domain="finance" style={styles.heroStatCard}>
                <View style={styles.rowBetween}>
                  <View style={styles.catTitleRow}>
                    <View
                      style={[styles.catDot, { backgroundColor: s2.topCategory.color }]}
                    />
                    <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                      Top Category · {s2.topCategory.sharePct}% share
                    </Text>
                  </View>
                </View>
                <Text style={[styles.catHeroName, { color: tokens.foreground }]}>
                  {s2.topCategory.name}
                </Text>
                <MaskedAmount
                  value={s2.topCategory.amount}
                  masked={masked}
                  style={[styles.heroNumber, { color: tokens.foreground }]}
                />
              </Card>
            ) : (
              <Card style={styles.miniCard}>
                <Text style={[styles.emptyCopy, { color: tokens.mutedForeground }]}>
                  No spend categories recorded for this week yet.
                </Text>
              </Card>
            )}

            {s2.topMerchant ? (
              <Card style={styles.miniCard}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Top Merchant ({s2.topMerchant.txCount} tx)
                </Text>
                <View style={styles.rowBetween}>
                  <Text style={[styles.merchantName, { color: tokens.foreground }]}>
                    {s2.topMerchant.name}
                  </Text>
                  <MaskedAmount
                    value={s2.topMerchant.amount}
                    masked={masked}
                    style={[styles.miniNumber, { color: tokens.foreground }]}
                  />
                </View>
              </Card>
            ) : null}

            {s2.topCategories.length > 0 ? (
              <Card style={styles.breakdownCard}>
                {s2.topCategories.map((cat) => (
                  <View key={cat.name} style={styles.breakdownRow}>
                    <View style={styles.rowBetween}>
                      <View style={styles.catTitleRow}>
                        <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                        <Text style={[styles.breakdownName, { color: tokens.foreground }]}>
                          {cat.name}
                        </Text>
                      </View>
                      <Text style={[styles.breakdownPct, { color: tokens.mutedForeground }]}>
                        {cat.sharePct}% ·{' '}
                        <MaskedAmount value={cat.amount} masked={masked} />
                      </Text>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: tokens.muted }]}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${Math.max(4, cat.sharePct)}%`, backgroundColor: cat.color },
                        ]}
                      />
                    </View>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        );
      }

      case 2: {
        const s3 = deck.slide3;
        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              03 · SPEND RHYTHM
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Peak days & zero-spend streaks'}
            </Text>

            <View style={styles.gridTwo}>
              <Card surface="hero" domain="finance" style={styles.miniCard}>
                <View style={styles.catTitleRow}>
                  <Flame size={14} color={tokens.success} />
                  <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                    No-Spend Days
                  </Text>
                </View>
                <Text style={[styles.bigStatNumber, { color: tokens.success }]}>
                  {s3.noSpendDaysCount} / 7
                </Text>
              </Card>

              <Card style={styles.miniCard}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Daily Avg
                </Text>
                <MaskedAmount
                  value={s3.avgDailySpend}
                  masked={masked}
                  style={[styles.bigStatNumber, { color: tokens.foreground }]}
                />
              </Card>
            </View>

            <Card style={styles.chartCard}>
              <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                Daily Outflow Pattern
              </Text>
              <View style={styles.barsContainer}>
                {s3.dailySpendBars.map((bar) => {
                  const pct = bar.amount > 0 ? Math.max(10, Math.round((bar.amount / maxDailySpend) * 100)) : 4;
                  const fillColor = bar.isPeak
                    ? tokens.destructive
                    : bar.isNoSpend
                      ? tokens.success
                      : tokens.primary;
                  return (
                    <View key={bar.date} style={styles.barColumn}>
                      <View style={styles.barSlot}>
                        <View
                          style={[
                            styles.barRect,
                            {
                              height: `${pct}%`,
                              backgroundColor: bar.isNoSpend ? `${fillColor}55` : fillColor,
                            },
                          ]}
                        />
                      </View>
                      <Text
                        style={[
                          styles.barDayLabel,
                          {
                            color: bar.isPeak
                              ? tokens.destructive
                              : bar.isNoSpend
                                ? tokens.success
                                : tokens.mutedForeground,
                            fontWeight: bar.isPeak || bar.isNoSpend ? '700' : '500',
                          },
                        ]}
                      >
                        {bar.dayShort}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>

            {s3.peakSpendDay ? (
              <Card style={styles.miniCard}>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Peak Spend Day
                </Text>
                <View style={styles.rowBetween}>
                  <Text style={[styles.merchantName, { color: tokens.foreground }]}>
                    {s3.peakSpendDay.dayLabel}
                  </Text>
                  <MaskedAmount
                    value={s3.peakSpendDay.amount}
                    masked={masked}
                    style={[styles.miniNumber, { color: tokens.destructive }]}
                  />
                </View>
              </Card>
            ) : null}
          </View>
        );
      }

      case 3: {
        const s4 = deck.slide4;
        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              04 · LIFE OS PULSE
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Money, habits & fitness together'}
            </Text>

            <View style={styles.gridTwo}>
              <Card style={styles.pulseCell}>
                <TrendingUp size={16} color={tokens.info} />
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  SIP / Invested
                </Text>
                <MaskedAmount
                  value={s4.sipInvestedInr}
                  masked={masked}
                  style={[styles.miniNumber, { color: tokens.info }]}
                />
                <Text style={[styles.cellHint, { color: tokens.mutedForeground }]}>
                  {s4.sipCount} contribution{s4.sipCount === 1 ? '' : 's'}
                </Text>
              </Card>

              <Card style={styles.pulseCell}>
                <Flame size={16} color={tokens.warning} />
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Junk &amp; Fast Food
                </Text>
                <MaskedAmount
                  value={s4.junkSpendInr}
                  masked={masked}
                  style={[styles.miniNumber, { color: tokens.warning }]}
                />
                <Text style={[styles.cellHint, { color: tokens.mutedForeground }]}>
                  {s4.junkCount} order{s4.junkCount === 1 ? '' : 's'}
                  {s4.junkCalories > 0 ? ` · ${s4.junkCalories} kcal` : ''}
                </Text>
              </Card>

              <Card style={styles.pulseCell}>
                <Dumbbell size={16} color={tokens.success} />
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Workouts &amp; Habits
                </Text>
                <Text style={[styles.miniNumber, { color: tokens.foreground }]}>
                  {s4.workoutCount} workout{s4.workoutCount === 1 ? '' : 's'}
                </Text>
                <Text style={[styles.cellHint, { color: tokens.mutedForeground }]}>
                  {s4.habitCompletionRatePct !== null
                    ? `${s4.habitCompletionRatePct}% habit completion`
                    : 'Habits synced'}
                </Text>
              </Card>

              <Card style={styles.pulseCell}>
                <PiggyBank size={16} color={tokens.primary} />
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  Savings Goals
                </Text>
                <Text style={[styles.miniNumber, { color: tokens.foreground }]}>
                  {s4.activeSavingsGoalsCount} active
                </Text>
                <Text style={[styles.cellHint, { color: tokens.mutedForeground }]}>
                  Targets in progress
                </Text>
              </Card>
            </View>
          </View>
        );
      }

      case 4: {
        const s5 = deck.slide5;
        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              05 · SMART INSIGHTS
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Your weekly persona & takeaways'}
            </Text>

            <Card surface="hero" domain="finance" style={styles.personaCard}>
              <View style={styles.catTitleRow}>
                <Award size={18} color={tokens.primary} />
                <Text style={[styles.statLabel, { color: tokens.primary }]}>WEEKLY BADGE</Text>
              </View>
              <Text style={[styles.personaBigTitle, { color: tokens.foreground }]}>
                {displayBadge}
              </Text>
            </Card>

            {narration?.aiTakeaway ? (
              <Animated.View style={{ opacity: aiFadeAnim }}>
                <Card
                  domain="ai"
                  style={[styles.aiBox, { borderColor: `${tokens.primary}55` }]}
                >
                  <View style={styles.catTitleRow}>
                    <Sparkles size={14} color={tokens.primary} />
                    <Text style={[styles.statLabel, { color: tokens.primary }]}>
                      GEMINI COACH TAKEAWAY
                    </Text>
                  </View>
                  <Text style={[styles.insightLine, { color: tokens.foreground }]}>
                    {maskWrappedText(narration.aiTakeaway, masked)}
                  </Text>
                </Card>
              </Animated.View>
            ) : null}

            <Card style={styles.insightsCard}>
              {s5.insights.map((line, i) => (
                <View key={i} style={styles.bulletRow}>
                  <View style={[styles.bulletDot, { backgroundColor: tokens.primary }]} />
                  <Text style={[styles.insightLine, { color: tokens.foreground }]}>
                    {maskWrappedText(line, masked)}
                  </Text>
                </View>
              ))}
            </Card>

            {s5.watchout ? (
              <Card
                style={[
                  styles.watchoutCard,
                  { backgroundColor: `${tokens.warning}16`, borderColor: `${tokens.warning}44` },
                ]}
              >
                <Text style={[styles.watchoutLabel, { color: tokens.warning }]}>WATCHOUT</Text>
                <Text style={[styles.insightLine, { color: tokens.foreground }]}>
                  {maskWrappedText(s5.watchout, masked)}
                </Text>
              </Card>
            ) : null}
          </View>
        );
      }

      default: {
        const s6 = deck.slide6;
        return (
          <View style={styles.slideBody}>
            <Text style={[styles.slideOverline, { color: tokens.primary }]}>
              06 · SHAREABLE RECAP
            </Text>
            <Text style={[styles.slideBigHeading, { color: tokens.foreground }]}>
              {activeHeadline ?? 'Ready to share your week'}
            </Text>

            <Card surface="hero" domain="finance" style={styles.shareCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.shareBrand, { color: tokens.primary }]}>
                  HABITFLOW WRAPPED
                </Text>
                <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                  {s6.periodLabel}
                </Text>
              </View>

              <Text style={[styles.shareBadge, { color: tokens.foreground }]}>
                {displayBadge}
              </Text>

              <View style={[styles.shareDivider, { backgroundColor: tokens.border }]} />

              <View style={styles.gridTwo}>
                <View style={styles.shareStat}>
                  <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                    {s6.headlineMetricLabel}
                  </Text>
                  <MaskedAmount
                    value={s6.headlineMetricValue}
                    masked={masked}
                    style={[styles.miniNumber, { color: tokens.foreground }]}
                  />
                </View>
                <View style={styles.shareStat}>
                  <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                    No-Spend Days
                  </Text>
                  <Text style={[styles.miniNumber, { color: tokens.success }]}>
                    {s6.noSpendDaysCount} / 7
                  </Text>
                </View>
                <View style={styles.shareStat}>
                  <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                    Top Category
                  </Text>
                  <Text
                    style={[styles.miniNumber, { color: tokens.foreground }]}
                    numberOfLines={1}
                  >
                    {s6.topCategoryName}
                  </Text>
                </View>
                <View style={styles.shareStat}>
                  <Text style={[styles.statLabel, { color: tokens.mutedForeground }]}>
                    Savings Rate
                  </Text>
                  <Text style={[styles.miniNumber, { color: tokens.primary }]}>
                    {s6.savingsRatePct}%
                  </Text>
                </View>
              </View>
            </Card>

            <Button
              label={masked ? 'Share Masked Summary' : 'Share Weekly Recap'}
              onPress={() => void handleShareRecap()}
              leftIcon={<Share2 size={16} color={tokens.primaryForeground} />}
              fullWidth
            />
          </View>
        );
      }
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: tokens.background,
            paddingTop: Math.max(insets.top, 16) + 4,
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        {/* Story progress segments */}
        <View style={styles.progressBarRow}>
          {Array.from({ length: SLIDE_COUNT }).map((_, idx) => (
            <Pressable
              key={idx}
              onPress={() => goToSlide(idx)}
              style={styles.segmentHit}
              accessibilityLabel={`Go to slide ${idx + 1}: ${SLIDE_TITLES[idx]}`}
            >
              <View
                style={[
                  styles.segmentTrack,
                  {
                    backgroundColor:
                      idx <= slideIndex ? tokens.primary : `${tokens.mutedForeground}35`,
                  },
                ]}
              />
            </Pressable>
          ))}
        </View>

        {/* Top controls */}
        <View style={styles.headerRow}>
          <View style={styles.headerTitleCol}>
            <Text style={[styles.headerTitle, { color: tokens.foreground }]}>
              Weekly Wrapped
            </Text>
            <Text style={[styles.headerSub, { color: tokens.mutedForeground }]}>
              {deck.periodLabel} · Slide {slideIndex + 1}/{SLIDE_COUNT}
            </Text>
          </View>

          <View style={styles.headerBtns}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                setLocalMask((prev) => !(prev ?? isPrivate));
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={masked ? 'Show amounts' : 'Mask amounts'}
              style={[
                styles.circleBtn,
                { backgroundColor: tokens.card, borderColor: tokens.border },
              ]}
            >
              {masked ? (
                <EyeOff size={16} color={tokens.foreground} />
              ) : (
                <Eye size={16} color={tokens.mutedForeground} />
              )}
            </Pressable>

            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close Weekly Wrapped"
              style={[
                styles.circleBtn,
                { backgroundColor: tokens.card, borderColor: tokens.border },
              ]}
            >
              <X size={16} color={tokens.foreground} />
            </Pressable>
          </View>
        </View>

        {/* Past 8 weeks picker */}
        <View style={styles.weekPickerWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.weekPickerRow}
          >
            {availableWeeks.map((week, idx) => (
              <Chip
                key={week.weekStartIso}
                label={week.label}
                selected={idx === selectedWeekIndex}
                onPress={() => {
                  setSelectedWeekIndex(idx);
                  void Haptics.selectionAsync().catch(() => undefined);
                }}
              />
            ))}
          </ScrollView>
        </View>

        {/* Swipeable + tappable slide canvas */}
        <View style={styles.deckArea} {...panResponder.panHandlers}>
          <ScrollView
            contentContainerStyle={styles.slideScroll}
            showsVerticalScrollIndicator={false}
          >
            {renderSlideBody()}
          </ScrollView>

          {/* Left/Right edge tap zones for story-style stepping */}
          <Pressable
            onPress={handlePrev}
            accessibilityLabel="Previous slide"
            style={styles.leftTapZone}
          />
          <Pressable
            onPress={handleNext}
            accessibilityLabel="Next slide"
            style={styles.rightTapZone}
          />
        </View>

        {/* Bottom navigation */}
        <View style={[styles.footerNav, { borderTopColor: tokens.border }]}>
          <Button
            label="Prev"
            variant="secondary"
            size="sm"
            disabled={slideIndex === 0}
            leftIcon={<ChevronLeft size={15} color={tokens.foreground} />}
            onPress={handlePrev}
          />
          <Text style={[styles.footerTitle, { color: tokens.mutedForeground }]} numberOfLines={1}>
            {SLIDE_TITLES[slideIndex]}
          </Text>
          <Button
            label={slideIndex === SLIDE_COUNT - 1 ? 'Done' : 'Next'}
            variant="primary"
            size="sm"
            rightIcon={
              slideIndex < SLIDE_COUNT - 1 ? (
                <ChevronRight size={15} color={tokens.primaryForeground} />
              ) : undefined
            }
            onPress={handleNext}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  progressBarRow: {
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: SPACING.pagePadding,
    paddingBottom: SPACING.sm,
  },
  segmentHit: { flex: 1, paddingVertical: 4 },
  segmentTrack: { height: 3, borderRadius: RADII.full },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.pagePadding,
    paddingBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  headerTitleCol: { flex: 1, gap: 1 },
  headerTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  headerSub: { fontSize: 12 },
  headerBtns: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circleBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekPickerWrap: { paddingBottom: SPACING.sm },
  weekPickerRow: {
    paddingHorizontal: SPACING.pagePadding,
    gap: 8,
  },
  deckArea: {
    flex: 1,
    position: 'relative',
  },
  slideScroll: {
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  leftTapZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 28,
  },
  rightTapZone: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 28,
  },
  slideBody: { gap: SPACING.md },
  slideOverline: { fontSize: 11, fontWeight: '800', letterSpacing: 0.9 },
  slideBigHeading: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4, lineHeight: 28 },
  heroStatCard: { gap: 6 },
  statLabel: { fontSize: 12, fontWeight: '600' },
  heroNumber: { fontSize: 34, fontWeight: '800', letterSpacing: -0.9 },
  deltaBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  deltaLabel: { fontSize: 13, fontWeight: '700' },
  gridTwo: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  miniCard: { flex: 1, minWidth: '46%', gap: 4 },
  miniNumber: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  catTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  catDot: { width: 9, height: 9, borderRadius: 5 },
  catHeroName: { fontSize: 20, fontWeight: '700' },
  merchantName: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  emptyCopy: { fontSize: 13, lineHeight: 19 },
  breakdownCard: { gap: SPACING.sm },
  breakdownRow: { gap: 5 },
  breakdownName: { fontSize: 13, fontWeight: '600' },
  breakdownPct: { fontSize: 12, fontWeight: '600' },
  barTrack: { height: 6, borderRadius: RADII.full, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: RADII.full },
  bigStatNumber: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  chartCard: { gap: SPACING.md },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 124,
    gap: 8,
    paddingTop: 8,
  },
  barColumn: { flex: 1, alignItems: 'center', gap: 6, height: '100%' },
  barSlot: { flex: 1, width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  barRect: { width: '74%', borderRadius: 6, minHeight: 4 },
  barDayLabel: { fontSize: 11 },
  pulseCell: { width: '48%', gap: 4 },
  cellHint: { fontSize: 11 },
  personaCard: { gap: 6 },
  personaBigTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  aiBox: { gap: 6 },
  insightsCard: { gap: SPACING.sm },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  insightLine: { fontSize: 13, lineHeight: 20, flex: 1 },
  watchoutCard: { gap: 4, borderWidth: 1 },
  watchoutLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  shareCard: { gap: SPACING.md },
  shareBrand: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  shareBadge: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  shareDivider: { height: StyleSheet.hairlineWidth },
  shareStat: { width: '47%', gap: 2 },
  footerNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: SPACING.sm,
  },
  footerTitle: { fontSize: 12, fontWeight: '600', flex: 1, textAlign: 'center' },
});
