import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Flame, Mic, Plus, Settings, Target } from 'lucide-react-native';
import { useDashboardViewModel, useHabitStore, usePlatform, useUserSettingsStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { resolveProfileDisplayName } from '../../components/settings/account-profile-helpers';
import { Card, ScreenHeader } from '../../components/ui';
import { useFinanceVault } from '../../components/security/FinanceVaultProvider';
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
  const { tokens } = useAppTheme();
  const { userEmail, isOfflineDemo, triggerSync } = useMobileApp();
  const { sensory } = usePlatform();
  const vm = useDashboardViewModel();
  const { canViewFinance } = useFinanceVault();

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const getHabitStats = useHabitStore((s) => s.getHabitStats);
  const userSettings = useUserSettingsStore((s) => s.settings);

  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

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

  const openCapture = useCallback(() => {
    sensory.trigger('tap');
    router.push('/capture');
  }, [sensory, router]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScreenHeader
        title="Today"
        subtitle={displayName}
        rightAction={
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
            android_ripple={{ color: tokens.accent }}
            style={[styles.settingsButton, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <Settings size={22} color={tokens.foreground} />
          </Pressable>
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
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
        <TodayHabitsCard todayIso={vm.todayIso} />
        {vm.modules.showTasks ? <TodayTasksCard todayIso={vm.todayIso} /> : null}

        <Pressable
          onPress={openCapture}
          accessibilityRole="button"
          accessibilityLabel="Open quick capture"
          android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
          style={({ pressed }) => [
            styles.captureBanner,
            { backgroundColor: tokens.primary, opacity: pressed ? 0.92 : 1 },
          ]}
        >
          <View style={styles.captureTextWrap}>
            <View style={styles.captureTitleRow}>
              <Mic size={15} color={tokens.primaryForeground} />
              <Text style={[styles.captureTitle, { color: tokens.primaryForeground }]}>
                10-Second Voice &amp; Text Capture
              </Text>
            </View>
            <Text style={[styles.captureSub, { color: tokens.primaryForeground }]}>
              Log an expense, meal, workout, or task.
            </Text>
          </View>
          <View style={styles.captureIcon}>
            <Plus size={20} color={tokens.primaryForeground} strokeWidth={2.6} />
          </View>
        </Pressable>

        <MoodCheckInCard todayIso={vm.todayIso} />

        <MomentumHero
          completedHabits={vm.todayHabits.completedCount}
          totalHabits={vm.todayHabits.totalActive}
          completionRate={vm.todayHabits.completionRate}
          activeStreak={activeStreak}
          onPressSyncStatus={() => router.push('/sync-status')}
        />

        {vm.modules.showFinance && canViewFinance ? <FinanceOverviewCard todayIso={vm.todayIso} /> : null}

        <AiCoachCard
          todayIso={vm.todayIso}
          displayName={displayName}
          unfinishedTasksCount={vm.taskSummary.openCount}
          habitNames={activeHabitNames}
        />

        {vm.modules.showFitness && vm.dailyFuel ? (
          <Card onPress={() => router.push('/(tabs)/fitness')} style={styles.compactCard}>
            <View style={styles.compactHeader}>
              <Flame size={16} color={tokens.warning} />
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
          <Card onPress={() => router.push('/goals')} style={styles.compactCard}>
            <View style={styles.compactHeader}>
              <Target size={16} color={tokens.info} />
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  content: {
    padding: SPACING.pagePadding,
    paddingBottom: SPACING['2xl'],
    gap: SPACING.lg,
  },
  settingsButton: {
    width: 48,
    height: 48,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  captureBanner: {
    borderRadius: RADII.xl,
    padding: SPACING.cardPadding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    overflow: 'hidden',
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
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
  },
  captureSub: {
    fontSize: 13,
  },
  captureIcon: {
    width: 38,
    height: 38,
    borderRadius: RADII.lg,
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
