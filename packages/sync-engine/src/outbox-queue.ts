/* eslint-disable @typescript-eslint/no-explicit-any */
import { generateUuid, type KeyValueStorageAdapter } from '@habitflow/core';
import { upsertRowsWithColumnFallback } from './column-fallback';
import type { PendingOperation, SupabaseClientLike, SyncLogger } from './types';

const PENDING_OPS_KEY = 'habit_sync_pending';
const MAX_RETRY_ATTEMPTS = 3;

export interface OutboxQueue {
  load(): Promise<void>;
  list(): PendingOperation[];
  clear(): Promise<void>;
  enqueue(op: Omit<PendingOperation, 'id' | 'timestamp' | 'retryCount'>): Promise<PendingOperation>;
  flush(userId: string | null, isOnline: boolean): Promise<void>;
}

export function createOutboxQueue(
  kv: KeyValueStorageAdapter,
  supabase: SupabaseClientLike,
  logger: SyncLogger
): OutboxQueue {
  const ops = new Map<string, PendingOperation>();

  async function save(): Promise<void> {
    try {
      await kv.setItem(PENDING_OPS_KEY, JSON.stringify(Array.from(ops.values())));
    } catch (err) {
      logger.warn('[SyncEngine] Failed to persist pending operations', err);
    }
  }

  async function execute(op: PendingOperation): Promise<void> {
    if (op.type === 'delete') {
      const { error } = await (supabase.from(op.table) as any).delete().eq('id', op.data.id);
      if (error) throw error;
      return;
    }

    const onConflict =
      op.table === 'completions'
        ? 'habit_id,date'
        : op.table === 'mood_logs'
          ? 'user_id,date'
          : undefined;
    const { error } = await upsertRowsWithColumnFallback(supabase, op.table, op.data, {
      onConflict,
      logger,
    });
    if (error) throw error;
  }

  return {
    async load(): Promise<void> {
      try {
        const raw = await kv.getItem(PENDING_OPS_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as PendingOperation[];
        if (Array.isArray(parsed)) {
          for (const op of parsed) ops.set(op.id, op);
        }
      } catch (err) {
        logger.warn('[SyncEngine] Failed to load pending operations', err);
      }
    },

    list: () => Array.from(ops.values()),

    async clear(): Promise<void> {
      ops.clear();
      await save();
    },

    async enqueue(
      op: Omit<PendingOperation, 'id' | 'timestamp' | 'retryCount'>
    ): Promise<PendingOperation> {
      const operation: PendingOperation = {
        ...op,
        id: generateUuid(),
        timestamp: Date.now(),
        retryCount: 0,
      };
      ops.set(operation.id, operation);
      await save();
      return operation;
    },

    async flush(userId: string | null, isOnline: boolean): Promise<void> {
      if (ops.size === 0 || !userId || !isOnline) return;
      const ordered = Array.from(ops.values()).sort((a, b) => a.timestamp - b.timestamp);

      for (const op of ordered) {
        try {
          await execute(op);
          ops.delete(op.id);
        } catch (err) {
          op.retryCount++;
          logger.warn(`[SyncEngine] Pending op ${op.id} failed (attempt ${op.retryCount})`, err);
          if (op.retryCount >= MAX_RETRY_ATTEMPTS) ops.delete(op.id);
        }
      }
      await save();
    },
  };
}
