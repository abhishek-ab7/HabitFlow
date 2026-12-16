import { isActiveRow, isDirtyRow } from './row-filters';
import type {
  LocalDatabaseAdapter,
  StorageRecord,
  TableAdapter,
  WhereRangeOptions,
} from './database-adapter';
import { SYNC_TABLE_NAMES, type SyncTableName } from './table-names';

/**
 * Minimal structural contract matching an injected Dexie `HabitFlowDB` instance,
 * avoiding any direct dependency on `dexie` or `apps/web`.
 */
export interface DexieLikeCollection {
  toArray(): Promise<StorageRecord[]>;
}

export interface DexieLikeWhereClause {
  equals(value: unknown): DexieLikeCollection;
  between(
    lower: unknown,
    upper: unknown,
    includeLower?: boolean,
    includeUpper?: boolean
  ): DexieLikeCollection;
}

export interface DexieLikeTable {
  get(id: string): Promise<StorageRecord | undefined>;
  toArray(): Promise<StorageRecord[]>;
  where(index: string): DexieLikeWhereClause;
  filter(fn: (item: StorageRecord) => boolean): DexieLikeCollection;
  add(record: StorageRecord): Promise<unknown>;
  put(record: StorageRecord): Promise<unknown>;
  update(id: string, changes: Partial<StorageRecord>): Promise<number>;
  delete(id: string): Promise<void>;
  bulkAdd(records: StorageRecord[]): Promise<unknown>;
  bulkPut(records: StorageRecord[]): Promise<unknown>;
  bulkDelete(ids: string[]): Promise<void>;
  clear(): Promise<void>;
  count(): Promise<number>;
}

export interface DexieLikeDatabase {
  table(name: string): DexieLikeTable;
  transaction<R>(
    mode: 'r' | 'rw',
    tables: DexieLikeTable[],
    fn: () => Promise<R>
  ): Promise<R>;
}

function isIndexedDbValidKey(value: unknown): boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    value instanceof Date
  );
}

function matchesRange(
  value: unknown,
  lower: string | number,
  upper: string | number,
  includeLower: boolean,
  includeUpper: boolean
): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return false;
  }
  if (typeof value !== typeof lower || typeof value !== typeof upper) {
    return false;
  }
  const lowerOk = includeLower ? value >= lower : value > lower;
  const upperOk = includeUpper ? value <= upper : value < upper;
  return lowerOk && upperOk;
}

function createDexieTableAdapter(table: DexieLikeTable): TableAdapter<StorageRecord> {
  return {
    async get(id: string): Promise<StorageRecord | undefined> {
      return table.get(id);
    },

    async getAll(): Promise<StorageRecord[]> {
      return table.toArray();
    },

    async getActive(userId, options) {
      return table.filter((row) => isActiveRow(row, userId, options?.includeUnowned)).toArray();
    },

    async getDirty(userId, includeUnmarked) {
      const owned = await this.whereEquals('userId', userId);
      return owned.filter((row) => isDirtyRow(row, userId, includeUnmarked));
    },

    async whereEquals(field, value): Promise<StorageRecord[]> {
      if (isIndexedDbValidKey(value)) {
        try {
          return await table.where(field).equals(value).toArray();
        } catch {
          // Fallback to full scan if field is not indexed in Dexie schema
        }
      }
      return table.filter((item) => item[field] === value).toArray();
    },

    async whereCompound(fields, values): Promise<StorageRecord[]> {
      if (fields.length !== values.length) {
        throw new Error(
          `whereCompound requires equal fields (${fields.length}) and values (${values.length}) lengths`
        );
      }
      const allValidKeys = values.every((v) => isIndexedDbValidKey(v));
      if (allValidKeys && fields.length > 0) {
        const compoundIndex = `[${fields.join('+')}]`;
        try {
          return await table.where(compoundIndex).equals([...values]).toArray();
        } catch {
          // Fallback to filter if compound index is not declared in Dexie schema
        }
      }
      return table
        .filter((item) => fields.every((field, index) => item[field] === values[index]))
        .toArray();
    },

    async whereBetween(
      field,
      lower,
      upper,
      options?: WhereRangeOptions
    ): Promise<StorageRecord[]> {
      const includeLower = options?.includeLower ?? true;
      const includeUpper = options?.includeUpper ?? true;
      try {
        return await table
          .where(field)
          .between(lower, upper, includeLower, includeUpper)
          .toArray();
      } catch {
        return table
          .filter((item) => matchesRange(item[field], lower, upper, includeLower, includeUpper))
          .toArray();
      }
    },

    async add(record: StorageRecord): Promise<string> {
      await table.add(record);
      return record.id;
    },

    async put(record: StorageRecord): Promise<string> {
      await table.put(record);
      return record.id;
    },

    async update(id: string, changes: Partial<StorageRecord>): Promise<number> {
      return table.update(id, changes);
    },

    async delete(id: string): Promise<void> {
      await table.delete(id);
    },

    async bulkAdd(records: readonly StorageRecord[]): Promise<void> {
      await table.bulkAdd([...records]);
    },

    async bulkPut(records: readonly StorageRecord[]): Promise<void> {
      await table.bulkPut([...records]);
    },

    async bulkDelete(ids: readonly string[]): Promise<void> {
      await table.bulkDelete([...ids]);
    },

    async clear(): Promise<void> {
      await table.clear();
    },

    async count(): Promise<number> {
      return table.count();
    },
  };
}

/**
 * Wraps an injected Dexie `HabitFlowDB` instance behind `LocalDatabaseAdapter`.
 * Relies on the Dexie instance's registered `creating` / `updating` hooks for sync metadata.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createDexieDatabaseAdapter(dexieDb: any): LocalDatabaseAdapter {
  const db = dexieDb as DexieLikeDatabase;
  const tables = {} as Record<SyncTableName, TableAdapter<StorageRecord>>;

  for (const name of SYNC_TABLE_NAMES) {
    tables[name] = createDexieTableAdapter(db.table(name));
  }

  return {
    ...tables,

    getTable<T extends { id: string } = StorageRecord>(name: SyncTableName): TableAdapter<T> {
      return tables[name] as unknown as TableAdapter<T>;
    },

    async transaction<R>(tableNames: readonly SyncTableName[], fn: (tx: LocalDatabaseAdapter) => Promise<R>): Promise<R> {
      const dexieTables = tableNames.map((name) => db.table(name));
      return db.transaction('rw', dexieTables, async () => fn(this));
    },

    async clearAll(): Promise<void> {
      const allDexieTables = SYNC_TABLE_NAMES.map((name) => db.table(name));
      await db.transaction('rw', allDexieTables, async () => {
        for (const name of SYNC_TABLE_NAMES) {
          await tables[name].clear();
        }
      });
    },
  };
}
