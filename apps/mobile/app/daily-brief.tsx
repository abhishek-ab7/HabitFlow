import { WorkoutReview } from '../components/fitness/WorkoutReview';
import { PersonalMemoryCard } from '../components/settings/PersonalMemoryCard';
import { PaymentReview } from '../components/finance/PaymentReview';
import { executeBillMarkPaidAction } from '../services/notification-actions';
import { useMobileApp } from '../services/bootstrap';
import { useFinanceAccess } from '../components/security/BiometricFinanceGate';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Check, Moon, Sun, Trash2 } from 'lucide-react-native';
import { getIstIsoDate, type MoodType } from '@habitflow/core';
import {
  getControllersRuntime,
  useFinanceOverviewController,
  useFinanceStore,
  useHabitStore,
  useMoodStore,
  usePlatform,
  usePomodoroStore,
  useTaskStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { AmbientCanvas, Button, Card, Chip, EmptyState, ScreenHeader, SectionHeader } from '../components/ui';
import {
  buildEveningBriefSnapshot,
  buildMorningBriefSnapshot,
} from '../services/daily-brief-service';

const MOODS: Array<{ id: MoodType; label: string }> = [
  { id: 'happy', label: '😄 Great' },
  { id: 'calm', label: '😌 Calm' },
  { id: 'neutral', label: '😐 Okay' },
  { id: 'stressed', label: '😤 Low' },
];

export default function DailyBriefScreen(): React.JSX.Element {
  const { mode: paramMode } = useLocalSearchParams<{ mode?: string }>();
  const defaultMode = paramMode === 'evening' || (paramMode !== 'morning' && new Date().getHours() >= 16) ? 'evening' : 'morning';
  const [mode, setMode] = useState<'morning' | 'evening'>(defaultMode);

  const { tokens } = useAppTheme();
  const { notifier, sensory } = usePlatform();
  const { canViewDetails } = useFinanceAccess();
  const { userId } = useMobileApp();
  const todayIso = getIstIsoDate();
  const monthKey = todayIso.slice(0, 7);

  const finOverview = useFinanceOverviewController(todayIso, true);
  const bills = useFinanceStore((s) => s.financeRecurringBills);
  const emis = useFinanceStore((s) => s.emiTrackers);
  const transactions = useFinanceStore((s) => s.transactions);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);

  const tasks = useTaskStore((s) => s.tasks);
  const toggleTask = useTaskStore((s) => s.toggleTask);
  const startTimer = usePomodoroStore((s) => s.startTimer);

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);

  const moods = useMoodStore((s) => s.moodLogs);
  const setMood = useMoodStore((s) => s.setMood);

  const morning = useMemo(
    () => buildMorningBriefSnapshot({ todayIso, bills, emis, tasks }),
    [todayIso, bills, emis, tasks]
  );

  const evening = useMemo(
    () => buildEveningBriefSnapshot({ todayIso, transactions, habits, completions, moods }),
    [todayIso, transactions, habits, completions, moods]
  );

  return (
    <AmbientCanvas domain="ai">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader
          title="Daily Brief"
          domain="ai"
          subtitle={mode === 'morning' ? 'Morning Plan · Safe-Spend & Top 3 MITs' : 'Evening 30-Sec Wrap-Up'}
          showBack
        />

      <View style={styles.switchRow}>
        <Chip
          label="Morning Plan"
          selected={mode === 'morning'}
          icon={<Sun size={14} color={mode === 'morning' ? tokens.primaryForeground : tokens.warning} />}
          onPress={() => setMode('morning')}
        />
        <Chip
          label="Evening Wrap-Up"
          selected={mode === 'evening'}
          icon={<Moon size={14} color={mode === 'evening' ? tokens.primaryForeground : tokens.primary} />}
          onPress={() => setMode('evening')}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {userId && <WorkoutReview key={'workout-' + userId} owner={userId} />}
        {userId && <PersonalMemoryCard key={userId} owner={userId} reviewOnly />}
        {canViewDetails && userId && <PaymentReview key={'payment-' + userId} owner={userId} />}
        {mode === 'morning' ? (
          <>
            {canViewDetails && <>
            <Card surface="hero" domain="finance" style={styles.card}>
              <SectionHeader title="Safe-to-Spend Today" subtitle={`${finOverview.safeToSpend.remainingDaysInMonth}d left in ${monthKey}`} />
              <Text style={[styles.heroAmount, { color: tokens.foreground }]}>
                ₹{Math.round(finOverview.safeToSpend.safeToSpendDaily).toLocaleString('en-IN')}
              </Text>
              <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                Spent ₹{Math.round(finOverview.safeToSpend.totalSpent).toLocaleString('en-IN')} of ₹{Math.round(finOverview.safeToSpend.monthlyBudget).toLocaleString('en-IN')}
              </Text>
            </Card>

            <Card surface="card" domain="finance" style={styles.card}>
              <SectionHeader title="Due Within 3 Days" subtitle={`${morning.dueBills.length + morning.dueEmis.length} upcoming`} />
              {morning.dueBills.length === 0 && morning.dueEmis.length === 0 ? (
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>No bills or EMIs due in the next 3 days.</Text>
              ) : (
                <>
                  {morning.dueBills.map((b) => (
                    <View key={b.id} style={styles.row}>
                      <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>{b.name} · ₹{b.amount}</Text>
                      <Button
                        label="Mark Paid"
                        size="sm"
                        variant="secondary"
                        onPress={() => {
                          if (!canViewDetails) return;
                          void executeBillMarkPaidAction({
                            db: getControllersRuntime().db, userId, alertId: b.id, billId: b.id,
                            title: b.name, amount: b.amount, accountId: b.accountId,
                            todayIso, dueDate: b.nextDueDate ?? todayIso,
                          }).then(({ created }) => {
                            if (created) notifier.success('Bill payment recorded');
                          }).catch(() => notifier.error('Could not record the bill payment'));
                        }}
                      />
                    </View>
                  ))}
                  {morning.dueEmis.map((e) => (
                    <View key={e.id} style={styles.row}>
                      <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>{e.loanName} · ₹{e.emiAmount}</Text>
                    </View>
                  ))}
                </>
              )}
            </Card>

            </>}
            <Card surface="card" domain="tasks" style={styles.card}>
              <SectionHeader title="Top 3 MITs" subtitle="Highest-leverage tasks today" />
              {morning.topMits.length === 0 ? (
                <EmptyState icon={<Check size={22} color={tokens.success} />} title="Inbox clear" subtitle="No pending tasks right now." />
              ) : (
                morning.topMits.map((t) => (
                  <View key={t.id} style={styles.row}>
                    <Pressable onPress={() => void toggleTask(t.id)} style={styles.flex1}>
                      <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>☐ {t.title}</Text>
                    </Pressable>
                    <Button
                      label="Focus"
                      size="sm"
                      variant="secondary"
                      onPress={() => startTimer(t.id, t.title)}
                    />
                  </View>
                ))
              )}
            </Card>
          </>
        ) : (
          <>
            {canViewDetails && <Card surface="card" domain="finance" style={styles.card}>
              <SectionHeader title="Pending Expense Review" subtitle={`${evening.pendingReviewTxs.length} unreviewed`} />
              {evening.pendingReviewTxs.length === 0 ? (
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>All SMS/UPI/Widget transactions reviewed.</Text>
              ) : (
                evening.pendingReviewTxs.map((tx) => (
                  <View key={tx.id} style={styles.row}>
                    <View style={styles.flex1}>
                      <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>{tx.title}</Text>
                      <Text style={[styles.meta, { color: tokens.mutedForeground }]}>₹{tx.amount} · {tx.date}</Text>
                    </View>
                    <Button label="Approve" size="sm" onPress={() => void updateTransaction(tx.id, { needsReview: false })} />
                    <Pressable onPress={() => void deleteTransaction(tx.id)} hitSlop={8}>
                      <Trash2 size={16} color={tokens.destructive} />
                    </Pressable>
                  </View>
                ))
              )}
            </Card>}

            <Card surface="card" domain="habits" style={styles.card}>
              <SectionHeader title="Remaining Habits Today" subtitle={`${evening.remainingHabits.length} left`} />
              {evening.remainingHabits.length === 0 ? (
                <Text style={[styles.meta, { color: tokens.success }]}>All habits completed for today!</Text>
              ) : (
                evening.remainingHabits.map((h) => (
                  <View key={h.id} style={styles.row}>
                    <Text style={[styles.rowTitle, { color: tokens.foreground }]} numberOfLines={1}>
                      {h.icon ? `${h.icon} ` : ''}{h.name}
                    </Text>
                    <Button
                      label="Done"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        sensory.trigger('complete');
                        void toggleCompletion(h.id, todayIso);
                      }}
                    />
                  </View>
                ))
              )}
            </Card>

            <Card surface="card" domain="habits" style={styles.card}>
              <SectionHeader title="Quick Mood Check-In" subtitle={evening.hasMoodToday ? 'Logged today ✓' : '1 tap to finish your day'} />
              <View style={styles.moodRow}>
                {MOODS.map((m) => (
                  <Chip
                    key={m.id}
                    label={m.label}
                    onPress={() => {
                      void setMood(m.id, todayIso);
                      notifier.success('Mood logged');
                    }}
                  />
                ))}
              </View>
            </Card>
          </>
        )}
      </ScrollView>
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  switchRow: { flexDirection: 'row', gap: 10, paddingHorizontal: SPACING.pagePadding, paddingBottom: 8 },
  content: { padding: SPACING.pagePadding, gap: SPACING.md, paddingBottom: 36 },
  card: { gap: SPACING.sm + 2 },
  heroAmount: { fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  rowTitle: { fontSize: 14, fontWeight: '700', flex: 1 },
  flex1: { flex: 1 },
  moodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, borderRadius: RADII.lg },
});
