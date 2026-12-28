/* eslint-disable @typescript-eslint/no-explicit-any */
import { DEXIE_TO_SUPABASE_TABLE, SUPABASE_TO_DEXIE_TABLE, FINANCE_TABLE_NAMES, FITNESS_TABLES, type SupabaseTableName, type SyncTableName } from '@habitflow/storage';
import {
  CompletionsSyncEngine,
  GoalsSyncEngine,
  HabitsSyncEngine,
  MilestonesSyncEngine,
  MoodLogsSyncEngine,
  TasksSyncEngine,
  UserSettingsSyncEngine,
  createCoreSynchronizers,
} from './engines/core-sync';
import { FinanceSyncEngine } from './engines/finance-sync';
import { FitnessSyncEngine } from './engines/fitness-sync';
import { createOutboxQueue } from './outbox-queue';
import { SyncCoordinator } from './sync-coordinator';
import {
  type ISynchronizer,
  type PendingOperation,
  type SyncEngineConfig,
  type SyncEngineInstance,
  type SyncReport,
  type SyncStatus,
  noopSyncLogger,
} from './types';

const DEFAULT_REALTIME_DEBOUNCE_MS = 1000;
const DEFAULT_DOMAIN_TRIGGER_DEBOUNCE_MS = 500;
const DEFAULT_RESUME_COOLDOWN_MS = 60_000;

function formatSyncFailureMessage(report: SyncReport): string {
  const failures = Object.entries(report.details)
    .filter(([, detail]) => detail.status === 'failed')
    .map(([domain, detail]) => (detail.error ? `${domain}: ${detail.error}` : domain));

  if (failures.length === 0) {
    return 'Sync failed - will retry';
  }

  const summary = failures.slice(0, 2).join('; ');
  const suffix = failures.length > 2 ? ` (+${failures.length - 2} more)` : '';
  return `Sync failed (${summary}${suffix})`;
}

export const REALTIME_SUPABASE_TABLES: readonly SupabaseTableName[] = Object.values(
  DEXIE_TO_SUPABASE_TABLE
);

