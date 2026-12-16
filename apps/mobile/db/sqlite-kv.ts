import type { LocalDatabaseAdapter } from '@habitflow/storage';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { SqliteQueryDriver } from './driver';

interface KvRow {
  value: string;
}

/**
 * SQLite-backed `KeyValueStorageAdapter` persisted in the `_kv_meta` table.
 * Replaces web `localStorage` for sync cursors, feature flags, and metadata on Android.
 */
export function createSqliteKvAdapter(driver: SqliteQueryDriver, db: LocalDatabaseAdapter): KeyValueStorageAdapter {
  return {
    getItem(key: string): string | null {
      const row = driver.get<KvRow>('SELECT value FROM "_kv_meta" WHERE key = ?', [key]);
      return row ? row.value : null;
    },

    setItem(key: string, value: string): Promise<void> {
      return db.transaction([], async () => {
        driver.run(
          `INSERT INTO "_kv_meta" (key, value, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [key, value, new Date().toISOString()]
        );
      });
    },

    removeItem(key: string): Promise<void> {
      return db.transaction([], async () => {
        driver.run('DELETE FROM "_kv_meta" WHERE key = ?', [key]);
      });
    },
  };
}
