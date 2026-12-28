/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  readTemplateConflictsFromKv,
  type KeyValueStorageAdapter,
  type WorkoutTemplate,
} from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  FitnessSyncEngine,
  clearMissingColumnCache,
  clearMissingTableCache,
  type SupabaseClientLike,
} from '../index';

function createMemoryKv(): KeyValueStorageAdapter & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
}

/**
 * Simulates Supabase `workout_templates` table with the generation barrier trigger
 * (`NEW.generation_counter <= OLD.generation_counter -> RETURN OLD`) and conditional updates.
 */
function createTemplateServerMock(options?: { missingTable?: boolean }): {
  client: SupabaseClientLike;
  rows: Map<string, Record<string, any>>;
} {
  const rows = new Map<string, Record<string, any>>();

  const missingError = { code: 'PGRST205', message: 'Could not find table workout_templates' };

  const client: SupabaseClientLike = {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    },
    from: ((table: string) => {
      if (table !== 'workout_templates') {
        const empty: any = Promise.resolve({ data: [], error: null });
        empty.eq = () => empty;
        empty.gt = () => empty;
        empty.maybeSingle = async () => ({ data: null, error: null });
        return {
          select: () => empty,
          upsert: async () => ({ data: [], error: null }),
          delete: () => empty,
        };
      }

      return {
        select: () => {
          const filters: Array<(r: Record<string, any>) => boolean> = [];
          const q: any = {
            eq: (col: string, val: any) => {
              filters.push((r) => r[col] === val);
              return q;
            },
            maybeSingle: async () => {
              if (options?.missingTable) return { data: null, error: missingError };
              const matched = Array.from(rows.values()).filter((r) => filters.every((f) => f(r)));
              return { data: matched[0] ? { ...matched[0] } : null, error: null };
            },
            then: (resolve: (val: any) => void) => {
              if (options?.missingTable) {
                resolve({ data: null, error: missingError });
                return;
              }
              const matched = Array.from(rows.values()).filter((r) => filters.every((f) => f(r)));
              resolve({ data: matched.map((r) => ({ ...r })), error: null });
            },
          };
          return q;
        },
        update: (payload: Record<string, any>) => {
          const filters: Array<(r: Record<string, any>) => boolean> = [];
          const runUpdate = () => {
            if (options?.missingTable) return { data: null, error: missingError };
            const matched = Array.from(rows.values()).filter((r) => filters.every((f) => f(r)));
            const updated: Record<string, any>[] = [];
            for (const existing of matched) {
              if ((payload.generation_counter ?? 1) <= (existing.generation_counter ?? 1)) {
                // Simulate generation barrier returning OLD
                updated.push({ ...existing });
              } else {
                const next = { ...existing, ...payload };
                rows.set(existing.id, next);
                updated.push({ ...next });
              }
            }
            return { data: updated, error: null };
          };
          const q: any = {
            eq: (col: string, val: any) => {
              filters.push((r) => r[col] === val);
              return q;
            },
            select: async () => runUpdate(),
            then: (resolve: (val: any) => void) => resolve(runUpdate()),
          };
          return q;
        },
        upsert: (payload: any) => {
          const runUpsert = () => {
            if (options?.missingTable) return { data: null, error: missingError };
            const list = Array.isArray(payload) ? payload : [payload];
            const out: Record<string, any>[] = [];
            for (const item of list) {
              const existing = rows.get(item.id);
              if (existing && (item.generation_counter ?? 1) <= (existing.generation_counter ?? 1)) {
                out.push({ ...existing });
              } else {
                const next = { ...(existing || {}), ...item };
                rows.set(item.id, next);
                out.push({ ...next });
              }
            }
            return { data: out, error: null };
          };
          const q: any = {
            select: async () => runUpsert(),
            then: (resolve: (val: any) => void) => resolve(runUpsert()),
          };
          return q;
        },
      };
    }) as any,
    channel: (() => ({ on: () => ({}), subscribe: () => ({}) })) as any,
    removeChannel: (async () => 'ok') as any,
  };

  return { client, rows };
}

