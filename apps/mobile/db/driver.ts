/**
 * Minimal synchronous SQLite query driver abstraction shared between
 * Android Expo SQLite (`expo-sqlite`) and Vitest (`better-sqlite3`).
 */

export type SqliteBindValue = string | number | null | Uint8Array;

export interface SqliteRunResult {
  changes: number;
}

export interface SqliteQueryDriver {
  exec(sql: string): void;
  run(sql: string, params?: readonly SqliteBindValue[]): SqliteRunResult;
  get<T = Record<string, unknown>>(
    sql: string,
    params?: readonly SqliteBindValue[]
  ): T | undefined;
  all<T = Record<string, unknown>>(
    sql: string,
    params?: readonly SqliteBindValue[]
  ): T[];
  close?(): void;
}

/**
 * Adapts an `expo-sqlite` v55 synchronous `SQLiteDatabase` instance
 * (`openDatabaseSync('habitflow.db')`) to `SqliteQueryDriver`.
 */
export function createExpoSqliteDriver(expoDb: any): SqliteQueryDriver {
  return {
    exec(sql: string): void {
      expoDb.execSync(sql);
    },
    run(sql: string, params: readonly SqliteBindValue[] = []): SqliteRunResult {
      const result = expoDb.runSync(sql, [...params]);
      return { changes: Number(result?.changes ?? 0) };
    },
    get<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqliteBindValue[] = []
    ): T | undefined {
      const row = expoDb.getFirstSync(sql, [...params]);
      return row === null || row === undefined ? undefined : (row as T);
    },
    all<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqliteBindValue[] = []
    ): T[] {
      const rows = expoDb.getAllSync(sql, [...params]);
      return Array.isArray(rows) ? (rows as T[]) : [];
    },
    close(): void {
      if (typeof expoDb.closeSync === 'function') {
        expoDb.closeSync();
      }
    },
  };
}

/**
 * Adapts a `better-sqlite3` `Database` instance (used in Node/Vitest parity tests)
 * to `SqliteQueryDriver`.
 */
export function createBetterSqliteDriver(betterDb: any): SqliteQueryDriver {
  return {
    exec(sql: string): void {
      betterDb.exec(sql);
    },
    run(sql: string, params: readonly SqliteBindValue[] = []): SqliteRunResult {
      const stmt = betterDb.prepare(sql);
      const info = params.length > 0 ? stmt.run(...params) : stmt.run();
      return { changes: Number(info?.changes ?? 0) };
    },
    get<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqliteBindValue[] = []
    ): T | undefined {
      const stmt = betterDb.prepare(sql);
      const row = params.length > 0 ? stmt.get(...params) : stmt.get();
      return row === undefined ? undefined : (row as T);
    },
    all<T = Record<string, unknown>>(
      sql: string,
      params: readonly SqliteBindValue[] = []
    ): T[] {
      const stmt = betterDb.prepare(sql);
      const rows = params.length > 0 ? stmt.all(...params) : stmt.all();
      return rows as T[];
    },
    close(): void {
      if (typeof betterDb.close === 'function') {
        betterDb.close();
      }
    },
  };
}
