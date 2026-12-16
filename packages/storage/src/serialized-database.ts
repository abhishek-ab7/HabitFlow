import type { LocalDatabaseAdapter, StorageRecord, TableAdapter } from './database-adapter';
import { SYNC_TABLE_NAMES, type SyncTableName } from './table-names';

/**
 * Memory and synchronous SQLite drivers share one mutable connection. Give each
 * transaction its own operation queue while the parent queue holds its place.
 * Nested transactions therefore run on their parent's connection, and unrelated
 * callers wait outside its rollback boundary.
 */
export function serializeDatabaseOperations(database: LocalDatabaseAdapter): LocalDatabaseAdapter {
  function scope(raw: LocalDatabaseAdapter, allowed?: ReadonlySet<SyncTableName>) {
    let tail = Promise.resolve();
    let closed = false;

    function enqueue<R>(run: () => Promise<R>): Promise<R> {
      if (closed) return Promise.reject(new Error('Transaction has ended'));
      const pending = tail.then(run);
      tail = pending.then(() => undefined, () => undefined);
      return pending;
    }

    const tables = new Map<SyncTableName, TableAdapter>();
    function tableFor(name: SyncTableName): TableAdapter {
      if (allowed && !allowed.has(name)) throw new Error(`Table "${name}" is outside this transaction`);
      const cached = tables.get(name);
      if (cached) return cached;
      const table = raw[name];
      const queued: TableAdapter = {
        get: (id) => enqueue(() => table.get(id)),
        getAll: () => enqueue(() => table.getAll()),
        getActive: (userId, options) => enqueue(() => table.getActive(userId, options)),
        getDirty: (userId, includeUnmarked) => enqueue(() => table.getDirty(userId, includeUnmarked)),
        whereEquals: (field, value) => enqueue(() => table.whereEquals(field, value)),
        whereCompound: (fields, values) => enqueue(() => table.whereCompound(fields, values)),
        whereBetween: (field, low, high, options) => enqueue(() => table.whereBetween(field, low, high, options)),
        add: (row) => enqueue(() => table.add(row)),
        put: (row) => enqueue(() => table.put(row)),
        update: (id, changes) => enqueue(() => table.update(id, changes)),
        delete: (id) => enqueue(() => table.delete(id)),
        bulkAdd: (rows) => enqueue(() => table.bulkAdd(rows)),
        bulkPut: (rows) => enqueue(() => table.bulkPut(rows)),
        bulkDelete: (ids) => enqueue(() => table.bulkDelete(ids)),
        clear: () => enqueue(() => table.clear()),
        count: () => enqueue(() => table.count()),
      };
      tables.set(name, queued);
      return queued;
    }

    const view = {
      getTable<T extends { id: string } = StorageRecord>(name: SyncTableName) {
        return tableFor(name) as unknown as TableAdapter<T>;
      },
      transaction<R>(names: readonly SyncTableName[], fn: (tx: LocalDatabaseAdapter) => Promise<R>): Promise<R> {
        return enqueue(() => {
          if (allowed && names.some((name) => !allowed.has(name))) {
            throw new Error('Nested transaction requested a table outside its parent');
          }
          return raw.transaction(names, async (tx) => {
            const child = scope(tx, new Set(names));
            try {
              return await fn(child.view);
            } finally {
              await child.finish();
            }
          });
        });
      },
      clearAll: () => enqueue(() => {
        if (allowed && allowed.size !== SYNC_TABLE_NAMES.length) {
          throw new Error('clearAll requires every table in the transaction');
        }
        return raw.clearAll();
      }),
    } as LocalDatabaseAdapter;
    for (const name of SYNC_TABLE_NAMES) {
      Object.defineProperty(view, name, { enumerable: true, get: () => tableFor(name) });
    }
    return {
      view,
      finish() {
        closed = true;
        return tail;
      },
    };
  }
  return scope(database).view;
}
