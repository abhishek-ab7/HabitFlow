import { createVaultOpener } from '../open-android-db';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEXIE_TO_SUPABASE_TABLE,
  SYNC_TABLE_NAMES,
} from '@habitflow/storage';
import { runStorageAdapterParityTests } from '@habitflow/storage/testing';
import {
  FitnessSyncEngine,
  clearMissingColumnCache,
  clearMissingTableCache,
  type SupabaseClientLike,
} from '@habitflow/sync-engine';
import {
  createBetterSqliteDriver,
  createSqliteDatabaseAdapter,
  createSqliteKvAdapter,
  runSqliteMigrations,
} from '../index';

function openInMemorySqlite() {
  const rawDb = new Database(':memory:');
  const driver = createBetterSqliteDriver(rawDb);
  runSqliteMigrations(driver);
  const db = createSqliteDatabaseAdapter(driver);
  const kv = createSqliteKvAdapter(driver, db);
  return { rawDb, driver, db, kv };
}

function createInMemorySupabaseMock(userId: string): {
  client: SupabaseClientLike;
  getRows: (table: string) => Record<string, any>[];
} {
  const tables = new Map<string, Record<string, any>[]>();
  const getRows = (table: string) => {
    let rows = tables.get(table);
    if (!rows) {
      rows = [];
      tables.set(table, rows);
    }
    return rows;
  };

  const client: SupabaseClientLike = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: userId } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: ((table: string) => ({
      select: () => {
        const filters: Array<(row: any) => boolean> = [];
        const query: any = {
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return query;
          },
          gt: (col: string, val: any) => {
            filters.push((r) => String(r[col] ?? '') > String(val));
            return query;
          },
          maybeSingle: async () => {
            const matched = getRows(table).filter((r) => filters.every((fn) => fn(r)));
            return { data: matched[0] ?? null, error: null };
          },
          then: (resolve: (val: any) => void) => {
            const matched = getRows(table).filter((r) => filters.every((fn) => fn(r)));
            resolve({ data: matched.map((r) => ({ ...r })), error: null });
          },
        };
        return query;
      },
      upsert: async (payload: any, opts?: { onConflict?: string }) => {
        const incoming = Array.isArray(payload) ? payload : [payload];
        const rows = getRows(table);
        const conflictCols = (opts?.onConflict ?? 'id').split(',').map((c) => c.trim());
        for (const row of incoming) {
          const idx = rows.findIndex((existing) =>
            conflictCols.every((c) => existing[c] !== undefined && existing[c] === row[c])
          );
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...row };
          } else {
            rows.push({ ...row });
          }
        }
        return { error: null };
      },
      delete: () => {
        const filters: Array<(row: any) => boolean> = [];
        const delQuery: any = {
          eq: (col: string, val: any) => {
            filters.push((r) => r[col] === val);
            return delQuery;
          },
          then: (resolve: (val: any) => void) => {
            const remaining = getRows(table).filter((r) => !filters.every((fn) => fn(r)));
            tables.set(table, remaining);
            resolve({ error: null });
          },
        };
        return delQuery;
      },
    })) as any,
    channel: (() => ({
      on: () => ({}),
      subscribe: () => ({}),
    })) as any,
    removeChannel: (async () => 'ok') as any,
  };

  return { client, getRows };
}

// 1. Canonical 27-table LocalDatabaseAdapter parity suite
const openRawDbs: Database.Database[] = [];
afterEach(() => {
  while (openRawDbs.length > 0) {
    openRawDbs.pop()?.close();
  }
});

runStorageAdapterParityTests('Expo SQLite Adapter (better-sqlite3)', () => {
  const { rawDb, db } = openInMemorySqlite();
  openRawDbs.push(rawDb);
  return db;
});