describe('Workout templates sync & conflict preservation', () => {
  const USER_ID = 'user-sync-tpl';

  beforeEach(() => {
    clearMissingColumnCache();
    clearMissingTableCache();
  });

  it('syncs a template across two devices and preserves competing offline edits in a recovery record', async () => {
    const { client } = createTemplateServerMock();
    const dbA = createMemoryDatabaseAdapter();
    const kvA = createMemoryKv();
    const dbB = createMemoryDatabaseAdapter();
    const kvB = createMemoryKv();

    const engineA = new FitnessSyncEngine({ db: dbA, kv: kvA, supabase: client });
    const engineB = new FitnessSyncEngine({ db: dbB, kv: kvB, supabase: client });

    // Device A creates Push Day and syncs
    await dbA.workoutTemplates.add({
      id: 'tpl-push-1',
      userId: USER_ID,
      name: 'Push Day',
      workoutType: 'push',
      notes: null,
      exercises: [{ name: 'Bench Press', sets: [{ reps: 10, weightKg: 60, isWarmup: false }] }],
      deletedAt: null,
      lastAckedGeneration: 0,
      createdAt: '2026-12-28T08:00:00.000Z',
      updatedAt: '2026-12-28T08:00:00.000Z',
    });

    const a1 = await engineA.sync(USER_ID, ['workoutTemplates']);
    expect(a1.pushed).toBe(1);
    const b1 = await engineB.sync(USER_ID, ['workoutTemplates']);
    expect(b1.pulled).toBe(1);

    // Both devices edit Push Day offline
    await dbA.workoutTemplates.update('tpl-push-1', {
      name: 'Push Day (Device A)',
      updatedAt: '2026-12-28T09:00:00.000Z',
    });
    await dbB.workoutTemplates.update('tpl-push-1', {
      name: 'Push Day (Device B)',
      updatedAt: '2026-12-28T09:05:00.000Z',
    });

    // Device A reconnects first -> accepted by server
    const a2 = await engineA.sync(USER_ID, ['workoutTemplates']);
    expect(a2.pushed).toBe(1);

    // Device B reconnects second -> server version kept, Device B's edits saved in conflict recovery
    const b2 = await engineB.sync(USER_ID, ['workoutTemplates']);
    expect(b2.pulled).toBe(1);
    expect(b2.pushed).toBe(0);

    const bStored = (await dbB.workoutTemplates.get('tpl-push-1')) as unknown as WorkoutTemplate;
    expect(bStored.name).toBe('Push Day (Device A)');
    expect(bStored.isDirty).toBe(false);

    const conflictsB = await readTemplateConflictsFromKv(kvB, USER_ID);
    expect(conflictsB).toHaveLength(1);
    expect(conflictsB[0].kind).toBe('edit_conflict');
    expect(conflictsB[0].localSnapshot.name).toBe('Push Day (Device B)');
    expect(conflictsB[0].serverSnapshot?.name).toBe('Push Day (Device A)');
    expect(conflictsB[0].copyId).toBeTruthy();

    // Another sync before resolving keeps the same stable copyId
    await engineB.sync(USER_ID, ['workoutTemplates']);
    const conflictsAfterRestart = await readTemplateConflictsFromKv(kvB, USER_ID);
    expect(conflictsAfterRestart).toHaveLength(1);
    expect(conflictsAfterRestart[0].copyId).toBe(conflictsB[0].copyId);
  });

  it('handles offline remote deletion + local edit and offline local deletion + remote edit', async () => {
    const { client } = createTemplateServerMock();
    const dbA = createMemoryDatabaseAdapter();
    const kvA = createMemoryKv();
    const dbB = createMemoryDatabaseAdapter();
    const kvB = createMemoryKv();

    const engineA = new FitnessSyncEngine({ db: dbA, kv: kvA, supabase: client });
    const engineB = new FitnessSyncEngine({ db: dbB, kv: kvB, supabase: client });

    // Seed two synced templates
    await dbA.workoutTemplates.bulkAdd([
      {
        id: 'tpl-1',
        userId: USER_ID,
        name: 'Pull Day',
        workoutType: 'pull',
        exercises: [],
        deletedAt: null,
        lastAckedGeneration: 0,
        createdAt: '2026-12-28T08:00:00.000Z',
        updatedAt: '2026-12-28T08:00:00.000Z',
      },
      {
        id: 'tpl-2',
        userId: USER_ID,
        name: 'Leg Day',
        workoutType: 'legs',
        exercises: [],
        deletedAt: null,
        lastAckedGeneration: 0,
        createdAt: '2026-12-28T08:00:00.000Z',
        updatedAt: '2026-12-28T08:00:00.000Z',
      },
    ]);
    await engineA.sync(USER_ID, ['workoutTemplates']);
    await engineB.sync(USER_ID, ['workoutTemplates']);

    // Case 1: Device A deletes tpl-1, Device B edits tpl-1 offline
    await dbA.workoutTemplates.update('tpl-1', { deletedAt: '2026-12-28T09:00:00.000Z' });
    await dbB.workoutTemplates.update('tpl-1', { name: 'Pull Day Heavy' });

    // Case 2: Device A edits tpl-2, Device B deletes tpl-2 offline
    await dbA.workoutTemplates.update('tpl-2', { name: 'Leg Day V2' });
    await dbB.workoutTemplates.update('tpl-2', { deletedAt: '2026-12-28T09:05:00.000Z' });

    await engineA.sync(USER_ID, ['workoutTemplates']);
    await engineB.sync(USER_ID, ['workoutTemplates']);

    // Original deleted tpl-1 stays deleted on Device B, conflict kind is remote_deleted
    expect((await dbB.workoutTemplates.get('tpl-1'))?.deletedAt).toBeTruthy();
    // Updated tpl-2 is kept active on Device B, conflict kind is delete_conflict
    expect((await dbB.workoutTemplates.get('tpl-2'))?.deletedAt).toBeNull();
    expect((await dbB.workoutTemplates.get('tpl-2'))?.name).toBe('Leg Day V2');

    const conflictsB = await readTemplateConflictsFromKv(kvB, USER_ID);
    expect(conflictsB.find((c) => c.templateId === 'tpl-1')?.kind).toBe('remote_deleted');
    expect(conflictsB.find((c) => c.templateId === 'tpl-2')?.kind).toBe('delete_conflict');
  });

  it('retains isDirty when remote workout_templates table is missing', async () => {
    const { client } = createTemplateServerMock({ missingTable: true });
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const engine = new FitnessSyncEngine({ db, kv, supabase: client });

    await db.workoutTemplates.add({
      id: 'tpl-offline-1',
      userId: USER_ID,
      name: 'Upper',
      workoutType: 'upper',
      exercises: [],
      deletedAt: null,
      createdAt: '2026-12-28T08:00:00.000Z',
      updatedAt: '2026-12-28T08:00:00.000Z',
    });

    const result = await engine.sync(USER_ID, ['workoutTemplates']);
    expect(result.status).toBe('success');
    expect(result.pushed).toBe(0);
    // Must stay dirty so it pushes once migration is deployed!
    expect((await db.workoutTemplates.get('tpl-offline-1'))?.isDirty).toBe(true);
  });
});
