export const PACKAGE_NAME = '@habitflow/sync-engine' as const;

export type {
  ISynchronizer,
  SyncDomainStatus,
  SyncDomainResult,
  SyncDomainReportDetail,
  SyncReport,
  SyncStatus,
  PendingOperation,
  SyncLogger,
  SupabaseClientLike,
  SyncEngineConfig,
  SyncEngineInstance,
} from './types';
export { noopSyncLogger } from './types';

export {
  resolveConflict,
  mergeGamificationFields,
  type ConflictResolutionResult,
  type ConflictResolutionOptions,
  type ComparableRecord,
} from './conflict-resolution';

export {
  isMissingRelationError,
  extractMissingColumnName,
  isMissingColumnKnown,
  stripKnownMissingColumnsFromRow,
  recordMissingColumnForTable,
  clearMissingColumnCache,
  isRemoteTableMissing,
  markRemoteTableMissing,
  clearMissingTableCache,
  shouldApplyRemoteRecord,
  upsertRowsWithColumnFallback,
  type PostgrestErrorLike,
} from './column-fallback';

export { SyncCoordinator, type SyncCoordinatorCallbacks } from './sync-coordinator';

export * from './mappers/core-mappers';
export * from './mappers/finance-mappers';
export * from './mappers/fitness-daily-merge';
export * from './mappers/fitness-mappers';

export {
  HabitsSyncEngine,
  CompletionsSyncEngine,
  GoalsSyncEngine,
  MilestonesSyncEngine,
  TasksSyncEngine,
  UserSettingsSyncEngine,
  MoodLogsSyncEngine,
  createCoreSynchronizers,
  type CoreSyncDeps,
} from './engines/core-sync';

export {
  FinanceSyncEngine,
  resolveCategoryConflict,
  resolveAccountConflict,
  type FinanceSyncDeps,
} from './engines/finance-sync';

export { FitnessSyncEngine, type FitnessSyncDeps } from './engines/fitness-sync';

export { createSyncEngine, REALTIME_SUPABASE_TABLES } from './sync-engine';
export * from './permanent-deletions';
export * from './sync-pages';
