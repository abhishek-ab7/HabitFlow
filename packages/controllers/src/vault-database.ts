import {
  SYNC_TABLE_NAMES, type LocalDatabaseAdapter, type StorageRecord, type SyncTableName, type TableAdapter,
} from '@habitflow/storage';

/** Observe application writes only. Sync engines use the underlying adapter so acknowledgements never schedule pushes. */
export function observeVaultCommits(
  db: LocalDatabaseAdapter, publish: (tables: readonly SyncTableName[]) => void
): LocalDatabaseAdapter {
  const tables = new Map<SyncTableName, TableAdapter>();
  function tableFor(name: SyncTableName): TableAdapter {
    const cached = tables.get(name);
    if (cached) return cached;
    const table = db.getTable(name);
    async function committed<T>(operation: Promise<T>, changed = true): Promise<T> {
      const result = await operation;
      if (changed) publish([name]);
      return result;
    }
    const observed: TableAdapter = {
      get: (id) => table.get(id),
      getAll: () => table.getAll(),
      getActive: (uid, options) => table.getActive(uid, options),
      getDirty: (uid, unmarked) => table.getDirty(uid, unmarked),
      whereEquals: (field, value) => table.whereEquals(field, value),
      whereCompound: (fields, values) => table.whereCompound(fields, values),
      whereBetween: (field, lower, upper, options) => table.whereBetween(field, lower, upper, options),
      count: () => table.count(),
      add: (row) => committed(table.add(row)),
      put: (row) => committed(table.put(row)),
      update: async (id, changes) => {
        const count = await table.update(id, changes);
        if (count) publish([name]);
        return count;
      },
      delete: (id) => committed(table.delete(id)),
      bulkAdd: (rows) => committed(table.bulkAdd(rows), rows.length > 0),
      bulkPut: (rows) => committed(table.bulkPut(rows), rows.length > 0),
      bulkDelete: (ids) => committed(table.bulkDelete(ids), ids.length > 0),
      clear: () => committed(table.clear()),
    };
    tables.set(name, observed);
    return observed;
  }

  const view = {
    getTable<T extends { id: string } = StorageRecord>(name: SyncTableName) {
      return tableFor(name) as unknown as TableAdapter<T>;
    },
    async transaction<R>(names: readonly SyncTableName[], fn: (tx: LocalDatabaseAdapter) => Promise<R>) {
      const changed = new Set<SyncTableName>();
      const result = await db.transaction(names, (tx) => fn(observeVaultCommits(tx, (touched) => {
        for (const name of touched) changed.add(name);
      })));
      if (changed.size) publish([...changed]);
      return result;
    },
    clearAll: () => db.clearAll(),
  } as LocalDatabaseAdapter;
  for (const name of SYNC_TABLE_NAMES) Object.defineProperty(view, name, { get: () => tableFor(name) });
  return view;
}
