import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  FinanceSyncEngine,
  FitnessSyncEngine,
  HabitsSyncEngine,
  REALTIME_SUPABASE_TABLES,
  SyncCoordinator,
  clearMissingColumnCache,
  clearMissingTableCache,
  createSyncEngine,
  upsertRowsWithColumnFallback,
  type ISynchronizer,
} from '../index';
import { createMemoryKv, createMockNetwork, createMockSupabase } from './mock-supabase';

describe('@habitflow/sync-engine', () => {
  const USER_ID = 'user-123';

  beforeEach(() => {
    clearMissingColumnCache();
    clearMissingTableCache();
  });

  it('pushes dirty records and clears isDirty without bumping generationCounter', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase({ userId: USER_ID });

    await db.habits.add({
      id: 'h-1',
      userId: USER_ID,
      name: 'Morning Run',
      category: 'health',
      targetDaysPerWeek: 7,
      archived: false,
      order: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T08:00:00.000Z',
    });

    const before = await db.habits.get('h-1');
    expect(before?.isDirty).toBe(true);
    expect(before?.generationCounter).toBe(1);

    const engine = new HabitsSyncEngine({ db, supabase: client });
    const result = await engine.sync(USER_ID);

    expect(result.pushed).toBe(1);
    expect(result.status).toBe('success');

    const after = await db.habits.get('h-1');
    expect(after?.isDirty).toBe(false);
    expect(after?.generationCounter).toBe(1);
    expect(getRows('habits')).toHaveLength(1);
    expect(getRows('habits')[0].name).toBe('Morning Run');
  });

  it('pulls remote records respecting generationCounter and updatedAt conflict rules', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase({ userId: USER_ID });

    await db.habits.put({
      id: 'h-gen',
      userId: USER_ID,
      name: 'Local Gen 3',
      category: 'health',
      targetDaysPerWeek: 7,
      archived: false,
      order: 0,
      isDirty: false,
      generationCounter: 3,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });

    await db.habits.put({
      id: 'h-ts',
      userId: USER_ID,
      name: 'Local Older Timestamp',
      category: 'health',
      targetDaysPerWeek: 7,
      archived: false,
      order: 1,
      isDirty: false,
      generationCounter: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    });

    getRows('habits').push(
      {
        id: 'h-gen',
        user_id: USER_ID,
        name: 'Stale Remote Gen 2',
        category: 'health',
        target_days: 7,
        is_archived: false,
        order_index: 0,
        generation_counter: 2,
        updated_at: '2026-01-02T12:00:00.000Z',
      },
      {
        id: 'h-ts',
        user_id: USER_ID,
        name: 'Newer Remote Same Gen',
        category: 'health',
        target_days: 7,
        is_archived: false,
        order_index: 1,
        generation_counter: 2,
        updated_at: '2026-01-02T12:00:00.000Z',
      }
    );

    const engine = new HabitsSyncEngine({ db, supabase: client });
    const res = await engine.sync(USER_ID);
    expect(res.pulled).toBe(1);

    const hGen = await db.habits.get('h-gen');
    expect(hGen?.name).toBe('Local Gen 3');

    const hTs = await db.habits.get('h-ts');
    expect(hTs?.name).toBe('Newer Remote Same Gen');
    expect(hTs?.isDirty).toBe(false);
  });

  it('merges concurrent cross-device fitnessDailyLogs with Math.max on waterMl and steps', async () => {
    const webDb = createMemoryDatabaseAdapter();
    const androidDb = createMemoryDatabaseAdapter();
    const { client } = createMockSupabase({ userId: USER_ID });

    const webFitness = new FitnessSyncEngine({ db: webDb, supabase: client });
    const androidFitness = new FitnessSyncEngine({ db: androidDb, supabase: client });

    // Web logs waterMl=2400, steps=3000 and syncs first
    await webDb.fitnessDailyLogs.add({
      id: 'log-web',
      userId: USER_ID,
      date: '2026-03-15',
      waterMl: 2400,
      steps: 3000,
      weightKg: 74.5,
      createdAt: '2026-03-15T08:00:00.000Z',
      updatedAt: '2026-03-15T10:00:00.000Z',
    });
    await webFitness.sync(USER_ID);

    // Android offline logs waterMl=1200, steps=9500 for the same date
    await androidDb.fitnessDailyLogs.add({
      id: 'log-android',
      userId: USER_ID,
      date: '2026-03-15',
      waterMl: 1200,
      steps: 9500,
      sleepHours: 7.5,
      createdAt: '2026-03-15T08:05:00.000Z',
      updatedAt: '2026-03-15T11:00:00.000Z',
    });

    // Android syncs -> merges Math.max(waterMl=2400, steps=9500) and pushes merged row
    await androidFitness.sync(USER_ID);
    const androidLog = (await androidDb.fitnessDailyLogs.whereEquals('userId', USER_ID))[0];
    expect(androidLog.waterMl).toBe(2400);
    expect(androidLog.steps).toBe(9500);
    expect(androidLog.weightKg).toBe(74.5);
    expect(androidLog.sleepHours).toBe(7.5);
    expect(androidLog.isDirty).toBe(false);

    // Web syncs again -> pulls merged row from Android
    await webFitness.sync(USER_ID);
    const webLog = (await webDb.fitnessDailyLogs.whereEquals('userId', USER_ID))[0];
    expect(webLog.waterMl).toBe(2400);
    expect(webLog.steps).toBe(9500);
    expect(webLog.sleepHours).toBe(7.5);
    expect(webLog.isDirty).toBe(false);
  });

  it('deleteOnTombstone deletes both remote and local finance rows', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase({ userId: USER_ID });

    getRows('finance_transactions').push({
      id: 'tx-del',
      user_id: USER_ID,
      title: 'Coffee',
      amount: 250,
      type: 'expense',
      category_id: 'cat-1',
      account_id: 'acc-1',
      date: '2026-03-10',
      month_key: '2026-03',
      generation_counter: 1,
      updated_at: '2026-03-10T09:00:00.000Z',
    });

    await db.financeTransactions.add({
      id: 'tx-del',
      userId: USER_ID,
      title: 'Coffee',
      amount: 250,
      type: 'expense',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-03-10',
      monthKey: '2026-03',
      deletedAt: '2026-03-10T10:00:00.000Z',
      createdAt: '2026-03-10T09:00:00.000Z',
      updatedAt: '2026-03-10T10:00:00.000Z',
    });

    const finance = new FinanceSyncEngine({ db, supabase: client });
    const res = await finance.sync(USER_ID);

    expect(res.status).toBe('success');
    expect(res.pushed).toBe(1);
    expect(getRows('finance_transactions')).toHaveLength(0);
    expect(await db.financeTransactions.get('tx-del')).toBeUndefined();
  });

  it('round-trips linkedGoalId <-> linked_goal_id on financeTransactions', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase({ userId: USER_ID });

    await db.financeTransactions.add({
      id: 'tx-goal-push',
      userId: USER_ID,
      title: 'Emergency Fund Deposit',
      amount: 5000,
      type: 'investment',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-12-26',
      monthKey: '2026-12',
      linkedGoalId: 'goal-1',
      createdAt: '2026-12-26T09:00:00.000Z',
      updatedAt: '2026-12-26T09:00:00.000Z',
    });

    getRows('finance_transactions').push({
      id: 'tx-goal-pull',
      user_id: USER_ID,
      title: 'Travel Fund Deposit',
      amount: 2500,
      type: 'investment',
      category_id: 'cat-1',
      account_id: 'acc-1',
      date: '2026-12-26',
      month_key: '2026-12',
      linked_goal_id: 'goal-2',
      generation_counter: 1,
      updated_at: '2026-12-26T10:00:00.000Z',
    });

    const finance = new FinanceSyncEngine({ db, supabase: client });
    const res = await finance.sync(USER_ID);
    expect(res.status).toBe('success');

    const pushed = getRows('finance_transactions').find((r) => r.id === 'tx-goal-push');
    expect(pushed?.linked_goal_id).toBe('goal-1');

    const pulled = await db.financeTransactions.get('tx-goal-pull');
    expect(pulled?.linkedGoalId).toBe('goal-2');
  });

  it('clears linked_goal_id to null in financeTransactions retryUpsert on 23503 FK error', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase({ userId: USER_ID });

    const originalFrom = client.from.bind(client);
    const upsertPayloads: Array<Record<string, unknown>> = [];
    client.from = ((table: string) => {
      const tableApi = originalFrom(table);
      if (table !== 'finance_transactions') return tableApi;
      return {
        ...tableApi,
        upsert: async (payload: any, opts?: any) => {
          upsertPayloads.push(payload);
          if (upsertPayloads.length === 1) {
            return {
              error: {
                code: '23503',
                message: 'insert or update on table "finance_transactions" violates foreign key constraint "finance_transactions_linked_goal_id_fkey"',
              },
            };
          }
          return tableApi.upsert(payload, opts);
        },
      };
    }) as any;

    await db.financeTransactions.add({
      id: 'tx-goal-fk-23503',
      userId: USER_ID,
      title: 'Orphaned Goal Deposit',
      amount: 3000,
      type: 'investment',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-12-26',
      monthKey: '2026-12',
      linkedGoalId: 'goal-missing-remote',
      createdAt: '2026-12-26T09:00:00.000Z',
      updatedAt: '2026-12-26T09:00:00.000Z',
    });

    const finance = new FinanceSyncEngine({ db, supabase: client });
    const res = await finance.sync(USER_ID);
    expect(res.status).toBe('success');
    expect(res.pushed).toBe(1);
    expect(upsertPayloads).toHaveLength(2);
    expect(upsertPayloads[0].linked_goal_id).toBe('goal-missing-remote');
    expect(upsertPayloads[1].linked_goal_id).toBeNull();
    expect(getRows('finance_transactions')[0].linked_goal_id).toBeNull();
    expect((await db.financeTransactions.get('tx-goal-fk-23503'))?.isDirty).toBe(false);
  });

  it('upsertRowsWithColumnFallback strips missing PGRST204 columns and succeeds on retry', async () => {
    const { client, getRows } = createMockSupabase({
      userId: USER_ID,
      missingColumns: { habits: ['anchor_block', 'auto_track_rule'] },
    });

    const { error } = await upsertRowsWithColumnFallback(client, 'habits', {
      id: 'h-fallback',
      user_id: USER_ID,
      name: 'Read',
      anchor_block: 'morning',
      auto_track_rule: { type: 'manual' },
    });

    expect(error).toBeNull();
    expect(getRows('habits')).toHaveLength(1);
    expect(getRows('habits')[0]).toEqual({
      id: 'h-fallback',
      user_id: USER_ID,
      name: 'Read',
    });
  });

  it('SyncCoordinator isolates failures and reports healthy / degraded / failed', async () => {
    const okSync: ISynchronizer = {
      domainName: 'habits',
      sync: async () => ({ pushed: 2, pulled: 1, status: 'success' }),
    };
    const failSync: ISynchronizer = {
      domainName: 'finance',
      sync: async () => {
        throw new Error('Network boom');
      },
    };

    const degraded = await new SyncCoordinator([okSync, failSync]).syncAll(USER_ID);
    expect(degraded.globalStatus).toBe('degraded');
    expect(degraded.details.habits.status).toBe('success');
    expect(degraded.details.finance.status).toBe('failed');

    const failed = await new SyncCoordinator([failSync]).syncAll(USER_ID);
    expect(failed.globalStatus).toBe('failed');
  });

  it('createSyncEngine manages outbox queue, 27-table realtime channel, syncAll, and dispose', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const network = createMockNetwork(false);
    const { client, realtimeHandlers, removedChannels, getRows } = createMockSupabase({
      userId: USER_ID,
    });

    const engine = createSyncEngine({
      db,
      kv,
      network,
      supabase: client,
      realtimeDebounceMs: 10,
      domainTriggerDebounceMs: 10,
    });

    await engine.authReady;
    expect(engine.getUserId()).toBe(USER_ID);
    expect(realtimeHandlers).toHaveLength(REALTIME_SUPABASE_TABLES.length);
    expect(REALTIME_SUPABASE_TABLES).toHaveLength(27);

    // Queue operation while offline -> persisted in kv
    await engine.queueOperation({
      type: 'update',
      table: 'habits',
      data: { id: 'h-queued', user_id: USER_ID, name: 'Queued Habit' },
    });
    expect(engine.getPendingOperations()).toHaveLength(1);
    expect(kv.store.get('habit_sync_pending')).toContain('h-queued');

    // Come back online -> syncAll coalesces with onOnline sync and flushes queue
    network.setOnline(true);
    const report = await engine.syncAll();
    expect(report?.globalStatus).toBe('healthy');
    expect(engine.getPendingOperations()).toHaveLength(0);
    expect(getRows('habits').some((r) => r.id === 'h-queued')).toBe(true);
    expect(kv.store.get(`habit_sync_last_at_${USER_ID}`)).toBeTruthy();

    engine.dispose();
    expect(removedChannels).toHaveLength(1);
  });

  it('surfaces failing domain diagnostics in SyncStatus when syncAll fails', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const network = createMockNetwork(true);
    const { client } = createMockSupabase({ userId: USER_ID });

    const originalFrom = client.from.bind(client);
    client.from = () => {
      throw new Error('no such savepoint: hf_tx_1');
    };

    const statuses: string[] = [];
    const engine = createSyncEngine({
      db,
      kv,
      network,
      supabase: client,
      realtimeDebounceMs: 10,
      domainTriggerDebounceMs: 10,
      onStatusChange: (status) => {
        if (status.type === 'error') {
          statuses.push(status.message);
        }
      },
    });

    await engine.authReady;
    const report = await engine.syncAll();
    expect(report?.globalStatus).toBe('failed');
    expect(statuses.some((msg) => msg.includes('no such savepoint: hf_tx_1'))).toBe(true);

    client.from = originalFrom;
    engine.dispose();
  });
  it('keeps a local tombstone across failed pushes and removes it only after the owned remote delete succeeds', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows } = createMockSupabase();
    getRows('habits').push({ id: 'gone', user_id: USER_ID }, { id: 'gone', user_id: 'other' });
    await db.habits.add({ id: 'gone', userId: USER_ID, deletedAt: new Date().toISOString() });
    const sync = new HabitsSyncEngine({ db, supabase: client });
    const failOnce = vi.spyOn(client, 'from').mockImplementationOnce(() => { throw new Error('Network interrupted'); });
    await expect(sync.sync(USER_ID)).rejects.toThrow('Network interrupted');
    expect(await db.habits.getDirty(USER_ID)).toHaveLength(1);
    expect(await db.habits.getActive(USER_ID)).toHaveLength(0);
    failOnce.mockRestore();
    await sync.sync(USER_ID);
    expect(await db.habits.get('gone')).toBeUndefined();
    expect(getRows('habits')).toEqual([{ id: 'gone', user_id: 'other' }]);
  });

  it('coalesces mutation and realtime requests to their selected tables and publishes completed pulls', async () => {
    const db = createMemoryDatabaseAdapter();
    const { client, getRows, realtimeHandlers } = createMockSupabase({ userId: USER_ID });
    const from = vi.spyOn(client, 'from');
    const onSyncComplete = vi.fn();
    const engine = createSyncEngine({ db, kv: createMemoryKv(), network: createMockNetwork(), supabase: client,
      domainTriggerDebounceMs: 5, realtimeDebounceMs: 5, onSyncComplete });
    try {
      await engine.authReady;
      engine.triggerTables(['financeTransactions']);
      engine.triggerTables(['financeAccounts', 'financeTransactions']);
      await vi.waitFor(() => expect(onSyncComplete).toHaveBeenCalledTimes(1));
      expect(from.mock.calls.map(([table]) => table).sort()).toEqual(['finance_accounts', 'finance_transactions']);
      from.mockClear();
      getRows('finance_accounts').push({ id: 'new', user_id: USER_ID, name: 'Savings', balance: 100 });
      realtimeHandlers.find((h) => h.table === 'finance_accounts')!.cb();
      await vi.waitFor(() => expect(onSyncComplete).toHaveBeenCalledTimes(2));
      expect(from.mock.calls.map(([table]) => table)).toEqual(['finance_accounts']);
      expect(onSyncComplete.mock.lastCall?.[0].changedTables).toEqual(['financeAccounts']);
      expect((await db.financeAccounts.get('new'))?.name).toBe('Savings');
      getRows('finance_accounts').splice(0);
      realtimeHandlers.find((h) => h.table === 'finance_accounts')!.cb({ eventType: 'DELETE', old: { id: 'new' } });
      await vi.waitFor(() => expect(onSyncComplete).toHaveBeenCalledTimes(3));
      expect(await db.financeAccounts.get('new')).toBeUndefined();
      expect(onSyncComplete.mock.lastCall?.[0].changedTables).toEqual(['financeAccounts']);
    } finally {
      engine.dispose();
    }
  });

});
