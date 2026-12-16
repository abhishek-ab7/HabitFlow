import { observeVaultCommits } from './vault-database';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { FINANCE_TABLE_NAMES, FITNESS_TABLES, type LocalDatabaseAdapter, type SyncTableName } from '@habitflow/storage';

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
  triggerTables?: (tables: readonly SyncTableName[]) => void;
  hydrateTables?: (tables: readonly SyncTableName[]) => Promise<void>;
  triggerSync?: (domain?: SyncTriggerDomain) => void;
  onPomodoroComplete?: (info: PomodoroCompleteInfo) => void;
  onPomodoroOpen?: () => void;
}

let sourceDb: LocalDatabaseAdapter | null = null;
let activeRuntime: ControllersRuntime | null = null;

export function configureControllersRuntime(runtime: ControllersRuntime): void {
  sourceDb = runtime.db;
  activeRuntime = { ...runtime, db: observeVaultCommits(runtime.db, (tables) => {
    if (sourceDb === runtime.db) notifyRuntimeTables(tables);
  }) };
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
  sourceDb = null;
}

export function resolveRuntimeUserId(fallback = 'local-user'): string {
  if (!activeRuntime) return fallback;
  return activeRuntime.getUserId() ?? fallback;
}

export function notifyRuntimeSync(domain: SyncTriggerDomain = 'all'): void {
  activeRuntime?.triggerSync?.(domain);
}

/** Schedule replication after a local commit. Legacy hosts may still schedule by domain. */
function notifyRuntimeTables(tables: readonly SyncTableName[]): void {
  if (activeRuntime?.triggerTables) activeRuntime.triggerTables(tables);
  else if (tables.every((t) => FINANCE_TABLE_NAMES.includes(t))) notifyRuntimeSync('finance');
  else if (tables.every((t) => FITNESS_TABLES.includes(t))) notifyRuntimeSync('fitness');
  else notifyRuntimeSync('all');
}

export async function publishExternalMutation(db: LocalDatabaseAdapter, tables: readonly SyncTableName[]): Promise<void> {
  if (!activeRuntime || (sourceDb !== db && activeRuntime.db !== db)) return;
  notifyRuntimeTables(tables);
  await activeRuntime.hydrateTables?.(tables);
}

/** Each reader returns the store fields backed by its table. */
export async function loadTableFields<S>(
  readers: Partial<Record<SyncTableName, () => Promise<Partial<S>>>>,
  tables?: readonly SyncTableName[]
): Promise<Partial<S>> {
  const selected = tables ?? Object.keys(readers) as SyncTableName[];
  const patches = await Promise.all(selected.map((table) => readers[table]?.()));
  return Object.assign({}, ...patches);
}
