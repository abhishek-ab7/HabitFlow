import {
  SYNC_TABLE_NAMES,
  serializeDatabaseOperations,
  applyCreateSyncMeta,
  applyUpdateSyncMeta,
  type LocalDatabaseAdapter,
  type StorageRecord,
  type SyncTableName,
  type TableAdapter,
  type WhereRangeOptions,
} from '@habitflow/storage';
import type { SqliteBindValue, SqliteQueryDriver } from './driver';
import {
  TABLE_SQL_SPECS,
  type IndexedColumnDef,
  type TableSqlSpec,
} from './table-metadata';

interface PayloadRow {
  payload_json: string;
}

interface CountRow {
  cnt: number;
}

function encodeColumnValue(value: unknown, col: IndexedColumnDef): SqliteBindValue {
  if (value === null || value === undefined) return null;
  if (col.kind === 'BOOLEAN') {
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'number') return value ? 1 : 0;
    return null;
  }
  if (col.kind === 'INTEGER' || col.kind === 'REAL') {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
  return typeof value === 'string' ? value : String(value);
}

function toBindEqualityValue(
  value: unknown,
  col: IndexedColumnDef
): { canPushDown: boolean; isNull?: boolean; bind?: SqliteBindValue } {
  if (value === null) return { canPushDown: true, isNull: true };
  if (value === undefined) return { canPushDown: false };
  if (col.kind === 'BOOLEAN') {
    if (typeof value !== 'boolean') return { canPushDown: false };
    return { canPushDown: true, bind: value ? 1 : 0 };
  }
  if (col.kind === 'INTEGER' || col.kind === 'REAL') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return { canPushDown: false };
    return { canPushDown: true, bind: value };
  }
  if (typeof value !== 'string') return { canPushDown: false };
  return { canPushDown: true, bind: value };
}

function parsePayload(row: PayloadRow): StorageRecord {
  return JSON.parse(row.payload_json) as StorageRecord;
}

function matchesRange(
  value: unknown,
  lower: string | number,
  upper: string | number,
  options?: WhereRangeOptions
): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false;
  if (typeof value !== typeof lower || typeof value !== typeof upper) return false;
  const includeLower = options?.includeLower ?? true;
  const includeUpper = options?.includeUpper ?? true;
  const lowerOk = includeLower ? value >= lower : value > lower;
  const upperOk = includeUpper ? value <= upper : value < upper;
  return lowerOk && upperOk;
}

