import { useFinanceAccess } from '../../components/security/BiometricFinanceGate';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, Flame, Moon, Sun, Target } from 'lucide-react-native';
import { useDashboardViewModel, useHabitStore, usePlatform, useUserSettingsStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { resolveProfileDisplayName } from '../../components/settings/account-profile-helpers';
import { AmbientCanvas, Card } from '../../components/ui';
import { QuickThemeSheet } from '../../components/theme/QuickThemeSheet';
import {
  AiCoachCard,
  FinanceOverviewCard,
  MomentumHero,
  MoodCheckInCard,
  TodayHabitsCard,
  TodayTasksCard,
} from '../../components/dashboard';

export default function HomeDashboardScreen(): React.JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens, material, domainAccents } = useAppTheme();
  const { userEmail, isOfflineDemo, triggerSync } = useMobileApp();
  const { sensory } = usePlatform();
  const vm = useDashboardViewModel();

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const getHabitStats = useHabitStore((s) => s.getHabitStats);
  const userSettings = useUserSettingsStore((s) => s.settings);

  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [quickThemeOpen, setQuickThemeOpen] = useState(false);

  const displayName = resolveProfileDisplayName({
    settingsUserName: userSettings?.userName,
    userEmail,
    isOfflineDemo,
  });

  const activeStreak = useMemo(() => {
    let best = 0;
    for (const h of habits) {
      if (h.archived) continue;
      const stats = getHabitStats(h.id);
      if (stats && stats.currentStreak > best) {
        best = stats.currentStreak;
      }
    }
    return best;
  }, [habits, completions, getHabitStats]);

  const activeHabitNames = useMemo(
    () => habits.filter((h) => !h.archived).map((h) => h.name),
    [habits]
  );

  const handleRefresh = useCallback(async () => {
    sensory.trigger('tap');
    setIsManualRefreshing(true);
    try {
      await triggerSync();
    } finally {
      setIsManualRefreshing(false);
    }
  }, [sensory, triggerSync]);

  const isEveningBrief = new Date().getHours() >= 16;

  const openDailyBrief = useCallback(() => {
    sensory.trigger('tap');
    router.push('/daily-brief');
  }, [sensory, router]);

  const { canViewDetails, canViewHomeSummary, canViewBudgetProgress, canQuickExpense } = useFinanceAccess();
  return (
    <AmbientCanvas>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + (material.floatingTabBar ? 92 : 84) },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isManualRefreshing || vm.sync.isSyncing}
              onRefresh={() => void handleRefresh()}
              colors={[tokens.primary]}
              progressBackgroundColor={tokens.card}
            />
          }
        >
          <MomentumHero
            displayName={displayName}
            completedHabits={vm.todayHabits.completedCount}
            totalHabits={vm.todayHabits.totalActive}
            completionRate={vm.todayHabits.completionRate}
            activeStreak={activeStreak}
            onPressSyncStatus={() => router.push('/sync-status')}
            onPressQuickTheme={() => setQuickThemeOpen(true)}
            onPressSettings={() => router.push('/settings')}
          />

          <Pressable
            onPress={openDailyBrief}
            accessibilityRole="button"
            accessibilityLabel="Open Daily Brief"
            android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
            style={({ pressed }) => [
              styles.captureBanner,
              {
                borderRadius: material.radii.card,
                backgroundColor: tokens.primary,
                opacity: pressed ? 0.92 : 1,
              },
            ]}
          >
            {material.specular.enabled ? (
              <View
                pointerEvents="none"
                style={[styles.captureRim, { backgroundColor: 'rgba(255,255,255,0.28)' }]}
              />
            ) : null}
            <View style={styles.captureTextWrap}>
              <View style={styles.captureTitleRow}>
                {isEveningBrief ? (
                  <Moon size={15} color={tokens.primaryForeground} />
                ) : (
                  <Sun size={15} color={tokens.primaryForeground} />
                )}
                <Text style={[styles.captureTitle, { color: tokens.primaryForeground }]}>
                  Daily Brief · {isEveningBrief ? 'Evening Wrap-Up' : 'Morning Plan'}
                </Text>
              </View>
              <Text style={[styles.captureSub, { color: tokens.primaryForeground }]}>
                {isEveningBrief
                  ? '30-sec wrap-up, today’s spend & remaining habits'
                  : 'Safe-to-spend today, due bills & Top 3 MITs'}
              </Text>
            </View>
            <View
              style={[
                styles.captureIcon,
                { borderRadius: material.radii.button === 9999 ? 9999 : RADII.lg },
              ]}
            >
              <ChevronRight size={20} color={tokens.primaryForeground} strokeWidth={2.6} />
            </View>
          </Pressable>

          <MoodCheckInCard todayIso={vm.todayIso} />

          <TodayHabitsCard todayIso={vm.todayIso} />

          {vm.modules.showTasks ? <TodayTasksCard todayIso={vm.todayIso} /> : null}

          {canViewHomeSummary ? (
            <FinanceOverviewCard
              todayIso={vm.todayIso}
              summaryOnly={!canViewDetails}
              showBudgetProgress={canViewBudgetProgress}
              allowQuickExpense={canQuickExpense}
            />
          ) : null}

          <AiCoachCard
            todayIso={vm.todayIso}
            displayName={displayName}
            unfinishedTasksCount={vm.taskSummary.openCount}
            habitNames={activeHabitNames}
          />

          {vm.modules.showFitness && vm.dailyFuel ? (
            <Card
              surface="metric"
              domain="fitness"
              onPress={() => router.push('/(tabs)/fitness')}
              style={styles.compactCard}
            >
              <View style={styles.compactHeader}>
                <Flame size={16} color={domainAccents.fitness} />
                <Text style={[styles.compactLabel, { color: tokens.mutedForeground }]}>
                  Fitness &amp; Fuel Today
                </Text>
              </View>
              <Text style={[styles.compactMetric, { color: tokens.foreground }]}>
                {vm.dailyFuel.caloriesConsumed} / {vm.dailyFuel.calorieTarget} kcal
              </Text>
              <Text style={[styles.compactSub, { color: tokens.mutedForeground }]}>
                Protein {Math.round(vm.dailyFuel.proteinConsumedG)}g · Water {vm.dailyFuel.waterMl}ml
                · Steps {vm.dailyFuel.steps.toLocaleString('en-IN')}
              </Text>
            </Card>
          ) : null}

          {vm.modules.showGoals ? (
            <Card
              surface="metric"
              domain="goals"
              onPress={() => router.push('/goals')}
              style={styles.compactCard}
            >
              <View style={styles.compactHeader}>
                <Target size={16} color={domainAccents.goals} />
                <Text style={[styles.compactLabel, { color: tokens.mutedForeground }]}>
                  Focus Goals
                </Text>
              </View>
              <Text style={[styles.compactMetric, { color: tokens.foreground }]}>
                {vm.focusGoals.length} active focus
              </Text>
              <Text style={[styles.compactSub, { color: tokens.mutedForeground }]}>
                {vm.milestonesCount} milestones tracked
              </Text>
            </Card>
          ) : null}
        </ScrollView>

        <QuickThemeSheet
          visible={quickThemeOpen}
          onClose={() => setQuickThemeOpen(false)}
        />
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: SPACING.pagePadding,
    gap: SPACING.md + 2,
  },
  captureBanner: {
    padding: SPACING.cardPadding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    overflow: 'hidden',
    position: 'relative',
  },
  captureRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  captureTextWrap: {
    flex: 1,
    gap: 4,
  },
  captureTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  captureTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  captureSub: {
    fontSize: 12,
    opacity: 0.92,
  },
  captureIcon: {
    width: 38,
    height: 38,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactCard: {
    gap: 6,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  compactLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  compactMetric: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  compactSub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
