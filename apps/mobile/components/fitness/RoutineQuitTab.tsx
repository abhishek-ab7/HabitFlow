import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Briefcase,
  CheckCircle2,
  Circle,
  Dumbbell,
  Moon,
  ShieldAlert,
  Sunrise,
  Timer,
} from 'lucide-react-native';
import { getIstIsoDate, type Habit, type HabitAnchorBlock } from '@habitflow/core';
import {
  formatPomodoroTime,
  useHabitStore,
  usePlatform,
  usePomodoroStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, SectionHeader } from '../ui';

const ANCHOR_BLOCKS: { key: HabitAnchorBlock; label: string }[] = [
  { key: 'morning', label: 'Morning Routine' },
  { key: 'work', label: 'Work Block' },
  { key: 'gym', label: 'Gym & Movement' },
  { key: 'night', label: 'Night Wind-Down' },
];

export function RoutineQuitTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);
  const getHabitStats = useHabitStore((s) => s.getHabitStats);

  const startUrgeTimer = usePomodoroStore((s) => s.startUrgeTimer);
  const isUrgeRunning = usePomodoroStore((s) => s.isRunning && s.mode === 'urge_10m');
  const timeLeft = usePomodoroStore((s) => s.timeLeft);

  const todayIso = getIstIsoDate();

  const completedSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of completions) {
      if (c.date.slice(0, 10) === todayIso && c.completed) {
        set.add(c.habitId);
      }
    }
    return set;
  }, [completions, todayIso]);

  const { quitHabits, groupedRoutines } = useMemo(() => {
    const active = habits.filter((h) => !h.archived);
    const quit: Habit[] = [];
    const groups: Record<HabitAnchorBlock, Habit[]> = {
      morning: [],
      work: [],
      gym: [],
      night: [],
    };

    for (const h of active) {
      if (h.polarity === 'quit') {
        quit.push(h);
      } else {
        const block: HabitAnchorBlock = h.anchorBlock ?? 'morning';
        groups[block].push(h);
      }
    }

    return { quitHabits: quit, groupedRoutines: groups };
  }, [habits]);

  const handleToggleHabit = async (habit: Habit) => {
    const wasDone = completedSet.has(habit.id);
    if (!wasDone) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } else {
      void Haptics.selectionAsync().catch(() => undefined);
    }
    await toggleCompletion(habit.id, todayIso);
  };

  const handleUrgeSurf = (habit?: Habit) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    startUrgeTimer(habit?.id ?? null, habit?.name ?? null);
    notifier.info(habit ? `10-Min Urge Surf · ${habit.name}` : '10-Min Urge Surf started');
  };

  const renderAnchorIcon = (block: HabitAnchorBlock) => {
    switch (block) {
      case 'morning':
        return <Sunrise size={16} color={tokens.warning} />;
      case 'work':
        return <Briefcase size={16} color={tokens.info} />;
      case 'gym':
        return <Dumbbell size={16} color={tokens.success} />;
      case 'night':
        return <Moon size={16} color={tokens.primary} />;
    }
  };

  return (
    <View style={styles.container}>
      <Card surface="hero" domain="habits" style={styles.cardGap}>
        <SectionHeader
          title="Quit Mode & Urge Surf"
          subtitle={
            isUrgeRunning
              ? `Urge Surf active · ${formatPomodoroTime(timeLeft)}`
              : 'Delay cravings for 10 minutes to break the loop'
          }
          action={
            <Button
              label={isUrgeRunning ? formatPomodoroTime(timeLeft) : '10m Urge Surf'}
              size="sm"
              variant={isUrgeRunning ? 'primary' : 'secondary'}
              leftIcon={<Timer size={14} color={isUrgeRunning ? tokens.primaryForeground : tokens.destructive} />}
              onPress={() => handleUrgeSurf()}
            />
          }
        />

        {quitHabits.length === 0 ? (
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            No quit-mode anti-habits configured yet. You can still launch a 10-Min Urge Surf anytime above.
          </Text>
        ) : (
          quitHabits.map((habit) => {
            const done = completedSet.has(habit.id);
            const stats = getHabitStats(habit.id);
            return (
              <View key={habit.id} style={[styles.quitRow, { borderTopColor: tokens.border }]}>
                <Pressable onPress={() => void handleToggleHabit(habit)} style={styles.habitMain}>
                  {done ? (
                    <CheckCircle2 size={20} color={tokens.success} />
                  ) : (
                    <ShieldAlert size={20} color={tokens.destructive} />
                  )}
                  <View style={styles.habitInfo}>
                    <Text style={[styles.habitName, { color: tokens.foreground }]} numberOfLines={1}>
                      {habit.name}
                    </Text>
                    <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                      {done ? 'Clean today' : 'Tap when clean today'} · {stats?.currentStreak ?? 0}d streak
                    </Text>
                  </View>
                </Pressable>
                <Button
                  label="Urge 10m"
                  size="sm"
                  variant="secondary"
                  onPress={() => handleUrgeSurf(habit)}
                />
              </View>
            );
          })
        )}
      </Card>

      {ANCHOR_BLOCKS.map(({ key, label }) => {
        const items = groupedRoutines[key];
        if (items.length === 0) return null;
        const doneCount = items.filter((h) => completedSet.has(h.id)).length;

        return (
          <Card key={key} surface="card" domain="habits" style={styles.cardGap}>
            <View style={styles.blockHeader}>
              <View style={styles.blockTitleRow}>
                {renderAnchorIcon(key)}
                <Text style={[styles.blockTitle, { color: tokens.foreground }]}>{label}</Text>
              </View>
              <Text style={[styles.blockCount, { color: tokens.mutedForeground }]}>
                {doneCount}/{items.length}
              </Text>
            </View>

            {items.map((habit) => {
              const done = completedSet.has(habit.id);
              const stats = getHabitStats(habit.id);
              return (
                <Pressable
                  key={habit.id}
                  onPress={() => void handleToggleHabit(habit)}
                  android_ripple={{ color: tokens.accent }}
                  style={[styles.habitRow, { borderTopColor: tokens.border }]}
                >
                  {done ? (
                    <CheckCircle2 size={20} color={tokens.success} />
                  ) : (
                    <Circle size={20} color={tokens.mutedForeground} />
                  )}
                  <View style={styles.habitInfo}>
                    <Text
                      style={[
                        styles.habitName,
                        {
                          color: done ? tokens.mutedForeground : tokens.foreground,
                          textDecorationLine: done ? 'line-through' : 'none',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {habit.name}
                    </Text>
                    <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                      {stats?.currentStreak ?? 0}d streak
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        );
      })}

      {habits.filter((h) => !h.archived).length === 0 ? (
        <Card surface="card" domain="habits">
          <EmptyState
            domain="habits"
            icon={<Sunrise size={26} color={tokens.warning} />}
            title="No routine habits yet"
            subtitle="Create habits in the Habits tab and assign anchor blocks (morning, work, gym, night)."
          />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.sm + 2 },
  blockHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  blockTitleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  blockTitle: { fontSize: 15, fontWeight: '700' },
  blockCount: { fontSize: 12, fontWeight: '700' },
  quitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
  },
  habitMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
    borderRadius: RADII.sm,
  },
  habitInfo: { flex: 1, gap: 2 },
  habitName: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12 },
});
