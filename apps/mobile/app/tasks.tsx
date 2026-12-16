import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { ListTodo, Plus, Timer } from 'lucide-react-native';
import { getIstIsoDate, type Priority, type Task, type TaskFormData } from '@habitflow/core';
import {
  formatPomodoroTime,
  usePlatform,
  usePomodoroStore,
  useTaskStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { AmbientCanvas, Chip, EmptyState, ScreenHeader } from '../components/ui';
import { EisenhowerMatrix, TaskCard, TaskFormSheet } from '../components/tasks';

type StatusTab = 'today' | 'upcoming' | 'all' | 'done' | 'matrix';
type PriorityFilter = 'all' | Priority;

export default function TasksScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, material } = useAppTheme();
  const { notifier } = usePlatform();

  const tasks = useTaskStore((s) => s.tasks);
  const createTask = useTaskStore((s) => s.createTask);
  const editTask = useTaskStore((s) => s.editTask);
  const toggleTask = useTaskStore((s) => s.toggleTask);
  const deleteTask = useTaskStore((s) => s.deleteTask);

  const isTimerRunning = usePomodoroStore((s) => s.isRunning);
  const timeLeft = usePomodoroStore((s) => s.timeLeft);

  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const todayIso = getIstIsoDate();

  const { rootTasks, subtasksByParentId, activeCount, doneCount } = useMemo(() => {
    const subMap = new Map<string, Task[]>();
    const roots: Task[] = [];
    let active = 0;
    let done = 0;

    for (const task of tasks) {
      if (task.status === 'archived') continue;
      if (task.parentTaskId) {
        const list = subMap.get(task.parentTaskId);
        if (list) list.push(task);
        else subMap.set(task.parentTaskId, [task]);
      } else {
        roots.push(task);
        if (task.status === 'done') done += 1;
        else active += 1;
      }
    }

    return { rootTasks: roots, subtasksByParentId: subMap, activeCount: active, doneCount: done };
  }, [tasks]);

  const filteredRootTasks = useMemo(() => {
    return rootTasks.filter((task) => {
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      const dueYmd = task.due_date ? task.due_date.slice(0, 10) : null;

      switch (statusTab) {
        case 'today':
          return task.status !== 'done' && Boolean(dueYmd && dueYmd <= todayIso);
        case 'upcoming':
          return task.status !== 'done' && Boolean(dueYmd && dueYmd > todayIso);
        case 'done':
          return task.status === 'done';
        case 'all':
        default:
          return task.status !== 'done';
      }
    });
  }, [rootTasks, statusTab, priorityFilter, todayIso]);

  const handleOpenCreate = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setEditingTask(null);
    setFormOpen(true);
  }, []);

  const handleEditTask = useCallback((task: Task) => {
    setEditingTask(task);
    setFormOpen(true);
  }, []);

  const handleSaveTask = useCallback(
    async (data: TaskFormData, editingId?: string) => {
      if (editingId) {
        await editTask(editingId, {
          ...data,
          description: data.description ?? null,
          notes: data.notes ?? null,
          due_date: data.due_date ?? null,
        });
        notifier.success('Task updated');
      } else {
        await createTask(data);
        notifier.success('Task created');
      }
    },
    [createTask, editTask, notifier]
  );

  const handleDeleteTask = useCallback(
    async (id: string) => {
      await deleteTask(id);
      notifier.info('Task deleted');
    },
    [deleteTask, notifier]
  );

  const handleAddSubtask = useCallback(
    async (parentId: string, title: string) => {
      await createTask({ title, parentTaskId: parentId, priority: 'medium' });
    },
    [createTask]
  );

  const handleFocusStarted = useCallback(
    (task: Task) => {
      notifier.info(`Focus started: ${task.title}`);
    },
    [notifier]
  );

  const renderItem = useCallback(
    ({ item }: { item: Task }) => (
      <TaskCard
        task={item}
        subtasks={subtasksByParentId.get(item.id) ?? []}
        onToggleTask={(id) => void toggleTask(id)}
        onEditTask={handleEditTask}
        onAddSubtask={handleAddSubtask}
        onFocusStarted={handleFocusStarted}
      />
    ),
    [subtasksByParentId, toggleTask, handleEditTask, handleAddSubtask, handleFocusStarted]
  );

  return (
    <AmbientCanvas domain="tasks">
      <SafeAreaView
        style={styles.safe}
        edges={['top', 'bottom']}
      >
        <ScreenHeader
          title="Tasks"
          domain="tasks"
          subtitle={`${activeCount} active · ${doneCount} completed`}
          showBack
          rightAction={
            isTimerRunning ? (
              <View style={[styles.timerChip, { backgroundColor: `${tokens.primary}20`, borderColor: tokens.primary }]}>
                <Timer size={13} color={tokens.primary} />
                <Text style={[styles.timerChipText, { color: tokens.primary }]}>
                  {formatPomodoroTime(timeLeft)}
                </Text>
              </View>
            ) : undefined
          }
        />

        <View style={[styles.filterBlock, { borderBottomColor: tokens.border }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipBar}
          >
            <Chip label="Today" selected={statusTab === 'today'} onPress={() => setStatusTab('today')} />
            <Chip label="Upcoming" selected={statusTab === 'upcoming'} onPress={() => setStatusTab('upcoming')} />
            <Chip
              label="All"
              badge={activeCount}
              selected={statusTab === 'all'}
              onPress={() => setStatusTab('all')}
            />
            <Chip
              label="Done"
              badge={doneCount}
              selected={statusTab === 'done'}
              onPress={() => setStatusTab('done')}
            />
            <Chip
              label="Matrix"
              selected={statusTab === 'matrix'}
              onPress={() => setStatusTab('matrix')}
            />
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipBar}
          >
            <Chip
              label="Any Priority"
              selected={priorityFilter === 'all'}
              onPress={() => setPriorityFilter('all')}
            />
            <Chip
              label="High"
              selected={priorityFilter === 'high'}
              color={tokens.destructive}
              onPress={() => setPriorityFilter('high')}
            />
            <Chip
              label="Medium"
              selected={priorityFilter === 'medium'}
              color={tokens.warning}
              onPress={() => setPriorityFilter('medium')}
            />
            <Chip
              label="Low"
              selected={priorityFilter === 'low'}
              color={tokens.info}
              onPress={() => setPriorityFilter('low')}
            />
          </ScrollView>
        </View>

        <View style={styles.listWrap}>
          {statusTab === 'matrix' ? (
            <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
              <EisenhowerMatrix onSelectTask={handleEditTask} />
            </ScrollView>
          ) : (
            <FlashList
              data={filteredRootTasks}
              keyExtractor={(item) => item.id}
              renderItem={renderItem}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <EmptyState
                  domain="tasks"
                  icon={<ListTodo size={26} color={tokens.primary} />}
                  title={statusTab === 'done' ? 'No completed tasks yet' : 'No tasks in this view'}
                  subtitle="Tap + New Task to add one with subtasks, priorities, and natural due dates."
                  ctaLabel="New Task"
                  onCtaPress={handleOpenCreate}
                />
              }
            />
          )}
        </View>

        <Pressable
          onPress={handleOpenCreate}
          accessibilityRole="button"
          accessibilityLabel="New Task"
          android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
          style={[
            styles.fab,
            {
              borderRadius: material.radii.button === 9999 ? 9999 : RADII.xl,
              backgroundColor: tokens.primary,
              bottom: Math.max(insets.bottom, 16) + 12,
            },
          ]}
        >
          <Plus size={20} color={tokens.primaryForeground} strokeWidth={2.6} />
          <Text style={[styles.fabText, { color: tokens.primaryForeground }]}>New Task</Text>
        </Pressable>

        <TaskFormSheet
          visible={formOpen}
          editingTask={editingTask}
          onClose={() => setFormOpen(false)}
          onSave={handleSaveTask}
          onDelete={handleDeleteTask}
        />
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  timerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  timerChipText: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  filterBlock: {
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
    borderBottomWidth: 1,
  },
  chipBar: {
    paddingHorizontal: SPACING.pagePadding,
    gap: SPACING.sm,
  },
  listWrap: {
    flex: 1,
  },
  listContent: {
    padding: SPACING.pagePadding,
    paddingBottom: 96,
  },
  separator: {
    height: SPACING.sm + 2,
  },
  fab: {
    position: 'absolute',
    right: SPACING.pagePadding,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
    borderRadius: RADII.full,
    elevation: 8,
  },
  fabText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
