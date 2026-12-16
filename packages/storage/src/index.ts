export const ACTIVE_USER_KV_KEY = 'habitflow_active_user_id';
export const PACKAGE_NAME = '@habitflow/storage' as const;

export {
  SYNC_TABLE_NAMES,
  FINANCE_TABLE_NAMES,
  FITNESS_TABLES,
  DEXIE_TO_SUPABASE_TABLE,
  SUPABASE_TO_DEXIE_TABLE,
  type SyncTableName,
  type SupabaseTableName,
} from './table-names';

export {
  applyCreateSyncMeta,
  applyUpdateSyncMeta,
  type SyncMetadata,
} from './mutation-hooks';

export type {
  StorageRecord,
  WhereRangeOptions,
  TableAdapter,
  LocalDatabaseAdapter,
} from './database-adapter';

export { createMemoryDatabaseAdapter } from './memory-adapter';

export {
  createDexieDatabaseAdapter,
  type DexieLikeDatabase,
  type DexieLikeTable,
  type DexieLikeWhereClause,
  type DexieLikeCollection,
} from './dexie-adapter';

export { serializeDatabaseOperations } from './serialized-database';
