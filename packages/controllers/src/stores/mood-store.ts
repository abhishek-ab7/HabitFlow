import { create } from 'zustand';
import { generateUuid, getIstIsoDate, getNowIso, type MoodLog, type MoodType } from '@habitflow/core';
import { getControllersRuntime, notifyRuntimeSync, resolveRuntimeUserId } from '../runtime';

export interface MoodState {
  moodLogs: MoodLog[];
  isLoading: boolean;
  error: string | null;

  loadMoodLogs: () => Promise<MoodLog[]>;
  setMood: (mood: MoodType, date?: string) => Promise<MoodLog>;
  getMoodForDate: (date?: string) => MoodLog | undefined;
  resetStore: () => void;
}

export const useMoodStore = create<MoodState>((set, get) => ({
  moodLogs: [],
  isLoading: false,
  error: null,

  loadMoodLogs: async () => {
    set({ isLoading: true, error: null });
    try {
      const { db } = getControllersRuntime();
      const userId = resolveRuntimeUserId();
      const table = db.getTable<MoodLog>('moodLogs');
      const rows = await table.whereEquals('userId', userId);
      const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date));
      set({ moodLogs: sorted, isLoading: false });
      return sorted;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load mood logs';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  setMood: async (mood, date = getIstIsoDate()) => {
    const { db } = getControllersRuntime();
    const userId = resolveRuntimeUserId();
    const table = db.getTable<MoodLog>('moodLogs');
    const cleanDate = date.slice(0, 10);
    const now = getNowIso();

    const existing = get().moodLogs.find((m) => m.date === cleanDate && m.userId === userId);
    if (existing) {
      await table.update(existing.id, { mood, updatedAt: now });
      const updated: MoodLog = { ...existing, mood, updatedAt: now };
      set((state) => ({
        moodLogs: state.moodLogs.map((m) => (m.id === existing.id ? updated : m)),
      }));
      notifyRuntimeSync('all');
      return updated;
    }

    const created: MoodLog = {
      id: generateUuid(),
      userId,
      date: cleanDate,
      mood,
      createdAt: now,
      updatedAt: now,
    };
    await table.add(created);
    set((state) => ({
      moodLogs: [created, ...state.moodLogs].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    notifyRuntimeSync('all');
    return created;
  },

  getMoodForDate: (date = getIstIsoDate()) => {
    const cleanDate = date.slice(0, 10);
    return get().moodLogs.find((m) => m.date === cleanDate);
  },

  resetStore: () => set({ moodLogs: [], isLoading: false, error: null }),
}));
