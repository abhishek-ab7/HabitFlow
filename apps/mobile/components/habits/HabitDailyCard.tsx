import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Check,
  Coffee,
  Flame,
  Minus,
  MoreHorizontal,
  Plus,
  ShieldAlert,
  Snowflake,
} from 'lucide-react-native';
import {
  calculateCurrentStreak,
  type Habit,
  type HabitCompletion,
} from '@habitflow/core';
import {
  useHabitStore,
  usePlatform,
  usePomodoroStore,
} from '@habitflow/controllers';
import { CATEGORY_HEX, RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card } from '../ui';
import { HabitActionSheet } from './HabitActionSheet';
import { resolveGridCellStatus } from './habit-grid-helpers';

export interface HabitDailyCardProps {
  habit: Habit;
  todayIso: string;
  allCompletions: HabitCompletion[];
  onEdit: (habit: Habit) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

const ANCHOR_LABELS: Record<string, string> = {
  morning: 'Morning',
  work: 'Work',
  gym: 'Gym',
  night: 'Night',
};

export function HabitDailyCard({
  habit,
  todayIso,
  allCompletions,
  onEdit,
  onMoveUp,
  onMoveDown,
}: HabitDailyCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { sensory, notifier } = usePlatform();
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);
  const setCompletionValue = useHabitStore((s) => s.setCompletionValue);
  const setCompletionNote = useHabitStore((s) => s.setCompletionNote);
  const setRestDay = useHabitStore((s) => s.setRestDay);
  const freezeHabitDay = useHabitStore((s) => s.freezeHabitDay);
  const archiveHabit = useHabitStore((s) => s.archiveHabit);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);
  const startUrgeTimer = usePomodoroStore((s) => s.startUrgeTimer);

  const [actionsOpen, setActionsOpen] = useState(false);

  const habitCompletions = useMemo(
    () => allCompletions.filter((c) => c.habitId === habit.id),
    [allCompletions, habit.id]
  );

  const todayComp = useMemo(
    () => habitCompletions.find((c) => c.date === todayIso),
    [habitCompletions, todayIso]
  );

  const status = resolveGridCellStatus(todayComp);
  const isCompleted = status === 'completed';

  const streak = useMemo(() => {
    const [y, m, d] = todayIso.split('-').map(Number);
    const refDate = new Date(y, (m || 1) - 1, d || 1);
    return calculateCurrentStreak(habitCompletions, refDate, habit);
  }, [habitCompletions, todayIso, habit]);

  const currentValue = todayComp?.value ?? 0;
  const targetValue = habit.targetValue ?? 1;
  const categoryColor = CATEGORY_HEX[habit.category] ?? tokens.primary;

  const handleToggle = () => {
    sensory.trigger(isCompleted ? 'uncheck' : 'complete');
    void toggleCompletion(habit.id, todayIso);
  };

  const handleStep = (delta: number) => {
    const nextVal = Math.max(0, currentValue + delta);
    sensory.trigger(nextVal >= targetValue ? 'complete' : 'tap');
    void setCompletionValue(habit.id, nextVal, todayIso);
  };

  const handleRestDay = () => {
    setActionsOpen(false);
    sensory.trigger('tap');
    void setRestDay(habit.id, todayIso);
    notifier.info(`Marked "${habit.name}" as Rest Day`);
  };

  const handleFreeze = () => {
    setActionsOpen(false);
    sensory.trigger('tap');
    void freezeHabitDay(habit.id, todayIso);
    notifier.info(`Froze streak for "${habit.name}"`);
  };

  const handleUrgeSurf = () => {
    setActionsOpen(false);
    sensory.trigger('tap');
    startUrgeTimer(habit.id, habit.name);
    notifier.info(`Started 10-Min Urge Surf for "${habit.name}"`);
  };

  const handleArchive = () => {
    setActionsOpen(false);
    sensory.trigger('uncheck');
    void archiveHabit(habit.id, true);
    notifier.info(`Archived "${habit.name}"`);
  };

  const checkBg =
    status === 'completed'
      ? tokens.success
      : status === 'rest'
        ? tokens.rest
        : status === 'frozen'
          ? tokens.info
          : 'transparent';
  const checkBorder = status === 'empty' ? tokens.mutedForeground : checkBg;

  return (
    <>
      <Card
        surface="card"
        domain="habits"
        padded={false}
        style={[
          styles.card,
          isCompleted ? { borderColor: tokens.success } : undefined,
        ]}
      >
        <View style={styles.row}>
          <Pressable
            onPress={handleToggle}
            testID={`habit-toggle-${habit.id}`}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isCompleted }}
            accessibilityLabel={`Toggle ${habit.name}`}
            hitSlop={8}
            android_ripple={{ color: tokens.accent, borderless: true }}
            style={[styles.checkbox, { backgroundColor: checkBg, borderColor: checkBorder }]}
          >
            {status === 'completed' ? (
              <Check size={16} color={tokens.successForeground} strokeWidth={3} />
            ) : status === 'rest' ? (
              <Coffee size={14} color={tokens.restForeground} />
            ) : status === 'frozen' ? (
              <Snowflake size={14} color={tokens.infoForeground} />
            ) : null}
          </Pressable>

          <View style={styles.info}>
            <View style={styles.titleRow}>
              <Text
                style={[
                  styles.name,
                  {
                    color: tokens.foreground,
                    textDecorationLine: isCompleted ? 'line-through' : 'none',
                    opacity: isCompleted ? 0.78 : 1,
                  },
                ]}
                numberOfLines={1}
              >
                {habit.icon ? `${habit.icon} ` : ''}
                {habit.name}
              </Text>

              {streak > 0 ? (
                <View
                  testID="habit-streak-badge"
                  style={[styles.streakPill, { backgroundColor: `${tokens.warning}22` }]}
                >
                  <Flame size={12} color={tokens.warning} />
                  <Text style={[styles.streakText, { color: tokens.warning }]}>{streak}</Text>
                </View>
              ) : null}
            </View>

            <View style={styles.metaRow}>
              <View style={[styles.dot, { backgroundColor: categoryColor }]} />
              <Text style={[styles.metaText, { color: tokens.mutedForeground }]}>
                {habit.category}
              </Text>

              {habit.anchorBlock ? (
                <View style={[styles.pill, { backgroundColor: tokens.muted }]}>
                  <Text style={[styles.pillText, { color: tokens.mutedForeground }]}>
                    {ANCHOR_LABELS[habit.anchorBlock] ?? habit.anchorBlock}
                  </Text>
                </View>
              ) : null}

              {habit.polarity === 'quit' ? (
                <View style={[styles.pill, { backgroundColor: `${tokens.destructive}22` }]}>
                  <ShieldAlert size={10} color={tokens.destructive} />
                  <Text style={[styles.pillText, { color: tokens.destructive }]}>Quit</Text>
                </View>
              ) : null}

              {habit.difficulty === 'hard' ? (
                <View style={[styles.pill, { backgroundColor: `${tokens.warning}20` }]}>
                  <Text style={[styles.pillText, { color: tokens.warning }]}>Hard</Text>
                </View>
              ) : null}

              {status === 'rest' ? (
                <View style={[styles.pill, { backgroundColor: `${tokens.rest}25` }]}>
                  <Text style={[styles.pillText, { color: tokens.rest }]}>Rest</Text>
                </View>
              ) : null}

              {status === 'frozen' ? (
                <View style={[styles.pill, { backgroundColor: `${tokens.info}25` }]}>
                  <Text style={[styles.pillText, { color: tokens.info }]}>Frozen</Text>
                </View>
              ) : null}
            </View>

            {habit.isQuantitative ? (
              <View style={styles.stepperRow}>
                <Pressable
                  onPress={() => handleStep(-1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${habit.name}`}
                  style={[styles.stepBtn, { backgroundColor: tokens.muted, borderColor: tokens.border }]}
                >
                  <Minus size={14} color={tokens.foreground} />
                </Pressable>
                <Text style={[styles.quantText, { color: tokens.foreground }]}>
                  {currentValue} / {targetValue} {habit.unit ?? ''}
                </Text>
                <Pressable
                  onPress={() => handleStep(1)}
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${habit.name}`}
                  style={[styles.stepBtn, { backgroundColor: tokens.primary, borderColor: tokens.primary }]}
                >
                  <Plus size={14} color={tokens.primaryForeground} />
                </Pressable>
              </View>
            ) : null}
          </View>

          <Pressable
            onPress={() => setActionsOpen(true)}
            testID="habit-actions-btn"
            accessibilityRole="button"
            accessibilityLabel={`Actions for ${habit.name}`}
            hitSlop={8}
            android_ripple={{ color: tokens.accent, borderless: true }}
            style={[styles.moreBtn, { backgroundColor: tokens.muted }]}
          >
            <MoreHorizontal size={18} color={tokens.mutedForeground} />
          </Pressable>
        </View>
      </Card>

      <HabitActionSheet
        visible={actionsOpen}
        habit={habit}
        initialNote={todayComp?.note ?? ''}
        onClose={() => setActionsOpen(false)}
        onRestDay={handleRestDay}
        onFreeze={handleFreeze}
        onUrgeSurf={handleUrgeSurf}
        onEdit={() => { setActionsOpen(false); onEdit(habit); }}
        onArchive={handleArchive}
        onDelete={() => { setActionsOpen(false); void deleteHabit(habit.id); }}
        onSaveNote={(noteText) => {
          setActionsOpen(false);
          void setCompletionNote(habit.id, noteText, todayIso);
          notifier.success('Habit note saved');
        }}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACING.md + 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  checkbox: {
    width: 28,
    height: 28,
    borderRadius: RADII.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  name: { flex: 1, fontSize: 15, fontWeight: '700' },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  streakText: { fontSize: 12, fontWeight: '800' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: RADII.full },
  metaText: { fontSize: 12, textTransform: 'capitalize' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  pillText: { fontSize: 11, fontWeight: '600' },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, marginTop: 2 },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantText: { fontSize: 13, fontWeight: '700', minWidth: 64, textAlign: 'center' },
  moreBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
