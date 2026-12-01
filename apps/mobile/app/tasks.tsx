import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, ListTodo } from 'lucide-react-native';
import { useTaskStore } from '@habitflow/controllers';
import { useAppTheme } from '../theme/ThemeProvider';

export default function TasksScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const tasks = useTaskStore((s) => s.tasks);
  const toggleTask = useTaskStore((s) => s.toggleTask);

  const visibleTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'archived'),
    [tasks]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft size={22} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Tasks</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {visibleTasks.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <ListTodo size={24} color={tokens.info} />
            <Text style={[styles.emptyTitle, { color: tokens.foreground }]}>No active tasks</Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Add tasks via Quick Capture (+) or sync from HabitFlow Web.
            </Text>
          </View>
        ) : (
          visibleTasks.map((task) => {
            const isDone = task.status === 'done';
            return (
              <Pressable
                key={task.id}
                onPress={() => void toggleTask(task.id)}
                style={[
                  styles.taskRow,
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
                <View style={styles.taskInfo}>
                  <Text
                    style={[
                      styles.taskTitle,
                      {
                        color: isDone ? tokens.mutedForeground : tokens.foreground,
                        textDecorationLine: isDone ? 'line-through' : 'none',
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {task.title}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {task.priority} priority {task.due_date ? `· Due ${task.due_date.slice(0, 10)}` : ''}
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
  content: { padding: 16, gap: 10, paddingBottom: 32 },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  taskRow: {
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
  taskInfo: { flex: 1, gap: 3 },
  taskTitle: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 12, textTransform: 'capitalize' },
});
