import type { SqliteQueryDriver } from './driver';
import { SYNC_TABLE_NAMES } from '@habitflow/storage';
import { TABLE_SQL_SPECS, type SqlColumnKind, type TableSqlSpec } from './table-metadata';

function toSqliteType(kind: SqlColumnKind): string {
  switch (kind) {
    case 'INTEGER':
    case 'BOOLEAN':
      return 'INTEGER';
    case 'REAL':
      return 'REAL';
    case 'TEXT':
    default:
      return 'TEXT';
  }
}

function buildTableDdl(spec: TableSqlSpec): string {
  const columnDefs = [
    'id TEXT PRIMARY KEY NOT NULL',
    ...spec.columns.map((c) => `${c.col} ${toSqliteType(c.kind)}`),
    'payload_json TEXT NOT NULL',
  ];

  const statements: string[] = [
    `CREATE TABLE IF NOT EXISTS "${spec.sqlTable}" (\n  ${columnDefs.join(',\n  ')}\n);`,
  ];

  for (const cols of spec.indexes) {
    const idxName = `idx_${spec.sqlTable}_${cols.join('_')}`;
    const colList = cols.map((c) => `"${c}"`).join(', ');
    statements.push(
      `CREATE INDEX IF NOT EXISTS "${idxName}" ON "${spec.sqlTable}" (${colList});`
    );
  }

  return statements.join('\n');
}

const META_TABLES_DDL = `
CREATE TABLE IF NOT EXISTS "_sync_outbox" (
  id TEXT PRIMARY KEY NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT
);
CREATE INDEX IF NOT EXISTS "idx_sync_outbox_table_record" ON "_sync_outbox" ("table_name", "record_id");
CREATE INDEX IF NOT EXISTS "idx_sync_outbox_created_at" ON "_sync_outbox" ("created_at");

CREATE TABLE IF NOT EXISTS "_kv_meta" (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`.trim();

const TARGET_USER_VERSION = 3;

function upgradeV1ToV2(driver: SqliteQueryDriver): void {
  const columns = driver.all<{ name: string }>('PRAGMA table_info("finance_transactions")');
  if (!columns.some((col) => col.name === 'linked_goal_id')) {
    driver.exec('ALTER TABLE "finance_transactions" ADD COLUMN "linked_goal_id" TEXT;');
  }
  driver.exec(
    'CREATE INDEX IF NOT EXISTS "idx_finance_transactions_linked_goal_id" ON "finance_transactions" ("linked_goal_id");'
  );
}

function upgradeV2ToV3(driver: SqliteQueryDriver): void {
  driver.exec(buildTableDdl(TABLE_SQL_SPECS.workoutTemplates));
}

/**
 * Runs idempotent SQLite PRAGMAs, table DDL, and index DDL for all 28 synced
 * HabitFlow tables plus `_sync_outbox` and `_kv_meta`.
 */
export function runSqliteMigrations(driver: SqliteQueryDriver): void {
  driver.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = OFF;');
  const currentVersion =
    driver.get<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (currentVersion >= TARGET_USER_VERSION) return;

  driver.exec('BEGIN IMMEDIATE');
  try {
    if (currentVersion < 1) {
      const ddl = SYNC_TABLE_NAMES.map((name) => buildTableDdl(TABLE_SQL_SPECS[name]));
      driver.exec([...ddl, META_TABLES_DDL, `PRAGMA user_version = ${TARGET_USER_VERSION};`].join('\n'));
    } else {
      if (currentVersion === 1) {
        upgradeV1ToV2(driver);
      }
      if (currentVersion <= 2) {
        upgradeV2ToV3(driver);
      }
      driver.exec(`PRAGMA user_version = ${TARGET_USER_VERSION};`);
    }
    driver.exec('COMMIT');
  } catch (error) {
    driver.exec('ROLLBACK');
    throw error;
  }
}
