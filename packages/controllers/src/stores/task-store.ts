import { create } from 'zustand';
import {
  generateUuid,
  getIstIsoDate,
  getNowIso,
  type Priority,
  type Task,
  type TaskFormData,
  type TaskStatus,
} from '@habitflow/core';
import { getControllersRuntime, notifyRuntimeSync, resolveRuntimeUserId } from '../runtime';

export type TaskDueFilter = 'all' | 'today' | 'overdue' | 'upcoming' | 'no_date';

export interface TaskFilterState {
  status: 'all' | TaskStatus;
  priority: 'all' | Priority;
  due: TaskDueFilter;
  searchQuery: string;
  includeArchived: boolean;
}

export interface TaskStoreState {
  tasks: Task[];
  filters: TaskFilterState;
  isLoading: boolean;
  error: string | null;

  loadTasks: () => Promise<Task[]>;
  createTask: (data: TaskFormData) => Promise<Task>;
  editTask: (id: string, patch: Partial<Task>) => Promise<Task | undefined>;
  toggleTask: (id: string) => Promise<Task | undefined>;
  archiveTask: (id: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  setFilters: (patch: Partial<TaskFilterState>) => void;
  resetFilters: () => void;
  getSubtasks: (parentTaskId: string) => Task[];
  getFilteredTasks: (todayIso?: string) => Task[];
  resetStore: () => void;
}

const DEFAULT_FILTERS: TaskFilterState = {
  status: 'all',
  priority: 'all',
  due: 'all',
  searchQuery: '',
  includeArchived: false,
};

function matchesDueFilter(task: Task, due: TaskDueFilter, todayIso: string): boolean {
  if (due === 'all') return true;
  const dueStr = task.due_date?.slice(0, 10) ?? null;
  if (due === 'no_date') return !dueStr;
  if (!dueStr) return false;
  if (due === 'today') return dueStr === todayIso;
  if (due === 'overdue') return dueStr < todayIso && task.status !== 'done';
  if (due === 'upcoming') return dueStr > todayIso;
  return true;
}

function collectDescendantIds(tasks: Task[], rootId: string): string[] {
  const result = [rootId];
  const queue = [rootId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const t of tasks) {
      if (t.parentTaskId === curr && !result.includes(t.id)) {
        result.push(t.id);
        queue.push(t.id);
      }
    }
  }
  return result;
}

export const useTaskStore = create<TaskStoreState>((set, get) => ({
  tasks: [],
  filters: { ...DEFAULT_FILTERS },
  isLoading: false,
  error: null,

  loadTasks: async () => {
    set({ isLoading: true, error: null });
    try {
      const { db } = getControllersRuntime();
      const userId = resolveRuntimeUserId();
      const rows = await db.getTable<Task>('tasks').whereEquals('userId', userId);
      const sorted = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
      set({ tasks: sorted, isLoading: false });
      return sorted;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load tasks';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  createTask: async (data) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const now = getNowIso();
    let depth = data.depth ?? 0;
    if (data.parentTaskId && data.depth === undefined) {
      const parent = get().tasks.find((t) => t.id === data.parentTaskId);
      depth = Math.min(3, (parent?.depth ?? 0) + 1);
    }

    const task: Task = {
      id: generateUuid(),
      userId,
      title: data.title.trim(),
      description: data.description ?? null,
      notes: data.notes ?? null,
      status: 'todo',
      priority: data.priority ?? 'medium',
      due_date: data.due_date ?? null,
      goal_id: data.goal_id ?? null,
      tags: data.tags ?? [],
      metadata: data.metadata,
      recurrenceRule: data.recurrenceRule,
      estimatedTime: data.estimatedTime,
      actualTime: data.actualTime,
      isUrgent: data.isUrgent,
      isImportant: data.isImportant,
      parentTaskId: data.parentTaskId ?? null,
      depth,
      created_at: now,
      updated_at: now,
    };

    await db.getTable<Task>('tasks').add(task);
    set((s) => ({ tasks: [task, ...s.tasks] }));
    notifyRuntimeSync('all');
    return task;
  },

  editTask: async (id, patch) => {
    const { db } = getControllersRuntime();
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return undefined;
    const now = getNowIso();
    const changes: Partial<Task> = { ...patch, updated_at: now };
    await db.getTable<Task>('tasks').update(id, changes);
    const updated: Task = { ...existing, ...changes };
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? updated : t)) }));
    notifyRuntimeSync('all');
    return updated;
  },

  toggleTask: async (id) => {
    const existing = get().tasks.find((t) => t.id === id);
    if (!existing) return undefined;
    const nextStatus: TaskStatus = existing.status === 'done' ? 'todo' : 'done';
    return get().editTask(id, { status: nextStatus });
  },

  archiveTask: async (id) => {
    const { db } = getControllersRuntime();
    const table = db.getTable<Task>('tasks');
    const now = getNowIso();
    const idsToArchive = collectDescendantIds(get().tasks, id);
    const idSet = new Set(idsToArchive);

    await Promise.all(idsToArchive.map((tid) => table.update(tid, { status: 'archived', updated_at: now })));
    set((s) => ({
      tasks: s.tasks.map((t) => (idSet.has(t.id) ? { ...t, status: 'archived', updated_at: now } : t)),
    }));
    notifyRuntimeSync('all');
  },

  deleteTask: async (id) => {
    const { db, recordPermanentDeletion } = getControllersRuntime();
    const idsToDelete = collectDescendantIds(get().tasks, id);
    const idSet = new Set(idsToDelete);
    await recordPermanentDeletion?.('tasks', idsToDelete);
    await db.getTable<Task>('tasks').bulkDelete(idsToDelete);
    set((s) => ({ tasks: s.tasks.filter((t) => !idSet.has(t.id)) }));
    notifyRuntimeSync('all');
  },

  setFilters: (patch) => set((s) => ({ filters: { ...s.filters, ...patch } })),
  resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

  getSubtasks: (parentTaskId) => get().tasks.filter((t) => t.parentTaskId === parentTaskId),

  getFilteredTasks: (todayIso = getIstIsoDate()) => {
    const { tasks, filters } = get();
    const query = filters.searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (!filters.includeArchived && t.status === 'archived') return false;
      if (filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.priority !== 'all' && t.priority !== filters.priority) return false;
      if (!matchesDueFilter(t, filters.due, todayIso)) return false;
      if (query) {
        const hay = `${t.title} ${t.description ?? ''} ${(t.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  },

  resetStore: () => set({ tasks: [], filters: { ...DEFAULT_FILTERS }, isLoading: false, error: null }),
}));
