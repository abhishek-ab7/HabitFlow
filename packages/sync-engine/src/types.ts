import type { KeyValueStorageAdapter, NetworkLifecycleAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter, SupabaseTableName, SyncTableName } from '@habitflow/storage';
import type { SupabaseClient } from '@supabase/supabase-js';

export type SyncDomainStatus = 'success' | 'partial_failure';

export interface SyncDomainResult {
  pushed: number;
  pulled: number;
  status: SyncDomainStatus;
  errors?: string[];
  changedTables?: SyncTableName[];
}

export interface ISynchronizer {
  readonly domainName: string;
  sync(userId: string): Promise<SyncDomainResult>;
}

export interface SyncDomainReportDetail {
  status: 'success' | 'failed';
  error?: string;
  pushed: number;
  pulled: number;
}

export interface SyncReport {
  timestamp: string;
  globalStatus: 'healthy' | 'degraded' | 'failed';
  details: Record<string, SyncDomainReportDetail>;
  changedTables?: SyncTableName[];
}

export type SyncStatus =
  | { type: 'idle'; message?: string }
  | { type: 'syncing'; message: string; progress?: number }
  | { type: 'success'; message: string; syncedAt?: Date }
  | { type: 'error'; message: string; retryable?: boolean };

export interface PendingOperation {
  id: string;
  type: 'create' | 'update' | 'delete';
  table: SupabaseTableName;
  data: Record<string, unknown>;
  timestamp: number;
  retryCount: number;
}

export interface SyncLogger {
  info(message: string, data?: unknown): void;
  warn(message: string, data?: unknown): void;
  error(message: string, data?: unknown): void;
}

export type SupabaseClientLike = Pick<SupabaseClient, 'from' | 'channel' | 'removeChannel'> & {
  auth?: {
    getSession: () => Promise<{ data: { session: { user: { id: string } } | null } }>;
    onAuthStateChange?: (
      callback: (event: string, session: { user: { id: string } } | null) => void
    ) => { data: { subscription: { unsubscribe: () => void } } };
  };
};

export interface SyncEngineConfig {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  network: NetworkLifecycleAdapter;
  supabase: SupabaseClientLike;
  logger?: SyncLogger;
  userId?: string | null;
  realtimeDebounceMs?: number;
  domainTriggerDebounceMs?: number;
  resumeSyncCooldownMs?: number;
  onStatusChange?: (status: SyncStatus) => void;
  onSyncComplete?: (report: SyncReport) => void | Promise<void>;
  onRealtimeTablesSynced?: (tables: SupabaseTableName[]) => void | Promise<void>;
}

export interface SyncEngineInstance {
  readonly authReady: Promise<void>;
  getUserId(): string | null;
  setUserId(userId: string | null): void;
  isOnline(): boolean;
  isSyncing(): boolean;
  getPendingOperations(): PendingOperation[];
  queueOperation(op: Omit<PendingOperation, 'id' | 'timestamp' | 'retryCount'>): Promise<void>;
  processPendingOperations(): Promise<void>;
  syncAll(): Promise<SyncReport | null>;
  triggerTables(tables: readonly SyncTableName[]): void;
  triggerFinanceSync(): void;
  triggerFitnessSync(): void;
  onSyncStatusChange(callback: (status: SyncStatus) => void): () => void;
  dispose(): void;
}

export const noopSyncLogger: SyncLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};