export function createSyncEngine(config: SyncEngineConfig): SyncEngineInstance {
  const { db, kv, network, supabase } = config;
  const logger = config.logger ?? noopSyncLogger;
  const realtimeDebounceMs = config.realtimeDebounceMs ?? DEFAULT_REALTIME_DEBOUNCE_MS;
  const domainTriggerDebounceMs =
    config.domainTriggerDebounceMs ?? DEFAULT_DOMAIN_TRIGGER_DEBOUNCE_MS;
  const resumeSyncCooldownMs = config.resumeSyncCooldownMs ?? DEFAULT_RESUME_COOLDOWN_MS;

  const deps = { db, supabase, logger };
  const financeSync = new FinanceSyncEngine(deps);
  const fitnessSync = new FitnessSyncEngine({ ...deps, kv });
  const outbox = createOutboxQueue(kv, supabase, logger);

  const tableToSynchronizer: Record<SupabaseTableName, ISynchronizer> = {
    habits: new HabitsSyncEngine(deps),
    completions: new CompletionsSyncEngine(deps),
    goals: new GoalsSyncEngine(deps),
    milestones: new MilestonesSyncEngine(deps),
    user_settings: new UserSettingsSyncEngine(deps),
    tasks: new TasksSyncEngine(deps),
    mood_logs: new MoodLogsSyncEngine(deps),
    finance_categories: financeSync,
    finance_accounts: financeSync,
    finance_transactions: financeSync,
    finance_budgets: financeSync,
    monthly_commitments: financeSync,
    debt_records: financeSync,
    debt_installments: financeSync,
    emi_trackers: financeSync,
    finance_sip_plans: financeSync,
    finance_categorization_rules: financeSync,
    finance_recurring_bills: financeSync,
    finance_net_worth_snapshots: financeSync,
    credit_card_statements: financeSync,
    fitness_profiles: fitnessSync,
    fitness_daily_logs: fitnessSync,
    meal_templates: fitnessSync,
    meal_logs: fitnessSync,
    workout_sessions: fitnessSync,
    workout_templates: fitnessSync,
    supplement_inventory: fitnessSync,
    supplement_logs: fitnessSync,
  };

  let userId: string | null = config.userId ?? null;
  let online = network.isOnline();
  let syncing = false;
  let inFlightSync: Promise<SyncReport | null> | null = null;
  let disposed = false;
  let lastResumeSyncAt = 0;

  let realtimeChannel: any = null;
  let authSubscription: { unsubscribe: () => void } | null = null;
  let realtimeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let mutationTimer: ReturnType<typeof setTimeout> | null = null;
  const pendingRealtimeTables = new Set<SupabaseTableName>();
  const pendingDeletes = new Map<SyncTableName, Set<string>>();
  const pendingMutations = new Set<SyncTableName>();
  let tail: Promise<unknown> = Promise.resolve();

  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  }
  const statusListeners = new Set<(status: SyncStatus) => void>();
  if (config.onStatusChange) statusListeners.add(config.onStatusChange);

  function notifyStatus(status: SyncStatus): void {
    for (const listener of statusListeners) {
      try {
        listener(status);
      } catch (err) {
        logger.error('[SyncEngine] Status listener error', err);
      }
    }
  }

  function cleanupRealtime(): void {
    if (realtimeChannel) {
      supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  }

  async function syncTables(
    tables: readonly SyncTableName[], realtime: boolean,
    deletes: ReadonlyMap<SyncTableName, ReadonlySet<string>> = new Map()
  ): Promise<void> {
    await authReady;
    const owner = userId;
    if (!owner || disposed || !online || !tables.length) return;
    await serialize(async () => {
      if (owner !== userId || disposed || !online) return;
      const removed: SyncTableName[] = [];
      for (const [table, ids] of deletes) {
        const changed = await db.transaction([table], async (tx) => {
          const records = tx.getTable(table);
          let count = 0;
          for (const id of ids) {
            const row = await records.get(id);
            if (row?.userId === owner && !row.isDirty) {
              await records.delete(id);
              count++;
            }
          }
          return count;
        });
        if (changed) removed.push(table);
      }
      const selected = new Set(tables);
      const synchronizers: ISynchronizer[] = [];
      for (const [local, remote] of Object.entries(DEXIE_TO_SUPABASE_TABLE)) {
        if (!selected.has(local as SyncTableName)) continue;
        const sync = tableToSynchronizer[remote];
        if (sync !== financeSync && sync !== fitnessSync) synchronizers.push(sync);
      }
      for (const [sync, names] of [[financeSync, FINANCE_TABLE_NAMES], [fitnessSync, FITNESS_TABLES]] as const) {
        const subset = names.filter((t) => selected.has(t));
        if (subset.length) synchronizers.push({ domainName: sync.domainName, sync: (uid) => sync.sync(uid, subset) });
      }
      const report = await new SyncCoordinator(synchronizers, { logger }).syncAll(owner);
      if (disposed || owner !== userId) return;
      if (removed.length) report.changedTables = [...new Set([...removed, ...(report.changedTables ?? [])])];
      await config.onSyncComplete?.(report);
      if (realtime) await config.onRealtimeTablesSynced?.(tables.map((t) => DEXIE_TO_SUPABASE_TABLE[t]));
      if (report.globalStatus === 'healthy') {
        notifyStatus({ type: 'success', message: 'Data updated', syncedAt: new Date() });
      } else {
        notifyStatus({ type: 'error', message: formatSyncFailureMessage(report), retryable: true });
      }
    });
  }

  function scheduleRealtimeSync(table: SupabaseTableName, deletedId?: string): void {
    if (disposed) return;
    pendingRealtimeTables.add(table);
    if (deletedId) {
      const local = SUPABASE_TO_DEXIE_TABLE[table];
      const ids = pendingDeletes.get(local) ?? new Set<string>();
      ids.add(deletedId);
      pendingDeletes.set(local, ids);
    }
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    realtimeDebounceTimer = setTimeout(() => {
      const tables = Array.from(pendingRealtimeTables, (name) => SUPABASE_TO_DEXIE_TABLE[name]);
      pendingRealtimeTables.clear();
      const deletes = new Map(pendingDeletes);
      pendingDeletes.clear();
      void syncTables(tables, true, deletes).catch((err) => logger.error('[SyncEngine] Realtime sync failed', err));
    }, realtimeDebounceMs);
  }

  function setupRealtime(): void {
    if (disposed || !userId || realtimeChannel) return;
    let channel: any = supabase.channel('db-changes');
    const filter = `user_id=eq.${userId}`;

    for (const table of REALTIME_SUPABASE_TABLES) {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter },
        (payload?: { eventType?: string; old?: { id?: string } }) => {
          if (filter === `user_id=eq.${userId}`) {
            scheduleRealtimeSync(table, payload?.eventType === 'DELETE' ? payload.old?.id : undefined);
          }
        }
      );
    }

    realtimeChannel = channel.subscribe((status: string) => {
      logger.info(`[SyncEngine] Realtime subscription status: ${status}`);
    });
  }

  function handleUserChange(nextUserId: string | null): void {
    if (nextUserId === userId) return;
    cleanupRealtime();
    pendingRealtimeTables.clear();
    pendingDeletes.clear();
    pendingMutations.clear();
    userId = nextUserId;
    if (userId) {
      setupRealtime();
      void tail.then(() => syncAll());
    } else {
      void outbox.clear();
    }
  }

  async function initAuthAndQueue(): Promise<void> {
    await outbox.load();
    if (config.userId === undefined && supabase.auth?.getSession) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        userId = session?.user?.id ?? null;
      } catch (err) {
        logger.warn('[SyncEngine] Failed to resolve auth session', err);
      }
    }

    if (supabase.auth?.onAuthStateChange) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (!disposed) handleUserChange(session?.user?.id ?? null);
      });
      authSubscription = data.subscription;
    }

    if (userId && !disposed) setupRealtime();
  }

  const authReady = initAuthAndQueue();

  const unsubOnline = network.onOnline(() => {
    if (disposed) return;
    online = true;
    void syncAll();
  });

  const unsubOffline = network.onOffline?.(() => {
    if (disposed) return;
    online = false;
    notifyStatus({ type: 'idle', message: 'Offline - changes will sync when online' });
  });

  const unsubForeground = network.onForeground(() => {
    if (disposed || !online || !userId || syncing || inFlightSync) return;
    const now = Date.now();
    if (now - lastResumeSyncAt < resumeSyncCooldownMs) return;
    lastResumeSyncAt = now;
    void syncAll();
  });

  async function runSyncCycle(owner: string): Promise<SyncReport | null> {
    if (disposed || owner !== userId || !online) return null;
    syncing = true;
    notifyStatus({ type: 'syncing', message: 'Starting sync...', progress: 0 });

    try {
      await outbox.flush(owner, online);

      const coordinator = new SyncCoordinator(
        [...createCoreSynchronizers(deps), financeSync, fitnessSync],
        { logger }
      );
      const report = await coordinator.syncAll(owner);
      if (disposed || owner !== userId) return null;
      const syncedAt = new Date();

      await kv.setItem(`habit_sync_last_at_${userId}`, syncedAt.toISOString());
      await config.onSyncComplete?.(report);

      if (report.globalStatus === 'failed') {
        notifyStatus({
          type: 'error',
          message: formatSyncFailureMessage(report),
          retryable: true,
        });
      } else {
        if (report.globalStatus === 'degraded') {
          logger.warn('[SyncEngine] Sync completed with partial domain errors', report.details);
        }
        notifyStatus({ type: 'success', message: 'All data synced', syncedAt });
      }
      return report;
    } catch (err) {
      logger.error('[SyncEngine] syncAll failed', err);
      const detail = err instanceof Error && err.message ? `: ${err.message}` : ' - will retry';
      notifyStatus({ type: 'error', message: `Sync failed${detail}`, retryable: true });
      return null;
    } finally {
      syncing = false;
    }
  }

  async function syncAll(): Promise<SyncReport | null> {
    await authReady;
    if (disposed || !userId) return null;
    if (!online) {
      notifyStatus({ type: 'idle', message: 'Offline - waiting for connection' });
      return null;
    }
    if (inFlightSync) return inFlightSync;
    const owner = userId;
    inFlightSync = serialize(() => runSyncCycle(owner)).finally(() => { inFlightSync = null; });
    return inFlightSync;
  }

  async function queueOperation(
    op: Omit<PendingOperation, 'id' | 'timestamp' | 'retryCount'>
  ): Promise<void> {
    await outbox.enqueue(op);
    if (online && !syncing && userId) {
      await outbox.flush(userId, online);
    }
  }

  function triggerTables(tables: readonly SyncTableName[]): void {
    if (disposed) return;
    for (const table of tables) pendingMutations.add(table);
    if (mutationTimer) clearTimeout(mutationTimer);
    mutationTimer = setTimeout(() => {
      const batch = [...pendingMutations];
      pendingMutations.clear();
      void syncTables(batch, false).catch((err) => logger.error('[SyncEngine] Mutation sync failed', err));
    }, domainTriggerDebounceMs);
  }

  function dispose(): void {
    disposed = true;
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    if (mutationTimer) clearTimeout(mutationTimer);
    cleanupRealtime();
    authSubscription?.unsubscribe();
    authSubscription = null;
    unsubOnline();
    unsubOffline?.();
    unsubForeground();
    statusListeners.clear();
  }

  return {
    authReady,
    getUserId: () => userId,
    setUserId: (nextId) => handleUserChange(nextId),
    isOnline: () => online,
    isSyncing: () => syncing,
    getPendingOperations: () => outbox.list(),
    queueOperation,
    processPendingOperations: () => outbox.flush(userId, online),
    syncAll,
    triggerTables,
    triggerFinanceSync: () => triggerTables(FINANCE_TABLE_NAMES),
    triggerFitnessSync: () => triggerTables(FITNESS_TABLES),
    onSyncStatusChange: (cb) => {
      statusListeners.add(cb);
      return () => {
        statusListeners.delete(cb);
      };
    },
    dispose,
  };
}
