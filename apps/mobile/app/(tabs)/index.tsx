import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  CheckSquare,
  Flame,
  ListTodo,
  Plus,
  Settings,
  Target,
  Wallet,
} from 'lucide-react-native';
import { useDashboardViewModel } from '@habitflow/controllers';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { SyncStatusBadge } from '../../components/sync/SyncStatusBadge';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeDashboardScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const { userEmail, isOfflineDemo } = useMobileApp();
  const vm = useDashboardViewModel();

  const displayName = userEmail ? userEmail.split('@')[0] : isOfflineDemo ? 'Demo Explorer' : 'Friend';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={vm.sync.isSyncing}
            onRefresh={() => void vm.refreshAll()}
            tintColor={tokens.primary}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={[styles.greeting, { color: tokens.mutedForeground }]}>{getGreeting()}</Text>
            <Text style={[styles.name, { color: tokens.foreground }]} numberOfLines={1}>
              {displayName}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <SyncStatusBadge onPress={() => router.push('/sync-status')} />
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityLabel="Open Settings"
              style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            >
              <Settings size={18} color={tokens.foreground} />
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={() => router.push('/capture')}
          style={[styles.captureCta, { backgroundColor: tokens.primary }]}
        >
          <View style={styles.captureTextWrap}>
            <Text style={[styles.captureTitle, { color: tokens.primaryForeground }]}>
              10-Second Universal Capture
            </Text>
            <Text style={[styles.captureSub, { color: tokens.primaryForeground }]}>
              Log an expense, meal, workout, or task in plain English
            </Text>
          </View>
          <View style={[styles.captureIcon, { backgroundColor: 'rgba(0,0,0,0.16)' }]}>
            <Plus size={20} color={tokens.primaryForeground} strokeWidth={2.5} />
          </View>
        </Pressable>

        <View style={styles.grid}>
          <Pressable
            onPress={() => router.push('/(tabs)/habits')}
            style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <View style={styles.cardHeader}>
              <CheckSquare size={18} color={tokens.success} />
              <Text style={[styles.cardLabel, { color: tokens.mutedForeground }]}>Habits Today</Text>
            </View>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              {vm.todayHabits.completedCount}/{vm.todayHabits.totalActive}
            </Text>
            <Text style={[styles.cardSub, { color: tokens.mutedForeground }]}>
              {Math.round(vm.todayHabits.completionRate)}% complete
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/tasks')}
            style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <View style={styles.cardHeader}>
              <ListTodo size={18} color={tokens.info} />
              <Text style={[styles.cardLabel, { color: tokens.mutedForeground }]}>Open Tasks</Text>
            </View>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              {vm.taskSummary.openCount}
            </Text>
            <Text style={[styles.cardSub, { color: tokens.mutedForeground }]}>
              {vm.taskSummary.dueTodayCount} due today · {vm.taskSummary.overdueCount} overdue
            </Text>
          </Pressable>
        </View>

        {vm.modules.showFinance && vm.safeToSpend ? (
          <Pressable
            onPress={() => router.push('/(tabs)/finance')}
            style={[styles.wideCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <View style={styles.cardHeader}>
              <Wallet size={18} color={tokens.primary} />
              <Text style={[styles.cardLabel, { color: tokens.mutedForeground }]}>Safe-to-Spend Today</Text>
            </View>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              ₹{Math.round(vm.safeToSpend.safeToSpendDaily).toLocaleString()}
            </Text>
            <Text style={[styles.cardSub, { color: tokens.mutedForeground }]}>
              Monthly spent: ₹{Math.round(vm.safeToSpend.totalSpent).toLocaleString()} ·{' '}
              {vm.safeToSpend.remainingDaysInMonth}d left
            </Text>
          </Pressable>
        ) : null}

        {vm.modules.showFitness && vm.dailyFuel ? (
          <Pressable
            onPress={() => router.push('/(tabs)/fitness')}
            style={[styles.wideCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <View style={styles.cardHeader}>
              <Flame size={18} color={tokens.warning} />
              <Text style={[styles.cardLabel, { color: tokens.mutedForeground }]}>Fitness & Fuel</Text>
            </View>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              {vm.dailyFuel.caloriesConsumed} / {vm.dailyFuel.calorieTarget} kcal
            </Text>
            <Text style={[styles.cardSub, { color: tokens.mutedForeground }]}>
              Protein {Math.round(vm.dailyFuel.proteinConsumedG)}g · Water {vm.dailyFuel.waterMl}ml · Steps{' '}
              {vm.dailyFuel.steps.toLocaleString()}
            </Text>
          </Pressable>
        ) : null}

        {vm.modules.showGoals ? (
          <Pressable
            onPress={() => router.push('/goals')}
            style={[styles.wideCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          >
            <View style={styles.cardHeader}>
              <Target size={18} color={tokens.warning} />
              <Text style={[styles.cardLabel, { color: tokens.mutedForeground }]}>Focus Goals</Text>
            </View>
            <Text style={[styles.metric, { color: tokens.foreground }]}>
              {vm.focusGoals.length} active focus
            </Text>
            <Text style={[styles.cardSub, { color: tokens.mutedForeground }]}>
              {vm.milestonesCount} total milestones tracked
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  greeting: {
    fontSize: 12,
    fontWeight: '600',
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureCta: {
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  captureTextWrap: {
    flex: 1,
    gap: 3,
  },
  captureTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  captureSub: {
    fontSize: 12,
    opacity: 0.9,
  },
  captureIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    gap: 12,
  },
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  wideCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  metric: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  cardSub: {
    fontSize: 12,
  },
});
