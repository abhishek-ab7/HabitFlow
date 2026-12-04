import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { getIstIsoDate, type Priority, type Task } from '@habitflow/core';
import { usePlatform, useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, SectionHeader } from '../ui';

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
    const open = tasks.filter((task) =>
      task.status !== 'archived' && task.status !== 'done' &&
      (!task.due_date || task.due_date.slice(0, 10) <= todayIso)
    );
    return [...open]
      .sort((a, b) => {
        const aDue = a.due_date?.slice(0, 10) ?? '9999-12-31';
        const bDue = b.due_date?.slice(0, 10) ?? '9999-12-31';
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      });
  }, [tasks, todayIso]);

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
    <View style={styles.section}>
      <SectionHeader
        title="Today's Tasks"
        subtitle={
          pendingTasks.length > 0 ? `${pendingTasks.length} open` : undefined
        }
        action={
          <Button
            label="All tasks"
            variant="ghost"
            size="sm"
            style={styles.headerAction}
            rightIcon={<ChevronRight size={14} color={tokens.primary} />}
            textStyle={{ color: tokens.primary }}
            onPress={() => router.push('/tasks')}
          />
        }
      />

      {pendingTasks.length === 0 ? (
        <Text style={[styles.empty, { color: tokens.mutedForeground, borderColor: tokens.border }]}>
          No tasks due today.
        </Text>
      ) : (
        <View style={styles.list}>
          {pendingTasks.slice(0, MAX_DASHBOARD_TASKS).map((task) => {
            const dueBadge = getDueBadge(task, todayIso);
            return (
              <Pressable
                key={task.id}
                onPress={() => void handleToggle(task.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: false }}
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
                    },
                  ]}
                />

                <View style={styles.info}>
                  <Text style={[styles.taskTitle, { color: tokens.foreground }]}>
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
