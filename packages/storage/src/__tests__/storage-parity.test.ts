import { describe, expect, it } from 'vitest';
import {
  DEXIE_TO_SUPABASE_TABLE,
  SUPABASE_TO_DEXIE_TABLE,
  SYNC_TABLE_NAMES,
  applyCreateSyncMeta,
  applyUpdateSyncMeta,
  createDexieDatabaseAdapter,
  createMemoryDatabaseAdapter,
  type DexieLikeDatabase,
  type StorageRecord,
} from '../index';
import { runStorageAdapterParityTests } from '../parity-suite';

// 1. Run full 27-table parity contract suite against MemoryDatabaseAdapter
runStorageAdapterParityTests('MemoryDatabaseAdapter', () => createMemoryDatabaseAdapter());

// 2. Verify 27-table mapping completeness & bijection
describe('SYNC_TABLE_NAMES & DEXIE_TO_SUPABASE_TABLE mapping', () => {
  it('defines exactly 27 unique sync table names', () => {
    expect(SYNC_TABLE_NAMES).toHaveLength(27);
    expect(new Set(SYNC_TABLE_NAMES).size).toBe(27);
  });

  it('maps every one of the 27 Dexie tables to a unique snake_case Supabase table', () => {
    const mappedKeys = Object.keys(DEXIE_TO_SUPABASE_TABLE);
    expect(mappedKeys).toHaveLength(27);

    const supabaseNames = new Set<string>();
    for (const tableName of SYNC_TABLE_NAMES) {
      const supabaseName = DEXIE_TO_SUPABASE_TABLE[tableName];
      expect(supabaseName).toBeDefined();
      expect(supabaseName).toMatch(/^[a-z][a-z0-9_]*$/);
      supabaseNames.add(supabaseName);
      expect(SUPABASE_TO_DEXIE_TABLE[supabaseName]).toBe(tableName);
    }

    expect(supabaseNames.size).toBe(27);
  });
});

// 3. Direct unit tests for pure sync-metadata hooks
describe('mutation-hooks (applyCreateSyncMeta / applyUpdateSyncMeta)', () => {
  it('sets isDirty: true and generationCounter: 1 by default on create', () => {
    const input = { id: 'h1', name: 'Meditate' };
    const result = applyCreateSyncMeta(input);
    expect(result).toEqual({ id: 'h1', name: 'Meditate', isDirty: true, generationCounter: 1 });
    expect(result).not.toBe(input);
  });

  it('preserves explicit generationCounter on create when dirty', () => {
    const result = applyCreateSyncMeta({ id: 'h1', generationCounter: 4 });
    expect(result).toEqual({ id: 'h1', isDirty: true, generationCounter: 4 });
  });

  it('skips dirty marking when isDirty === false on create', () => {
    const result = applyCreateSyncMeta({ id: 'h1', isDirty: false, generationCounter: 7 });
    expect(result).toEqual({ id: 'h1', isDirty: false, generationCounter: 7 });
  });

  it('returns patch unchanged on sync-ack update (isDirty: false)', () => {
    const existing = { id: 'h1', isDirty: true, generationCounter: 3 };
    const patch = applyUpdateSyncMeta(existing, { isDirty: false });
    expect(patch).toEqual({ isDirty: false });
  });

  it('increments generationCounter and marks isDirty: true on normal update', () => {
    const existing = { id: 'h1', isDirty: false, generationCounter: 3 };
    const patch = applyUpdateSyncMeta(existing, { isDirty: undefined });
    expect(patch).toEqual({ isDirty: true, generationCounter: 4 });
  });

  it('defaults missing existing generationCounter to 1 before incrementing to 2', () => {
    const existing: StorageRecord = { id: 'h1' };
    const patch = applyUpdateSyncMeta(existing, { name: 'Updated' });
    expect(patch).toEqual({ name: 'Updated', isDirty: true, generationCounter: 2 });
  });
});

// 4. Smoke test createDexieDatabaseAdapter with a mock DexieLikeDatabase
describe('createDexieDatabaseAdapter', () => {
  it('delegates CRUD, indexed/fallback queries, transactions, and clearAll to injected Dexie DB', async () => {
    const mem = new Map<string, Map<string, StorageRecord>>();
    const getStore = (name: string) => {
      let s = mem.get(name);
      if (!s) {
        s = new Map();
        mem.set(name, s);
      }
      return s;
    };

    const mockDexie: DexieLikeDatabase = {
      table(name: string) {
        const s = getStore(name);
        return {
          get: async (id) => s.get(id),
          toArray: async () => Array.from(s.values()),
          where: () => {
            throw new Error('SchemaError: non-indexed fallback test');
          },
          filter: (fn) => ({
            toArray: async () => Array.from(s.values()).filter(fn),
          }),
          add: async (record) => {
            s.set(record.id, record);
            return record.id;
          },
          put: async (record) => {
            s.set(record.id, record);
            return record.id;
          },
          update: async (id, changes) => {
            const existing = s.get(id);
            if (!existing) return 0;
            s.set(id, { ...existing, ...changes });
            return 1;
          },
          delete: async (id) => {
            s.delete(id);
          },
          bulkAdd: async (records) => {
            records.forEach((r) => s.set(r.id, r));
          },
          bulkPut: async (records) => {
            records.forEach((r) => s.set(r.id, r));
          },
          bulkDelete: async (ids) => {
            ids.forEach((id) => s.delete(id));
          },
          clear: async () => {
            s.clear();
          },
          count: async () => s.size,
        };
      },
      transaction: async (_mode, _tables, fn) => fn(),
    };

    const adapter = createDexieDatabaseAdapter(mockDexie);
    await adapter.habits.add({ id: 'h1', userId: 'u1', name: 'Walk', order: 1 });
    await adapter.habits.add({ id: 'h2', userId: 'u1', name: 'Run', order: 5 });

    expect(await adapter.habits.whereEquals('userId', 'u1')).toHaveLength(2);
    expect(await adapter.habits.whereCompound(['userId', 'name'], ['u1', 'Run'])).toHaveLength(1);
    expect(await adapter.habits.whereBetween('order', 1, 3)).toHaveLength(1);

    await adapter.clearAll();
    expect(await adapter.habits.count()).toBe(0);
  });
});
