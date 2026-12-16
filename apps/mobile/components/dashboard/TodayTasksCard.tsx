import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, ChevronRight, ListTodo } from 'lucide-react-native';
import { getIstIsoDate, type Priority, type Task } from '@habitflow/core';
import { usePlatform, useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, SectionHeader } from '../ui';

const MAX_DASHBOARD_TASKS = 4;

const PRIORITY_WEIGHT: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export interface TodayTasksCardProps {
  todayIso?: string;
}

function getDueBadge(task: Task, todayIso: string): { label: string; isOverdue: boolean } | null {
  const due = task.due_date?.slice(0, 10);
  if (!due) return null;
  if (due < todayIso) return { label: 'Overdue', isOverdue: true };
  if (due === todayIso) return { label: 'Today', isOverdue: false };
  return { label: due.slice(5), isOverdue: false };
}

export function TodayTasksCard({
  todayIso = getIstIsoDate(),
}: TodayTasksCardProps): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();
  const { sensory, notifier } = usePlatform();

  const tasks = useTaskStore((s) => s.tasks);
  const toggleTask = useTaskStore((s) => s.toggleTask);

  const pendingTasks = useMemo(() => {
    const open = tasks.filter((t) => t.status !== 'archived' && t.status !== 'done');
    return [...open]
      .sort((a, b) => {
        const aDue = a.due_date?.slice(0, 10) ?? '9999-12-31';
        const bDue = b.due_date?.slice(0, 10) ?? '9999-12-31';
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      })
      .slice(0, MAX_DASHBOARD_TASKS);
  }, [tasks]);

  const totalOpen = useMemo(
    () => tasks.filter((t) => t.status !== 'archived' && t.status !== 'done').length,
    [tasks]
  );

  const handleToggle = useCallback(
    async (taskId: string) => {
      sensory.trigger('success');
      try {
        await toggleTask(taskId);
      } catch {
        notifier.error('Failed to update task');
      }
    },
    [sensory, toggleTask, notifier]
  );

  const priorityColor = (p: Priority): string => {
    if (p === 'high') return tokens.destructive;
    if (p === 'medium') return tokens.warning;
    return tokens.mutedForeground;
  };

  return (
    <Card surface="card" domain="tasks" style={styles.card}>
      <SectionHeader
        title="Today's Tasks"
        domain="tasks"
        icon={<ListTodo size={17} color={tokens.info} />}
        subtitle={
          totalOpen > 0 ? `${totalOpen} pending task${totalOpen === 1 ? '' : 's'}` : 'All caught up'
        }
        action={
          <Button
            label="See All"
            variant="ghost"
            size="sm"
            rightIcon={<ChevronRight size={14} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={() => router.push('/tasks')}
          />
        }
      />

      {pendingTasks.length === 0 ? (
        <EmptyState
          icon={<ListTodo size={24} color={tokens.info} />}
          title="No pending tasks"
          subtitle="Capture a task or open your task board to plan your day."
          ctaLabel="Open Tasks"
          onCtaPress={() => router.push('/tasks')}
          style={styles.empty}
        />
      ) : (
        <View style={styles.list}>
          {pendingTasks.map((task) => {
            const dueBadge = getDueBadge(task, todayIso);
            const isDone = task.status === 'done';
            return (
              <Pressable
                key={task.id}
                onPress={() => void handleToggle(task.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isDone }}
                accessibilityLabel={`Complete task ${task.title}`}
                android_ripple={{ color: tokens.accent }}
                style={[
                  styles.row,
                  { backgroundColor: tokens.background, borderColor: tokens.border },
                ]}
              >
                <View
                  style={[
                    styles.checkCircle,
                    {
                      borderColor: priorityColor(task.priority),
                      backgroundColor: isDone ? tokens.primary : 'transparent',
                    },
                  ]}
                >
                  {isDone ? (
                    <Check size={12} color={tokens.primaryForeground} strokeWidth={3} />
                  ) : null}
                </View>

                <View style={styles.info}>
                  <Text style={[styles.taskTitle, { color: tokens.foreground }]} numberOfLines={1}>
                    {task.title}
                  </Text>
                </View>

                {dueBadge ? (
                  <View
                    style={[
                      styles.duePill,
                      {
                        backgroundColor: dueBadge.isOverdue
                          ? `${tokens.destructive}20`
                          : tokens.secondary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dueText,
                        {
                          color: dueBadge.isOverdue
                            ? tokens.destructive
                            : tokens.mutedForeground,
                        },
                      ]}
                    >
                      {dueBadge.label}
                    </Text>
                  </View>
                ) : null}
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
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  duePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 3,
    borderRadius: RADII.full,
  },
  dueText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
