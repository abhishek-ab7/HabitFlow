import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import { createExpoSqliteDriver } from './driver';
import { runSqliteMigrations } from './migrations';
import { createSqliteDatabaseAdapter } from './sqlite-adapter';
import { createSqliteKvAdapter } from './sqlite-kv';

export interface AndroidHabitFlowDbHandle {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  close: () => void;
}

/**
 * Opens the Android Expo SQLite database (`habitflow.db`), executes idempotent
 * schema/index migrations, and returns the 27-table `LocalDatabaseAdapter`,
 * `_kv_meta`-backed `KeyValueStorageAdapter`, and a `close()` handle.
 */
export function openAndroidHabitFlowDb(
  dbName = 'habitflow.db'
): AndroidHabitFlowDbHandle {
  // Lazy require keeps `apps/mobile/db` importable in Node/Vitest without loading native expo-sqlite.
  const { openDatabaseSync } = require('expo-sqlite') as typeof import('expo-sqlite');
  const expoDb = openDatabaseSync(dbName);
  const driver = createExpoSqliteDriver(expoDb);

  runSqliteMigrations((sql) => driver.exec(sql));

  const db = createSqliteDatabaseAdapter(driver);
  const kv = createSqliteKvAdapter(driver);

  return {
    db,
    kv,
    close: () => {
      driver.close?.();
    },
  };
}
