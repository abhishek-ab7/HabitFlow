import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Flame,
  Play,
  Star,
} from 'lucide-react-native';
import { formatHumanDate, getIstIsoDate, type Priority, type Task } from '@habitflow/core';
import { usePomodoroStore } from '@habitflow/controllers';
import { RADII, SPACING, type NativeThemeTokens } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card } from '../ui';
import { SubtaskList } from './SubtaskList';

export interface TaskCardProps {
  task: Task;
  subtasks: Task[];
  onToggleTask: (id: string) => void;
  onEditTask: (task: Task) => void;
  onAddSubtask: (parentId: string, title: string) => Promise<void> | void;
  onFocusStarted?: (task: Task) => void;
}

function getPriorityColor(priority: Priority, tokens: NativeThemeTokens): string {
  if (priority === 'high') return tokens.destructive;
  if (priority === 'medium') return tokens.warning;
  return tokens.info;
}

export function TaskCard({
  task,
  subtasks,
  onToggleTask,
  onEditTask,
  onAddSubtask,
  onFocusStarted,
}: TaskCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const startTimer = usePomodoroStore((s) => s.startTimer);
  const activeTaskId = usePomodoroStore((s) => s.activeTaskId);
  const isTimerRunning = usePomodoroStore((s) => s.isRunning);

  const [expanded, setExpanded] = useState(subtasks.length > 0);

  const isDone = task.status === 'done';
  const isFocusingThis = isTimerRunning && activeTaskId === task.id;
  const priorityColor = getPriorityColor(task.priority, tokens);

  const todayIso = getIstIsoDate();
  const dueYmd = task.due_date ? task.due_date.slice(0, 10) : null;
  const isOverdue = Boolean(dueYmd && dueYmd < todayIso && !isDone);
  const dueLabel = dueYmd ? formatHumanDate(dueYmd) : null;

  const doneSubtasks = useMemo(
    () => subtasks.filter((s) => s.status === 'done').length,
    [subtasks]
  );

  const handleToggle = (id: string, currentlyDone: boolean) => {
    void Haptics.impactAsync(
      currentlyDone ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium
    ).catch(() => undefined);
    onToggleTask(id);
  };

  const handleFocus = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    startTimer(task.id, task.title);
    onFocusStarted?.(task);
  };

  return (
    <Card
      padded={false}
      style={[
        styles.card,
        {
          borderColor: isFocusingThis
            ? tokens.primary
            : isOverdue
              ? tokens.destructive
              : tokens.border,
        },
      ]}
    >
      <View style={styles.mainRow}>
        <Pressable
          onPress={() => handleToggle(task.id, isDone)}
          hitSlop={8}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isDone }}
          accessibilityLabel={`Mark ${task.title} as ${isDone ? 'incomplete' : 'done'}`}
          style={[
            styles.checkbox,
            {
              backgroundColor: isDone ? tokens.primary : 'transparent',
              borderColor: isDone ? tokens.primary : tokens.mutedForeground,
            },
          ]}
        >
          {isDone ? <Check size={14} color={tokens.primaryForeground} strokeWidth={3} /> : null}
        </Pressable>

        <Pressable
          onPress={() => onEditTask(task)}
          style={styles.bodyCol}
          accessibilityRole="button"
          accessibilityLabel={`Edit task ${task.title}`}
        >
          <Text
            style={[
              styles.title,
              {
                color: isDone ? tokens.mutedForeground : tokens.foreground,
                textDecorationLine: isDone ? 'line-through' : 'none',
              },
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.badge, { backgroundColor: `${priorityColor}20` }]}>
              <View style={[styles.badgeDot, { backgroundColor: priorityColor }]} />
              <Text style={[styles.badgeText, { color: priorityColor }]}>
                {task.priority}
              </Text>
            </View>

            {dueLabel ? (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: isOverdue ? `${tokens.destructive}20` : tokens.muted },
                ]}
              >
                <Calendar
                  size={11}
                  color={isOverdue ? tokens.destructive : tokens.mutedForeground}
                />
                <Text
                  style={[
                    styles.badgeText,
                    { color: isOverdue ? tokens.destructive : tokens.mutedForeground },
                  ]}
                >
                  {dueLabel}
                </Text>
              </View>
            ) : null}

            {task.isUrgent ? (
              <View style={[styles.badge, { backgroundColor: `${tokens.destructive}1A` }]}>
                <Flame size={11} color={tokens.destructive} />
                <Text style={[styles.badgeText, { color: tokens.destructive }]}>Urgent</Text>
              </View>
            ) : null}

            {task.isImportant ? (
              <View style={[styles.badge, { backgroundColor: `${tokens.warning}1A` }]}>
                <Star size={11} color={tokens.warning} />
                <Text style={[styles.badgeText, { color: tokens.warning }]}>Important</Text>
              </View>
            ) : null}
          </View>

          {task.notes ? (
            <View style={styles.notesRow}>
              <FileText size={12} color={tokens.mutedForeground} />
              <Text
                style={[styles.notesPreview, { color: tokens.mutedForeground }]}
                numberOfLines={1}
              >
                {task.notes}
              </Text>
            </View>
          ) : null}
        </Pressable>

        {!isDone ? (
          <Pressable
            onPress={handleFocus}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Start focus timer for ${task.title}`}
            android_ripple={{ color: tokens.accent, borderless: true }}
            style={[
              styles.focusBtn,
              {
                backgroundColor: isFocusingThis ? tokens.primary : tokens.muted,
                borderColor: isFocusingThis ? tokens.primary : tokens.border,
              },
            ]}
          >
            <Play
              size={14}
              color={isFocusingThis ? tokens.primaryForeground : tokens.primary}
              fill={isFocusingThis ? tokens.primaryForeground : tokens.primary}
            />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={() => setExpanded((prev) => !prev)}
        style={[styles.subtaskToggle, { borderTopColor: tokens.border }]}
        accessibilityRole="button"
        accessibilityLabel="Toggle subtasks"
      >
        {expanded ? (
          <ChevronDown size={14} color={tokens.mutedForeground} />
        ) : (
          <ChevronRight size={14} color={tokens.mutedForeground} />
        )}
        <Text style={[styles.subtaskToggleText, { color: tokens.mutedForeground }]}>
          {subtasks.length > 0
            ? `Subtasks (${doneSubtasks}/${subtasks.length})`
            : 'Add subtask'}
        </Text>
      </Pressable>

      {expanded ? (
        <SubtaskList
          parentId={task.id}
          subtasks={subtasks}
          onToggleSubtask={handleToggle}
          onAddSubtask={onAddSubtask}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADII.xl },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    padding: SPACING.cardPadding,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: RADII.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bodyCol: { flex: 1, gap: 6 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADII.full,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  notesRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  notesPreview: { fontSize: 12, flex: 1 },
  focusBtn: {
    width: 34,
    height: 34,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.cardPadding,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  subtaskToggleText: { fontSize: 12, fontWeight: '600' },
});
