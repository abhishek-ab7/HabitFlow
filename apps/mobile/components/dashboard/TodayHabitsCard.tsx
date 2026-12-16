import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, CheckSquare, ChevronRight } from 'lucide-react-native';
import { getIstIsoDate } from '@habitflow/core';
import { useHabitStore, usePlatform } from '@habitflow/controllers';
import { CATEGORY_HEX, RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, SectionHeader } from '../ui';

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
      if (c.date === todayIso && c.completed) {
        set.add(c.habitId);
      }
    }
    return set;
  }, [completions, todayIso]);

  const activeHabits = useMemo(() => {
    const active = habits.filter((h) => !h.archived);
    // Show pending habits first so the user can check them off quickly
    return [...active]
      .sort((a, b) => {
        const aDone = completedSet.has(a.id) ? 1 : 0;
        const bDone = completedSet.has(b.id) ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return (a.order ?? 0) - (b.order ?? 0);
      })
      .slice(0, MAX_DASHBOARD_HABITS);
  }, [habits, completedSet]);

  const totalActive = useMemo(() => habits.filter((h) => !h.archived).length, [habits]);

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
    <Card surface="card" domain="habits" style={styles.card}>
      <SectionHeader
        title="Today's Habits"
        domain="habits"
        icon={<CheckSquare size={17} color={tokens.success} />}
        subtitle={
          totalActive > 0
            ? `${completedSet.size} of ${totalActive} completed`
            : 'Build daily consistency'
        }
        action={
          <Button
            label="See All"
            variant="ghost"
            size="sm"
            rightIcon={<ChevronRight size={14} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={() => router.push('/(tabs)/habits')}
          />
        }
      />

      {activeHabits.length === 0 ? (
        <EmptyState
          icon={<CheckSquare size={24} color={tokens.primary} />}
          title="No active habits yet"
          subtitle="Create your first habit to start building daily momentum."
          ctaLabel="Open Habits"
          onCtaPress={() => router.push('/(tabs)/habits')}
          style={styles.empty}
        />
      ) : (
        <View style={styles.list}>
          {activeHabits.map((habit) => {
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
                    numberOfLines={1}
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
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  empty: {
    paddingVertical: SPACING.lg,
  },
  list: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 3,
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