// 2. Schema, migrations, nested JSON roundtrip, and KV adapter tests
describe('Android SQLite schema, migrations, and KV adapter', () => {
  it('creates all 28 synced tables plus _sync_outbox and _kv_meta idempotently', () => {
    const { rawDb, driver } = openInMemorySqlite();
    openRawDbs.push(rawDb);

    // Re-running migrations must be idempotent
    expect(() => runSqliteMigrations(driver)).not.toThrow();

    const rows = driver.all<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`
    );
    const tableNames = new Set(rows.map((r) => r.name));

    for (const syncName of SYNC_TABLE_NAMES) {
      expect(tableNames.has(DEXIE_TO_SUPABASE_TABLE[syncName])).toBe(true);
    }
    expect(tableNames.has('_sync_outbox')).toBe(true);
    expect(tableNames.has('_kv_meta')).toBe(true);
    expect(tableNames.size).toBe(30);
  });

  it('indexes an unversioned vault without replacing its rows and skips DDL on the next wake', async () => {
    const { rawDb, driver, db } = openInMemorySqlite();
    openRawDbs.push(rawDb);
    await db.habits.add({ id: 'old', userId: 'owner' });
    driver.exec('DROP INDEX idx_habits_user_id_is_dirty; PRAGMA user_version = 0');
    runSqliteMigrations(driver);
    expect(await db.habits.get('old')).toMatchObject({ id: 'old', generationCounter: 1 });
    const plan = driver.all<{ detail: string }>(
      'EXPLAIN QUERY PLAN SELECT payload_json FROM habits WHERE user_id = ? AND is_dirty = 1', ['owner']
    );
    expect(plan.some(({ detail }) => detail.includes('idx_habits_user_id_is_dirty'))).toBe(true);
    const exec = vi.spyOn(driver, 'exec');
    runSqliteMigrations(driver);
    expect(exec.mock.calls.some(([sql]) => /CREATE TABLE/i.test(sql))).toBe(false);
  });

  it('shares one connection per filename and retries an interrupted first open', async () => {
    let fail = true;
    const openDriver = vi.fn(() => {
      const raw = new Database(':memory:');
      const driver = createBetterSqliteDriver(raw);
      if (fail) {
        fail = false;
        vi.spyOn(driver, 'exec').mockImplementationOnce(() => { throw new Error('open failed'); });
      } else {
        openRawDbs.push(raw);
      }
      return driver;
    });
    const open = createVaultOpener(openDriver);
    expect(() => open()).toThrow('open failed');
    const handle = open();
    await handle.db.habits.add({ id: 'shared' });
    expect(open()).toBe(handle);
    expect(open('another.db')).not.toBe(handle);
    expect(openDriver).toHaveBeenCalledTimes(3);
  });

  it('keeps concurrent writes outside rolled-back savepoints and isolates nested failures', async () => {
    const { rawDb, db, kv } = openInMemorySqlite();
    openRawDbs.push(rawDb);
    let started!: () => void;
    let release!: () => void;
    const running = new Promise<void>((resolve) => { started = resolve; });
    const resume = new Promise<void>((resolve) => { release = resolve; });
    const outer = db.transaction(['habits'], async (tx) => {
      await tx.habits.add({ id: 'parent' });
      await expect(tx.transaction(['habits'], async (nested) => {
        await nested.habits.add({ id: 'nested' });
        throw new Error('nested rollback');
      })).rejects.toThrow('nested rollback');
      expect(await tx.habits.get('nested')).toBeUndefined();
      expect(await tx.habits.get('parent')).toBeDefined();
      started();
      await resume;
      throw new Error('parent rollback');
    });
    await running;
    const write = db.habits.put({ id: 'independent' });
    const preference = kv.setItem('independent-key', 'saved');
    release();
    await expect(outer).rejects.toThrow('parent rollback');
    await Promise.all([write, preference]);
    expect((await db.habits.getAll()).map((row) => row.id)).toEqual(['independent']);
    expect(kv.getItem('independent-key')).toBe('saved');
  });

  it('loads existing generations in chunks and increments repeated ids across chunk boundaries', async () => {
    const { rawDb, driver, db } = openInMemorySqlite();
    openRawDbs.push(rawDb);
    await db.habits.add({ id: 'duplicate' });
    const reads = vi.spyOn(driver, 'all');
    const writes = vi.spyOn(driver, 'runBatch');
    await db.habits.bulkPut([
      { id: 'duplicate' },
      ...Array.from({ length: 499 }, (_, i) => ({ id: String(i) })),
      { id: 'duplicate' },
      { id: 'duplicate' },
    ]);
    expect(reads).toHaveBeenCalledTimes(2);
    expect(writes).toHaveBeenCalledTimes(2);
    expect((await db.habits.get('duplicate'))?.generationCounter).toBe(4);
  });

  it('preserves deeply nested and optional fields losslessly via payload_json', async () => {
    const { rawDb, db } = openInMemorySqlite();
    openRawDbs.push(rawDb);

    await db.workoutSessions.add({
      id: 'ws-1',
      userId: 'u-1',
      date: '2026-03-15',
      workoutType: 'strength',
      exercises: [
        { name: 'Bench Press', sets: [{ reps: 8, weightKg: 80, rpe: 8.5 }] },
      ],
      metadata: { device: 'pixel-9', tags: ['push', 'pr'] },
    });

    const loaded = await db.workoutSessions.get('ws-1');
    expect(loaded?.exercises).toEqual([
      { name: 'Bench Press', sets: [{ reps: 8, weightKg: 80, rpe: 8.5 }] },
    ]);
    expect(loaded?.metadata).toEqual({ device: 'pixel-9', tags: ['push', 'pr'] });
  });

  it('supports getItem, setItem, overwrite, and removeItem on createSqliteKvAdapter', async () => {
    const { rawDb, kv } = openInMemorySqlite();
    openRawDbs.push(rawDb);

    expect(kv.getItem('sync:cursor:habits')).toBeNull();

    await kv.setItem('sync:cursor:habits', '2026-03-15T10:00:00.000Z');
    expect(kv.getItem('sync:cursor:habits')).toBe('2026-03-15T10:00:00.000Z');

    await kv.setItem('sync:cursor:habits', '2026-03-15T12:30:00.000Z');
    expect(kv.getItem('sync:cursor:habits')).toBe('2026-03-15T12:30:00.000Z');

    await kv.removeItem('sync:cursor:habits');
    expect(kv.getItem('sync:cursor:habits')).toBeNull();
  });
});

// 3. Cross-device fitnessDailyLogs merge via @habitflow/sync-engine across two SQLite instances
describe('Cross-device fitnessDailyLogs sync across two SQLite instances', () => {
  it('merges additive metrics and non-null scalars across Device A and Device B', async () => {
    clearMissingColumnCache();
    clearMissingTableCache();

    const USER_ID = 'user-cross-device';
    const DATE = '2026-04-10';
    const { client } = createInMemorySupabaseMock(USER_ID);

    const deviceA = openInMemorySqlite();
    const deviceB = openInMemorySqlite();
    openRawDbs.push(deviceA.rawDb, deviceB.rawDb);

    // Device A logs morning weigh-in + water
    await deviceA.db.fitnessDailyLogs.add({
      id: 'flog-a',
      userId: USER_ID,
      date: DATE,
      weightKg: 74.2,
      waistInches: null,
      waterMl: 2500,
      steps: 4000,
      sleepHours: null,
      sleepQuality: null,
      energyLevel: 4,
      sorenessLevel: null,
      lowEnergyMode: false,
      junkFreeOverride: false,
      restedHabitIds: [],
      notes: 'Morning weigh-in',
      deletedAt: null,
      createdAt: '2026-04-10T07:00:00.000Z',
      updatedAt: '2026-04-10T07:00:00.000Z',
    });

    const engineA = new FitnessSyncEngine({ db: deviceA.db, supabase: client });
    const syncA1 = await engineA.sync(USER_ID);
    expect(syncA1.status).toBe('success');
    expect(syncA1.pushed).toBe(1);

    // Device B independently logs evening steps + sleep on the same date before pulling
    await deviceB.db.fitnessDailyLogs.add({
      id: 'flog-b',
      userId: USER_ID,
      date: DATE,
      weightKg: null,
      waistInches: null,
      waterMl: 1800,
      steps: 9200,
      sleepHours: 7.5,
      sleepQuality: 4,
      energyLevel: null,
      sorenessLevel: 2,
      lowEnergyMode: false,
      junkFreeOverride: true,
      restedHabitIds: ['habit-leg-day'],
      notes: null,
      deletedAt: null,
      createdAt: '2026-04-10T18:00:00.000Z',
      updatedAt: '2026-04-10T18:00:00.000Z',
    });

    const engineB = new FitnessSyncEngine({ db: deviceB.db, supabase: client });
    const syncB1 = await engineB.sync(USER_ID);
    expect(syncB1.status).toBe('success');

    // Device A pulls the merged record back
    const syncA2 = await engineA.sync(USER_ID);
    expect(syncA2.status).toBe('success');

    const logsA = await deviceA.db.fitnessDailyLogs.whereCompound(['userId', 'date'], [USER_ID, DATE]);
    const logsB = await deviceB.db.fitnessDailyLogs.whereCompound(['userId', 'date'], [USER_ID, DATE]);

    expect(logsA).toHaveLength(1);
    expect(logsB).toHaveLength(1);

    for (const merged of [logsA[0], logsB[0]]) {
      expect(merged.waterMl).toBe(2500); // max(2500, 1800)
      expect(merged.steps).toBe(9200); // max(4000, 9200)
      expect(merged.weightKg).toBe(74.2); // preserved from Device A
      expect(merged.sleepHours).toBe(7.5); // preserved from Device B
      expect(merged.energyLevel).toBe(4); // preserved from Device A
      expect(merged.sorenessLevel).toBe(2); // preserved from Device B
      expect(merged.junkFreeOverride).toBe(true); // newer on Device B
      expect(merged.restedHabitIds).toEqual(['habit-leg-day']);
      expect(merged.notes).toBe('Morning weigh-in'); // non-null scalar preserved
      expect(merged.isDirty).toBe(false);
    }
  });

  it('serializes concurrent async db.transaction() calls so SQLite savepoints never collide', async () => {
    const { rawDb, db } = openInMemorySqlite();
    try {
      const results = await Promise.all(
        Array.from({ length: 12 }, (_, idx) =>
          db.transaction(['habits'], async (tx) => {
            // Yield across microtasks/macrotasks to simulate async Supabase network I/O
            // inside concurrent SyncCoordinator domain synchronizers.
            await new Promise((resolve) => setTimeout(resolve, idx % 3 === 0 ? 6 : 1));
            await tx.habits.put({
              id: `concurrent-h-${idx}`,
              userId: 'user-tx-test',
              name: `Habit ${idx}`,
              category: 'health',
              frequency: 'daily',
              targetDaysPerWeek: 7,
              targetTimeMinutes: null,
              streak: 0,
              bestStreak: 0,
              isArchived: false,
              sortOrder: idx,
              color: null,
              icon: null,
              cue: null,
              reward: null,
              isDirty: false,
              syncedAt: null,
              deletedAt: null,
              createdAt: '2026-12-03T12:00:00.000Z',
              updatedAt: '2026-12-03T12:00:00.000Z',
            });
            return idx;
          }),
        ),
      );

      expect(results).toEqual(Array.from({ length: 12 }, (_, i) => i));
      const stored = await db.habits.whereCompound(['userId'], ['user-tx-test']);
      expect(stored).toHaveLength(12);
    } finally {
      rawDb.close();
    }
  });

  it('upgrades a v1 database to v3 by adding linked_goal_id and workout_templates idempotently', async () => {
    const rawDb = new Database(':memory:');
    openRawDbs.push(rawDb);
    const driver = createBetterSqliteDriver(rawDb);

    // Simulate a legacy v1 schema lacking linked_goal_id and workout_templates
    runSqliteMigrations(driver);
    driver.exec(`
      DROP TABLE IF EXISTS "workout_templates";
      DROP INDEX IF EXISTS "idx_finance_transactions_linked_goal_id";
      ALTER TABLE "finance_transactions" DROP COLUMN "linked_goal_id";
      PRAGMA user_version = 1;
    `);
    driver.run(
      `INSERT INTO "finance_transactions" (id, user_id, date, month_key, category_id, account_id, type, amount, needs_review, updated_at, is_dirty, generation_counter, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'tx-v1',
        'u-v1',
        '2026-12-01',
        '2026-12',
        'cat-1',
        'acc-1',
        'expense',
        100,
        0,
        '2026-12-01T00:00:00.000Z',
        1,
        1,
        JSON.stringify({
          id: 'tx-v1',
          userId: 'u-v1',
          title: 'Legacy Tx',
          amount: 100,
          type: 'expense',
          categoryId: 'cat-1',
          accountId: 'acc-1',
          date: '2026-12-01',
          monthKey: '2026-12',
        }),
      ]
    );

    runSqliteMigrations(driver);

    const versionRow = driver.get<{ user_version: number }>('PRAGMA user_version');
    expect(versionRow?.user_version).toBe(3);

    const cols = driver.all<{ name: string }>('PRAGMA table_info("finance_transactions")');
    expect(cols.some((c) => c.name === 'linked_goal_id')).toBe(true);

    const indexes = driver.all<{ name: string }>('PRAGMA index_list("finance_transactions")');
    expect(indexes.some((idx) => idx.name === 'idx_finance_transactions_linked_goal_id')).toBe(true);

    const tplTable = driver.get<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'workout_templates'`
    );
    expect(tplTable?.name).toBe('workout_templates');

    // Re-running migration at v3 must be a no-op
    expect(() => runSqliteMigrations(driver)).not.toThrow();

    const adapter = createSqliteDatabaseAdapter(driver);
    expect((await adapter.financeTransactions.get('tx-v1'))?.title).toBe('Legacy Tx');

    await adapter.financeTransactions.add({
      id: 'tx-goal-1',
      userId: 'u-v1',
      title: 'Emergency Fund Deposit',
      amount: 5000,
      type: 'investment',
      categoryId: 'cat-1',
      accountId: 'acc-1',
      date: '2026-12-26',
      monthKey: '2026-12',
      linkedGoalId: 'goal-emergency-1',
    });

    const byGoal = await adapter.financeTransactions.whereEquals('linkedGoalId', 'goal-emergency-1');
    expect(byGoal).toHaveLength(1);
    expect(byGoal[0].id).toBe('tx-goal-1');
    expect(byGoal[0].linkedGoalId).toBe('goal-emergency-1');

    await adapter.workoutTemplates.add({
      id: 'tpl-v3-1',
      userId: 'u-v1',
      name: 'Push Day',
      workoutType: 'push',
      exercises: [],
    });
    expect((await adapter.workoutTemplates.get('tpl-v3-1'))?.name).toBe('Push Day');
  });

  it('upgrades a v2 database to v3 and clears draft/conflict KV keys on clearAll without touching unrelated preferences', async () => {
    const rawDb = new Database(':memory:');
    openRawDbs.push(rawDb);
    const driver = createBetterSqliteDriver(rawDb);

    runSqliteMigrations(driver);
    driver.exec(`
      DROP TABLE IF EXISTS "workout_templates";
      PRAGMA user_version = 2;
    `);

    runSqliteMigrations(driver);
    expect(driver.get<{ user_version: number }>('PRAGMA user_version')?.user_version).toBe(3);

    const db = createSqliteDatabaseAdapter(driver);
    const kv = createSqliteKvAdapter(driver, db);
    await kv.setItem('workoutDraft:v1:u1', '{"version":1}');
    await kv.setItem('workoutTemplateConflicts:v1:u1', '[]');
    await kv.setItem('sensory:hapticsEnabled', 'true');

    await db.clearAll();

    expect(kv.getItem('workoutDraft:v1:u1')).toBeNull();
    expect(kv.getItem('workoutTemplateConflicts:v1:u1')).toBeNull();
    expect(kv.getItem('sensory:hapticsEnabled')).toBe('true');
  });
});
