import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Star, Target } from 'lucide-react-native';
import { useGoalStore } from '@habitflow/controllers';
import { useAppTheme } from '../theme/ThemeProvider';

export default function GoalsScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const goals = useGoalStore((s) => s.goals);
  const getGoalMilestones = useGoalStore((s) => s.getGoalMilestones);
  const toggleFocus = useGoalStore((s) => s.toggleFocus);

  const activeGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft size={22} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Goals & Roadmaps</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {activeGoals.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Target size={24} color={tokens.warning} />
            <Text style={[styles.emptyTitle, { color: tokens.foreground }]}>No active goals</Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Synced SMART goals and milestones will appear here.
            </Text>
          </View>
        ) : (
          activeGoals.map((goal) => {
            const ms = getGoalMilestones(goal.id);
            const doneCount = ms.filter((m) => m.completed).length;
            return (
              <View
                key={goal.id}
                style={[styles.goalCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}
              >
                <View style={styles.goalHeader}>
                  <Text style={[styles.goalTitle, { color: tokens.foreground }]} numberOfLines={2}>
                    {goal.title}
                  </Text>
                  <Pressable onPress={() => void toggleFocus(goal.id)} hitSlop={8}>
                    <Star
                      size={18}
                      color={goal.isFocus ? tokens.warning : tokens.mutedForeground}
                      fill={goal.isFocus ? tokens.warning : 'transparent'}
                    />
                  </Pressable>
                </View>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  {goal.areaOfLife} · {doneCount}/{ms.length} milestones complete
                  {goal.deadline ? ` · Target ${goal.deadline.slice(0, 10)}` : ''}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 22 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  goalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  goalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  goalTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  meta: { fontSize: 12, textTransform: 'capitalize' },
});
