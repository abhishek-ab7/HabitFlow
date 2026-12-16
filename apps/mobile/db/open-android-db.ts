import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import { createExpoSqliteDriver, type SqliteQueryDriver } from './driver';
import { runSqliteMigrations } from './migrations';
import { createSqliteDatabaseAdapter } from './sqlite-adapter';
import { createSqliteKvAdapter } from './sqlite-kv';

export interface AndroidHabitFlowDbHandle {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
}

export function createVaultOpener(openDriver: (dbName: string) => SqliteQueryDriver) {
  const databases = new Map<string, AndroidHabitFlowDbHandle>();
  return (dbName = 'habitflow.db'): AndroidHabitFlowDbHandle => {
    const existing = databases.get(dbName);
    if (existing) return existing;

    const driver = openDriver(dbName);
    try {
      runSqliteMigrations(driver);
      const db = createSqliteDatabaseAdapter(driver);
      const handle = { db, kv: createSqliteKvAdapter(driver, db) };
      databases.set(dbName, handle);
      return handle;
    } catch (error) {
      driver.close();
      throw error;
    }
  };
}

/** Foreground, widget and headless callers borrow the same connection and transaction queue. */
export const openAndroidHabitFlowDb = createVaultOpener((dbName) => {
  // Lazy import keeps storage parity tests independent of native Expo modules.
  const { openDatabaseSync } = require('expo-sqlite') as typeof import('expo-sqlite');
  return createExpoSqliteDriver(openDatabaseSync(dbName, { useNewConnection: true }));
});
