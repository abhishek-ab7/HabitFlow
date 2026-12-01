import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, CheckSquare } from 'lucide-react-native';
import { getIstIsoDate } from '@habitflow/core';
import { useHabitStore } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';

export default function HabitsTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const todayIso = getIstIsoDate();
  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);
  const getTodayProgress = useHabitStore((s) => s.getTodayProgress);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const progress = useMemo(
    () => getTodayProgress(todayIso),
    [habits, completions, todayIso, getTodayProgress]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: tokens.foreground }]}>Habits & Routines</Text>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          {progress.completedCount}/{progress.totalActive} completed today ({Math.round(progress.completionRate)}%)
        </Text>

        {activeHabits.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <CheckSquare size={24} color={tokens.primary} />
            <Text style={[styles.emptyTitle, { color: tokens.foreground }]}>No active habits yet</Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Your synced habits will appear here automatically once created or synced from the cloud.
            </Text>
          </View>
        ) : (
          activeHabits.map((habit) => {
            const comp = completions.find((c) => c.habitId === habit.id && c.date === todayIso);
            const isDone = Boolean(comp?.completed);
            return (
              <Pressable
                key={habit.id}
                onPress={() => void toggleCompletion(habit.id, todayIso)}
                style={[
                  styles.habitRow,
                  {
                    backgroundColor: tokens.card,
                    borderColor: isDone ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.checkBox,
                    {
                      backgroundColor: isDone ? tokens.primary : 'transparent',
                      borderColor: isDone ? tokens.primary : tokens.mutedForeground,
                    },
                  ]}
                >
                  {isDone ? <Check size={14} color={tokens.primaryForeground} strokeWidth={3} /> : null}
                </View>
                <View style={styles.habitInfo}>
                  <Text style={[styles.habitName, { color: tokens.foreground }]} numberOfLines={1}>
                    {habit.name}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {habit.category} · {habit.anchorBlock ?? 'anytime'}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: { fontSize: 13, marginBottom: 4 },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitInfo: { flex: 1, gap: 2 },
  habitName: { fontSize: 15, fontWeight: '700' },
  meta: { fontSize: 12 },
});
