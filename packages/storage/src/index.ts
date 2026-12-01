export const PACKAGE_NAME = '@habitflow/storage' as const;

export {
  SYNC_TABLE_NAMES,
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

export { runStorageAdapterParityTests } from './parity-suite';