function createSqliteTableAdapter(
  driver: SqliteQueryDriver,
  spec: TableSqlSpec,
  runInSavepoint: <R>(fn: () => R) => R
): TableAdapter<StorageRecord> {
  const table = `"${spec.sqlTable}"`;
  const colByProp = new Map<string, IndexedColumnDef>();
  for (const col of spec.columns) {
    colByProp.set(col.prop, col);
  }

  const insertCols = ['id', ...spec.columns.map((c) => c.col), 'payload_json'];
  const placeholders = insertCols.map(() => '?').join(', ');
  const insertSql = `INSERT INTO ${table} (${insertCols.join(', ')}) VALUES (${placeholders})`;
  const upsertSql = `INSERT OR REPLACE INTO ${table} (${insertCols.join(', ')}) VALUES (${placeholders})`;
  const updateSetClause = [...spec.columns.map((c) => `${c.col} = ?`), 'payload_json = ?'].join(
    ', '
  );
  const updateSql = `UPDATE ${table} SET ${updateSetClause} WHERE id = ?`;

  const buildRowParams = (record: StorageRecord): SqliteBindValue[] => [
    record.id,
    ...spec.columns.map((c) => encodeColumnValue(record[c.prop], c)),
    JSON.stringify(record),
  ];

  const getSync = (id: string): StorageRecord | undefined => {
    const row = driver.get<PayloadRow>(`SELECT payload_json FROM ${table} WHERE id = ?`, [id]);
    return row ? parsePayload(row) : undefined;
  };

  const putSync = (record: StorageRecord): string => {
    const existing = getSync(record.id);
    const next = existing
      ? (applyUpdateSyncMeta(existing, record) as StorageRecord)
      : applyCreateSyncMeta(record);
    driver.run(upsertSql, buildRowParams(next));
    return next.id;
  };

  return {
    async get(id: string): Promise<StorageRecord | undefined> {
      return getSync(id);
    },

    async getAll(): Promise<StorageRecord[]> {
      return driver.all<PayloadRow>(`SELECT payload_json FROM ${table}`).map(parsePayload);
    },

    async getActive(userId, options): Promise<StorageRecord[]> {
      // Older payloads can use snake_case keys without a materialized column.
      const deleted = colByProp.has('deletedAt') ? 'deleted_at' : "json_extract(payload_json, '$.deletedAt')";
      const predicates = [
        `(${deleted} IS NULL OR ${deleted} = '')`,
        "COALESCE(json_extract(payload_json, '$.deleted_at'), '') = ''",
      ];
      const params: SqliteBindValue[] = [];
      if (userId) {
        const legacyOwner = "json_extract(payload_json, '$.user_id')";
        predicates.push(options?.includeUnowned
          ? `(user_id = ? OR user_id = '' OR (user_id IS NULL AND COALESCE(${legacyOwner}, '') IN ('', ?)))`
          : `(user_id = ? OR (user_id IS NULL AND ${legacyOwner} = ?))`);
        params.push(userId, userId);
      }
      return driver.all<PayloadRow>(
        `SELECT payload_json FROM ${table} WHERE ${predicates.join(' AND ')}`, params
      ).map(parsePayload);
    },

    async getDirty(userId, includeUnmarked = false): Promise<StorageRecord[]> {
      const dirty = includeUnmarked ? '(is_dirty = 1 OR is_dirty IS NULL)' : 'is_dirty = 1';
      return driver.all<PayloadRow>(
        `SELECT payload_json FROM ${table} WHERE user_id = ? AND ${dirty}`, [userId]
      ).map(parsePayload);
    },

    async whereEquals(field, value): Promise<StorageRecord[]> {
      if (field === 'id') {
        if (typeof value !== 'string') return [];
        const match = getSync(value);
        return match ? [match] : [];
      }
      const col = colByProp.get(field);
      if (col) {
        const pred = toBindEqualityValue(value, col);
        if (pred.canPushDown) {
          const sql = pred.isNull
            ? `SELECT payload_json FROM ${table} WHERE "${col.col}" IS NULL`
            : `SELECT payload_json FROM ${table} WHERE "${col.col}" = ?`;
          const rows = driver.all<PayloadRow>(sql, pred.isNull ? [] : [pred.bind!]);
          return rows.map(parsePayload).filter((r) => r[field] === value);
        }
      }
      return driver
        .all<PayloadRow>(`SELECT payload_json FROM ${table}`)
        .map(parsePayload)
        .filter((r) => r[field] === value);
    },

    async whereCompound(fields, values): Promise<StorageRecord[]> {
      if (fields.length !== values.length) {
        throw new Error(
          `whereCompound on "${spec.syncName}" requires equal fields (${fields.length}) and values (${values.length}) lengths`
        );
      }
      const clauses: string[] = [];
      const params: SqliteBindValue[] = [];
      for (let i = 0; i < fields.length; i++) {
        const field = fields[i];
        const value = values[i];
        if (field === 'id' && typeof value === 'string') {
          clauses.push('id = ?');
          params.push(value);
          continue;
        }
        const col = colByProp.get(field);
        if (col) {
          const pred = toBindEqualityValue(value, col);
          if (pred.canPushDown) {
            if (pred.isNull) {
              clauses.push(`"${col.col}" IS NULL`);
            } else {
              clauses.push(`"${col.col}" = ?`);
              params.push(pred.bind!);
            }
          }
        }
      }

      const sql =
        clauses.length > 0
          ? `SELECT payload_json FROM ${table} WHERE ${clauses.join(' AND ')}`
          : `SELECT payload_json FROM ${table}`;

      return driver
        .all<PayloadRow>(sql, params)
        .map(parsePayload)
        .filter((r) => fields.every((f, idx) => r[f] === values[idx]));
    },

    async whereBetween(field, lower, upper, options): Promise<StorageRecord[]> {
      const includeLower = options?.includeLower ?? true;
      const includeUpper = options?.includeUpper ?? true;
      const col = colByProp.get(field);

      const canPushDown =
        field === 'id'
          ? typeof lower === 'string' && typeof upper === 'string'
          : col !== undefined &&
            ((col.kind === 'TEXT' && typeof lower === 'string' && typeof upper === 'string') ||
              ((col.kind === 'INTEGER' || col.kind === 'REAL') &&
                typeof lower === 'number' &&
                typeof upper === 'number'));

      if (canPushDown) {
        const sqlCol = field === 'id' ? 'id' : `"${col!.col}"`;
        const loOp = includeLower ? '>=' : '>';
        const hiOp = includeUpper ? '<=' : '<';
        const rows = driver.all<PayloadRow>(
          `SELECT payload_json FROM ${table} WHERE ${sqlCol} ${loOp} ? AND ${sqlCol} ${hiOp} ?`,
          [lower, upper]
        );
        return rows
          .map(parsePayload)
          .filter((r) => matchesRange(r[field], lower, upper, options));
      }

      return driver
        .all<PayloadRow>(`SELECT payload_json FROM ${table}`)
        .map(parsePayload)
        .filter((r) => matchesRange(r[field], lower, upper, options));
    },

    async add(record: StorageRecord): Promise<string> {
      const withMeta = applyCreateSyncMeta(record);
      driver.run(insertSql, buildRowParams(withMeta));
      return withMeta.id;
    },

    async put(record: StorageRecord): Promise<string> {
      return putSync(record);
    },

    async update(id: string, changes: Partial<StorageRecord>): Promise<number> {
      const existing = getSync(id);
      if (!existing) return 0;
      const nextPatch = applyUpdateSyncMeta(existing, changes);
      const merged: StorageRecord = { ...existing, ...nextPatch, id: existing.id };
      const params: SqliteBindValue[] = [
        ...spec.columns.map((c) => encodeColumnValue(merged[c.prop], c)),
        JSON.stringify(merged),
        existing.id,
      ];
      driver.run(updateSql, params);
      return 1;
    },

    async delete(id: string): Promise<void> {
      driver.run(`DELETE FROM ${table} WHERE id = ?`, [id]);
    },

    async bulkAdd(records: readonly StorageRecord[]): Promise<void> {
      if (records.length === 0) return;
      runInSavepoint(() => {
        driver.runBatch(insertSql, records.map((record) => buildRowParams(applyCreateSyncMeta(record))));
      });
    },

    async bulkPut(records: readonly StorageRecord[]): Promise<void> {
      if (records.length === 0) return;
      runInSavepoint(() => {
        // Stay below SQLite's oldest supported host-parameter limit.
        for (let start = 0; start < records.length; start += 500) {
          const batch = records.slice(start, start + 500);
          const ids = batch.map((row) => row.id);
          const placeholders = ids.map(() => '?').join(', ');
          const existing = new Map(driver.all<PayloadRow>(
            `SELECT payload_json FROM ${table} WHERE id IN (${placeholders})`, ids
          ).map((row) => {
            const record = parsePayload(row);
            return [record.id, record] as const;
          }));
          driver.runBatch(upsertSql, batch.map((row) => {
            const previous = existing.get(row.id);
            const next = previous ? { ...row, ...applyUpdateSyncMeta(previous, row) } : applyCreateSyncMeta(row);
            // Repeated ids within this batch increment the generation at each write.
            existing.set(next.id, next);
            return buildRowParams(next);
          }));
        }
      });
    },

    async bulkDelete(ids: readonly string[]): Promise<void> {
      if (ids.length === 0) return;
      runInSavepoint(() => {
        driver.runBatch(`DELETE FROM ${table} WHERE id = ?`, ids.map((id) => [id]));
      });
    },

    async clear(): Promise<void> {
      driver.run(`DELETE FROM ${table}`);
    },

    async count(): Promise<number> {
      const row = driver.get<CountRow>(`SELECT COUNT(*) as cnt FROM ${table}`);
      return Number(row?.cnt ?? 0);
    },
  };
}

