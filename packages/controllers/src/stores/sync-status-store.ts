import { create } from 'zustand';

export type SyncStatusMode = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncStatusState {
  status: SyncStatusMode;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  pendingCount: number;
  conflictsCount: number;
  lastError: string | null;

  setSyncState: (patch: Partial<Omit<SyncStatusState, 'setSyncState' | 'resetSyncStatus'>>) => void;
  markSyncStart: () => void;
  markSyncSuccess: (syncedAt?: string) => void;
  markSyncError: (error: string) => void;
  setPendingCount: (count: number) => void;
  setConflictsCount: (count: number) => void;
  resetSyncStatus: () => void;
}

const INITIAL_STATE = {
  status: 'idle' as SyncStatusMode,
  isSyncing: false,
  lastSyncedAt: null as string | null,
  pendingCount: 0,
  conflictsCount: 0,
  lastError: null as string | null,
};

export const useSyncStatusStore = create<SyncStatusState>((set) => ({
  ...INITIAL_STATE,

  setSyncState: (patch) =>
    set((state) => ({
      ...state,
      ...patch,
      isSyncing: patch.isSyncing ?? (patch.status ? patch.status === 'syncing' : state.isSyncing),
    })),

  markSyncStart: () =>
    set({
      status: 'syncing',
      isSyncing: true,
      lastError: null,
    }),

  markSyncSuccess: (syncedAt = new Date().toISOString()) =>
    set({
      status: 'synced',
      isSyncing: false,
      lastSyncedAt: syncedAt,
      lastError: null,
    }),

  markSyncError: (error) =>
    set({
      status: 'error',
      isSyncing: false,
      lastError: error,
    }),

  setPendingCount: (count) => set({ pendingCount: Math.max(0, count) }),
  setConflictsCount: (count) => set({ conflictsCount: Math.max(0, count) }),
  resetSyncStatus: () => set({ ...INITIAL_STATE }),
}));
