import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';

export type SyncTriggerDomain = 'all' | 'finance' | 'fitness';

export interface PomodoroCompleteInfo {
  mode:
    | 'focus'
    | 'short_break'
    | 'long_break'
    | 'starter_2m'
    | 'urge_10m'
    | 'gym_rest';
  taskId: string | null;
  taskTitle: string | null;
  habitId: string | null;
  habitName: string | null;
  completedSessions: number;
}

export interface ControllersRuntime {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  getUserId: () => string | null;
  triggerSync?: (domain?: SyncTriggerDomain) => void;
  recordPermanentDeletion?: (table: 'habits' | 'tasks' | 'goals', ids: string[]) => Promise<void>;
  onPomodoroComplete?: (info: PomodoroCompleteInfo) => void;
  onPomodoroOpen?: () => void;
}

let activeRuntime: ControllersRuntime | null = null;

export function configureControllersRuntime(runtime: ControllersRuntime): void {
  activeRuntime = runtime;
}

export function getControllersRuntime(): ControllersRuntime {
  if (!activeRuntime) {
    throw new Error(
      '@habitflow/controllers runtime is not configured. Call configureControllersRuntime() during app bootstrap.'
    );
  }
  return activeRuntime;
}

export function hasControllersRuntime(): boolean {
  return activeRuntime !== null;
}

export function resetControllersRuntime(): void {
  activeRuntime = null;
}

export function resolveRuntimeUserId(fallback = 'local-user'): string {
  if (!activeRuntime) return fallback;
  return activeRuntime.getUserId() ?? fallback;
}

export function notifyRuntimeSync(domain: SyncTriggerDomain = 'all'): void {
  activeRuntime?.triggerSync?.(domain);
}
