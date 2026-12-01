import type { SyncMetadata } from './mutation-hooks';
import type { SyncTableName } from './table-names';

export interface StorageRecord extends SyncMetadata {
  id: string;
  [key: string]: unknown;
}

export interface WhereRangeOptions {
  /** Include lower bound (default: true) */
  includeLower?: boolean;
  /** Include upper bound (default: true) */
  includeUpper?: boolean;
}

export interface TableAdapter<T extends { id: string } = StorageRecord> {
  get(id: string): Promise<T | undefined>;
  getAll(): Promise<T[]>;
  whereEquals<K extends keyof T & string>(field: K, value: T[K]): Promise<T[]>;
  whereCompound(
    fields: readonly (keyof T & string)[],
    values: readonly unknown[]
  ): Promise<T[]>;
  whereBetween(
    field: keyof T & string,
    lower: string | number,
    upper: string | number,
    options?: WhereRangeOptions
  ): Promise<T[]>;
  add(record: T): Promise<string>;
  put(record: T): Promise<string>;
  update(id: string, changes: Partial<T>): Promise<number>;
  delete(id: string): Promise<void>;
  bulkAdd(records: readonly T[]): Promise<void>;
  bulkPut(records: readonly T[]): Promise<void>;
  bulkDelete(ids: readonly string[]): Promise<void>;
  clear(): Promise<void>;
  count(): Promise<number>;
}

export interface LocalDatabaseAdapter {
  readonly habits: TableAdapter<StorageRecord>;
  readonly completions: TableAdapter<StorageRecord>;
  readonly goals: TableAdapter<StorageRecord>;
  readonly milestones: TableAdapter<StorageRecord>;
  readonly userSettings: TableAdapter<StorageRecord>;
  readonly tasks: TableAdapter<StorageRecord>;
  readonly moodLogs: TableAdapter<StorageRecord>;
  readonly financeCategories: TableAdapter<StorageRecord>;
  readonly financeAccounts: TableAdapter<StorageRecord>;
  readonly financeTransactions: TableAdapter<StorageRecord>;
  readonly financeBudgets: TableAdapter<StorageRecord>;
  readonly monthlyCommitments: TableAdapter<StorageRecord>;
  readonly debtRecords: TableAdapter<StorageRecord>;
  readonly debtInstallments: TableAdapter<StorageRecord>;
  readonly emiTrackers: TableAdapter<StorageRecord>;
  readonly financeSipPlans: TableAdapter<StorageRecord>;
  readonly financeCategorizationRules: TableAdapter<StorageRecord>;
  readonly financeRecurringBills: TableAdapter<StorageRecord>;
  readonly financeNetWorthSnapshots: TableAdapter<StorageRecord>;
  readonly creditCardStatements: TableAdapter<StorageRecord>;
  readonly fitnessProfiles: TableAdapter<StorageRecord>;
  readonly fitnessDailyLogs: TableAdapter<StorageRecord>;
  readonly mealTemplates: TableAdapter<StorageRecord>;
  readonly mealLogs: TableAdapter<StorageRecord>;
  readonly workoutSessions: TableAdapter<StorageRecord>;
  readonly supplementInventory: TableAdapter<StorageRecord>;
  readonly supplementLogs: TableAdapter<StorageRecord>;

  getTable<T extends { id: string } = StorageRecord>(name: SyncTableName): TableAdapter<T>;
  transaction<R>(tableNames: readonly SyncTableName[], fn: () => Promise<R>): Promise<R>;
  clearAll(): Promise<void>;
}
