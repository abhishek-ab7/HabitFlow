import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, ChevronRight } from 'lucide-react-native';
import { getIstIsoDate, isHabitAutoRestOnDate } from '@habitflow/core';
import { useHabitStore, usePlatform } from '@habitflow/controllers';
import { CATEGORY_HEX, RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, SectionHeader } from '../ui';

const MAX_DASHBOARD_HABITS = 5;

export interface TodayHabitsCardProps {
  todayIso?: string;
}

export function TodayHabitsCard({
  todayIso = getIstIsoDate(),
}: TodayHabitsCardProps): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const { sensory, notifier } = usePlatform();

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);

  const completedSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of completions) {
      if (c.date === todayIso && c.completed && !c.skipped && c.status !== 'rest' && c.status !== 'frozen') {
        set.add(c.habitId);
      }
    }
    return set;
  }, [completions, todayIso]);

  const todayHabits = useMemo(() => {
    const settled = new Set(
      completions.filter((c) => c.date === todayIso && (c.skipped || c.status === 'frozen' || c.status === 'rest'))
        .map((c) => c.habitId)
    );
    return habits.filter((habit) =>
      !habit.archived && !settled.has(habit.id) &&
      (completedSet.has(habit.id) || !isHabitAutoRestOnDate(habit, completions, todayIso))
    )
      .sort((a, b) => {
        const aDone = completedSet.has(a.id) ? 1 : 0;
        const bDone = completedSet.has(b.id) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (a.order ?? 0) - (b.order ?? 0);
      });
  }, [habits, completions, completedSet, todayIso]);
  const completedCount = todayHabits.filter((habit) => completedSet.has(habit.id)).length;

  const handleToggle = useCallback(
    async (habitId: string, wasCompleted: boolean) => {
      sensory.trigger(wasCompleted ? 'tap' : 'success');
      try {
        await toggleCompletion(habitId, todayIso);
      } catch {
        notifier.error('Failed to update habit');
      }
    },
    [sensory, toggleCompletion, todayIso, notifier]
  );

  return (
    <View style={styles.section}>
      <SectionHeader
        title="Today's Habits"
        subtitle={
          todayHabits.length ? `${completedCount} of ${todayHabits.length} completed` : undefined
        }
        action={
          <Button
            label="All habits"
            variant="ghost"
            size="sm"
            style={styles.headerAction}
            rightIcon={<ChevronRight size={14} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={() => router.push('/(tabs)/habits')}
          />
        }
      />

      {todayHabits.length === 0 ? (
        <Text style={[styles.empty, { color: tokens.mutedForeground, borderColor: tokens.border }]}>
          {habits.some((habit) => !habit.archived) ? 'No habits to check off today.' : 'Open Habits to add your first habit.'}
        </Text>
      ) : (
        <View style={styles.list}>
          {todayHabits.slice(0, MAX_DASHBOARD_HABITS).map((habit) => {
            const done = completedSet.has(habit.id);
            const categoryColor = CATEGORY_HEX[habit.category] ?? tokens.primary;
            return (
              <Pressable
                key={habit.id}
                onPress={() => void handleToggle(habit.id, done)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={`Toggle habit ${habit.name}`}
                android_ripple={{ color: tokens.accent }}
                style={[
                  styles.row,
                  {
                    backgroundColor: done ? tokens.accent : tokens.background,
                    borderColor: done ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.checkBox,
                    {
                      backgroundColor: done ? tokens.primary : 'transparent',
                      borderColor: done ? tokens.primary : tokens.mutedForeground,
                    },
                  ]}
                >
                  {done ? (
                    <Check size={14} color={tokens.primaryForeground} strokeWidth={3} />
                  ) : null}
                </View>

                <View style={styles.info}>
                  <Text
                    style={[
                      styles.habitName,
                      {
                        color: done ? tokens.mutedForeground : tokens.foreground,
                        textDecorationLine: done ? 'line-through' : 'none',
                      },
                    ]}
                  >
                    {habit.icon ? `${habit.icon} ` : ''}
                    {habit.name}
                  </Text>
                </View>

                <View style={[styles.catDot, { backgroundColor: categoryColor }]} />
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.xs,
  },
  headerAction: { minHeight: 48, paddingHorizontal: SPACING.xs },
  empty: {
    paddingBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    fontSize: 14,
  },
  list: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    minHeight: 48,
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  habitName: {
    fontSize: 14,
    fontWeight: '600',
  },
  catDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