/**
 * Creates a full 27-table `LocalDatabaseAdapter` backed by SQLite
 * (`expo-sqlite` on Android or `better-sqlite3` in Node/Vitest) with
 * Dexie-identical `isDirty` & `generationCounter` mutation hooks.
 */
export function createSqliteDatabaseAdapter(driver: SqliteQueryDriver): LocalDatabaseAdapter {
  let savepointSeq = 0;

  const runInSavepoint = <R>(fn: () => R): R => {
    const sp = `hf_sp_${++savepointSeq}`;
    driver.exec(`SAVEPOINT ${sp}`);
    try {
      const result = fn();
      driver.exec(`RELEASE SAVEPOINT ${sp}`);
      return result;
    } catch (error) {
      try {
        driver.exec(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`);
      } catch {
        // Savepoint may already have been released or rolled back
      }
      throw error;
    }
  };

  const tables = {} as Record<SyncTableName, TableAdapter<StorageRecord>>;
  for (const name of SYNC_TABLE_NAMES) {
    tables[name] = createSqliteTableAdapter(driver, TABLE_SQL_SPECS[name], runInSavepoint);
  }

  return serializeDatabaseOperations({
    ...tables,

    getTable<T extends { id: string } = StorageRecord>(name: SyncTableName): TableAdapter<T> {
      return tables[name] as unknown as TableAdapter<T>;
    },

    async transaction<R>(_tableNames: readonly SyncTableName[], fn: (tx: LocalDatabaseAdapter) => Promise<R>): Promise<R> {
      const sp = `hf_tx_${++savepointSeq}`;
      driver.exec(`SAVEPOINT ${sp}`);
      try {
        const result = await fn(this);
        driver.exec(`RELEASE SAVEPOINT ${sp}`);
        return result;
      } catch (error) {
        driver.exec(`ROLLBACK TO SAVEPOINT ${sp}; RELEASE SAVEPOINT ${sp}`);
        throw error;
      }
    },

    async clearAll(): Promise<void> {
      runInSavepoint(() => {
        for (const name of SYNC_TABLE_NAMES) {
          driver.run(`DELETE FROM "${TABLE_SQL_SPECS[name].sqlTable}"`);
        }
        // Remove local-only workout draft & template conflict recovery keys while leaving unrelated preferences intact.
        const hasKv = driver.get<{ name: string }>(
          `SELECT name FROM sqlite_master WHERE type = 'table' AND name = '_kv_meta'`
        );
        if (hasKv) {
          driver.run(
            `DELETE FROM "_kv_meta" WHERE key LIKE 'workoutDraft:%' OR key LIKE 'workoutTemplateConflicts:%'`
          );
        }
      });
    },
  });
}
