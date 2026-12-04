/* eslint-disable @typescript-eslint/no-explicit-any */
import { DEXIE_TO_SUPABASE_TABLE, type SupabaseTableName } from '@habitflow/storage';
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
const DEFAULT_DOMAIN_TRIGGER_DEBOUNCE_MS = 400;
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
  const fitnessSync = new FitnessSyncEngine(deps);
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
  let financeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let fitnessDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  const pendingRealtimeTables = new Set<SupabaseTableName>();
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

  function scheduleRealtimeSync(table: SupabaseTableName): void {
    if (disposed) return;
    pendingRealtimeTables.add(table);
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);

    realtimeDebounceTimer = setTimeout(async () => {
      if (disposed || !userId || !online) return;
      const tables = Array.from(pendingRealtimeTables);
      pendingRealtimeTables.clear();

      const ran = new Set<ISynchronizer>();
      for (const tbl of tables) {
        const synchronizer = tableToSynchronizer[tbl];
        if (!synchronizer || ran.has(synchronizer)) continue;
        ran.add(synchronizer);
        try {
          await synchronizer.sync(userId);
        } catch (err) {
          logger.error(`[SyncEngine] Realtime sync failed for ${tbl}`, err);
        }
      }

      if (config.onRealtimeTablesSynced) await config.onRealtimeTablesSynced(tables);
      notifyStatus({ type: 'success', message: 'Data updated', syncedAt: new Date() });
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
        () => scheduleRealtimeSync(table)
      );
    }

    realtimeChannel = channel.subscribe((status: string) => {
      logger.info(`[SyncEngine] Realtime subscription status: ${status}`);
    });
  }

  function handleUserChange(nextUserId: string | null): void {
    if (nextUserId === userId) return;
    userId = nextUserId;
    if (userId) {
      setupRealtime();
      void syncAll();
    } else {
      cleanupRealtime();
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

  async function runSyncCycle(): Promise<SyncReport | null> {
    syncing = true;
    notifyStatus({ type: 'syncing', message: 'Starting sync...', progress: 0 });

    try {
      await outbox.flush(userId, online);

      const coordinator = new SyncCoordinator(
        [...createCoreSynchronizers(deps), financeSync, fitnessSync],
        { logger }
      );
      const report = await coordinator.syncAll(userId);
      const syncedAt = new Date();

      await kv.setItem(`habit_sync_last_at_${userId}`, syncedAt.toISOString());
      config.onSyncComplete?.(report);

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
      inFlightSync = null;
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
    inFlightSync = runSyncCycle();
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

  function triggerFinanceSync(): void {
    if (disposed) return;
    if (financeDebounceTimer) clearTimeout(financeDebounceTimer);
    financeDebounceTimer = setTimeout(async () => {
      await authReady;
      if (disposed || !userId || !online) return;
      try {
        await financeSync.sync(userId);
      } catch (err) {
        logger.warn('[SyncEngine] triggerFinanceSync failed', err);
      }
    }, domainTriggerDebounceMs);
  }

  function triggerFitnessSync(): void {
    if (disposed) return;
    if (fitnessDebounceTimer) clearTimeout(fitnessDebounceTimer);
    fitnessDebounceTimer = setTimeout(async () => {
      await authReady;
      if (disposed || !userId || !online) return;
      try {
        await fitnessSync.sync(userId);
      } catch (err) {
        logger.warn('[SyncEngine] triggerFitnessSync failed', err);
      }
    }, domainTriggerDebounceMs);
  }

  function dispose(): void {
    disposed = true;
    if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
    if (financeDebounceTimer) clearTimeout(financeDebounceTimer);
    if (fitnessDebounceTimer) clearTimeout(fitnessDebounceTimer);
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
    triggerFinanceSync,
    triggerFitnessSync,
    onSyncStatusChange: (cb) => {
      statusListeners.add(cb);
      return () => {
        statusListeners.delete(cb);
      };
    },
    dispose,
  };
}
