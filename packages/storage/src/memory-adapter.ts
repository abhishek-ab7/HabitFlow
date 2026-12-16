import { serializeDatabaseOperations } from './serialized-database';
import { isActiveRow, isDirtyRow } from './row-filters';
import type {
  LocalDatabaseAdapter,
  StorageRecord,
  TableAdapter,
  WhereRangeOptions,
} from './database-adapter';
import { applyCreateSyncMeta, applyUpdateSyncMeta } from './mutation-hooks';
import { SYNC_TABLE_NAMES, type SyncTableName } from './table-names';

function cloneValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as unknown as T;
  }
  const cloned: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    cloned[key] = cloneValue(entry);
  }
  return cloned as T;
}

function matchesRange(
  value: unknown,
  lower: string | number,
  upper: string | number,
  options?: WhereRangeOptions
): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return false;
  }
  if (typeof value !== typeof lower || typeof value !== typeof upper) {
    return false;
  }
  const includeLower = options?.includeLower ?? true;
  const includeUpper = options?.includeUpper ?? true;
  const lowerOk = includeLower ? value >= lower : value > lower;
  const upperOk = includeUpper ? value <= upper : value < upper;
  return lowerOk && upperOk;
}

function createMemoryTableAdapter(
  tableName: SyncTableName,
  store: Map<string, StorageRecord>
): TableAdapter<StorageRecord> {
  return {
    async get(id: string): Promise<StorageRecord | undefined> {
      const record = store.get(id);
      return record ? cloneValue(record) : undefined;
    },

    async getAll(): Promise<StorageRecord[]> {
      return Array.from(store.values(), (record) => cloneValue(record));
    },

    async getActive(userId, options) {
      return Array.from(store.values()).filter((row) => isActiveRow(row, userId, options?.includeUnowned)).map(cloneValue);
    },

    async getDirty(userId, includeUnmarked) {
      return Array.from(store.values()).filter((row) => isDirtyRow(row, userId, includeUnmarked)).map(cloneValue);
    },

    async whereEquals(field, value): Promise<StorageRecord[]> {
      const results: StorageRecord[] = [];
      for (const record of store.values()) {
        if (record[field] === value) {
          results.push(cloneValue(record));
        }
      }
      return results;
    },

    async whereCompound(fields, values): Promise<StorageRecord[]> {
      if (fields.length !== values.length) {
        throw new Error(
          `whereCompound on "${tableName}" requires equal fields (${fields.length}) and values (${values.length}) lengths`
        );
      }
      const results: StorageRecord[] = [];
      for (const record of store.values()) {
        let matched = true;
        for (let i = 0; i < fields.length; i++) {
          if (record[fields[i]] !== values[i]) {
            matched = false;
            break;
          }
        }
        if (matched) {
          results.push(cloneValue(record));
        }
      }
      return results;
    },

    async whereBetween(field, lower, upper, options): Promise<StorageRecord[]> {
      const results: StorageRecord[] = [];
      for (const record of store.values()) {
        if (matchesRange(record[field], lower, upper, options)) {
          results.push(cloneValue(record));
        }
      }
      return results;
    },

    async add(record: StorageRecord): Promise<string> {
      if (store.has(record.id)) {
        throw new Error(
          `ConstraintError: Record with id "${record.id}" already exists in "${tableName}"`
        );
      }
      const withMeta = applyCreateSyncMeta(cloneValue(record));
      store.set(withMeta.id, withMeta);
      return withMeta.id;
    },

    async put(record: StorageRecord): Promise<string> {
      const cloned = cloneValue(record);
      const existing = store.get(cloned.id);
      if (existing) {
        const updated = applyUpdateSyncMeta(existing, cloned) as StorageRecord;
        store.set(updated.id, updated);
        return updated.id;
      }
      const withMeta = applyCreateSyncMeta(cloned);
      store.set(withMeta.id, withMeta);
      return withMeta.id;
    },

    async update(id: string, changes: Partial<StorageRecord>): Promise<number> {
      const existing = store.get(id);
      if (!existing) {
        return 0;
      }
      const nextPatch = applyUpdateSyncMeta(existing, cloneValue(changes));
      store.set(id, { ...existing, ...nextPatch, id: existing.id });
      return 1;
    },

    async delete(id: string): Promise<void> {
      store.delete(id);
    },

    async bulkAdd(records: readonly StorageRecord[]): Promise<void> {
      const seenIds = new Set<string>();
      for (const record of records) {
        if (store.has(record.id) || seenIds.has(record.id)) {
          throw new Error(
            `ConstraintError: Duplicate record id "${record.id}" in bulkAdd on "${tableName}"`
          );
        }
        seenIds.add(record.id);
      }
      for (const record of records) {
        const withMeta = applyCreateSyncMeta(cloneValue(record));
        store.set(withMeta.id, withMeta);
      }
    },

    async bulkPut(records: readonly StorageRecord[]): Promise<void> {
      for (const record of records) {
        await this.put(record);
      }
    },

    async bulkDelete(ids: readonly string[]): Promise<void> {
      for (const id of ids) {
        store.delete(id);
      }
    },

    async clear(): Promise<void> {
      store.clear();
    },

    async count(): Promise<number> {
      return store.size;
    },
  };
}

/**
 * In-memory implementation of `LocalDatabaseAdapter` with full 27-table support,
 * Dexie-identical sync metadata hooks, and atomic transaction rollback.
 */
export function createMemoryDatabaseAdapter(): LocalDatabaseAdapter {
  const stores = new Map<SyncTableName, Map<string, StorageRecord>>();
  const tables = {} as Record<SyncTableName, TableAdapter<StorageRecord>>;

  for (const name of SYNC_TABLE_NAMES) {
    const store = new Map<string, StorageRecord>();
    stores.set(name, store);
    tables[name] = createMemoryTableAdapter(name, store);
  }

  return serializeDatabaseOperations({
    ...tables,

    getTable<T extends { id: string } = StorageRecord>(name: SyncTableName): TableAdapter<T> {
      return tables[name] as unknown as TableAdapter<T>;
    },

    async transaction<R>(tableNames: readonly SyncTableName[], fn: (tx: LocalDatabaseAdapter) => Promise<R>): Promise<R> {
      const snapshots = new Map<SyncTableName, Map<string, StorageRecord>>();
      for (const name of tableNames) {
        const store = stores.get(name);
        if (store) {
          const snapshot = new Map<string, StorageRecord>();
          for (const [id, record] of store.entries()) {
            snapshot.set(id, cloneValue(record));
          }
          snapshots.set(name, snapshot);
        }
      }

      try {
        return await fn(this);
      } catch (error) {
        for (const [name, snapshot] of snapshots.entries()) {
          const store = stores.get(name);
          if (store) {
            store.clear();
            for (const [id, record] of snapshot.entries()) {
              store.set(id, record);
            }
          }
        }
        throw error;
      }
    },

    async clearAll(): Promise<void> {
      for (const store of stores.values()) {
        store.clear();
      }
    },
  });
}
