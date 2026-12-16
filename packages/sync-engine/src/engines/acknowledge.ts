import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';

/** A network response may arrive after the user has edited the same row again. */
export function acknowledgePush(db: LocalDatabaseAdapter, name: SyncTableName, sent: readonly StorageRecord[], remove = false) {
  return db.transaction([name], async (tx) => {
    const table = tx.getTable(name);
    for (const row of sent) {
      const current = await table.get(row.id);
      if (!current || current.generationCounter !== row.generationCounter) continue;
      if (remove) await table.delete(row.id);
      else await table.update(row.id, { isDirty: false });
    }
  });
}
