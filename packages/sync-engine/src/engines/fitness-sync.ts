import { FITNESS_TABLES } from '@habitflow/storage';
import { acknowledgePush } from './acknowledge';
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  readTemplateConflictsFromKv,
  upsertTemplateConflictInKv,
  type FitnessDailyLog,
  type KeyValueStorageAdapter,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';
import {
  syncWorkoutTemplatesTable,
  type TemplateConflictPersistence,
} from './workout-template-sync';
import {
  isMissingRelationError,
  isRemoteTableMissing,
  markRemoteTableMissing,
  shouldApplyRemoteRecord,
  upsertRowsWithColumnFallback,
} from '../column-fallback';
import {
  mapDailyLogToLocal,
  mapDailyLogToRemote,
  mergeDailyLogWithRemote,
  toNum,
} from '../mappers/fitness-daily-merge';
import {
  mapMealLogToLocal,
  mapMealLogToRemote,
  mapMealTemplateToLocal,
  mapMealTemplateToRemote,
  mapProfileToLocal,
  mapProfileToRemote,
  mapSupplementLogToLocal,
  mapSupplementLogToRemote,
  mapSupplementToLocal,
  mapSupplementToRemote,
  mapWorkoutToLocal,
  mapWorkoutToRemote,
} from '../mappers/fitness-mappers';
import {
  type ISynchronizer,
  type SupabaseClientLike,
  type SyncDomainResult,
  type SyncLogger,
  noopSyncLogger,
} from '../types';

export interface FitnessSyncDeps {
  db: LocalDatabaseAdapter;
  supabase: SupabaseClientLike;
  kv?: KeyValueStorageAdapter;
  conflictStore?: TemplateConflictPersistence;
  logger?: SyncLogger;
}


const CHUNK_SIZE = 50;

function compareFitnessRecency(
  a: { deletedAt?: string | null; generationCounter?: number; updatedAt?: string },
  b: { deletedAt?: string | null; generationCounter?: number; updatedAt?: string }
): number {
  if (Boolean(a.deletedAt) !== Boolean(b.deletedAt)) return a.deletedAt ? 1 : -1;
  const genDiff = toNum(b.generationCounter, 0) - toNum(a.generationCounter, 0);
  if (genDiff !== 0) return genDiff;
  return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
}

async function pullFitnessTable(
  supabase: SupabaseClientLike,
  remoteTable: string,
  userId: string,
  logger: SyncLogger
): Promise<any[] | null> {
  if (isRemoteTableMissing(remoteTable)) return null;
  const { data, error } = await (supabase.from(remoteTable) as any).select('*').eq('user_id', userId);
  if (error) {
    if (isMissingRelationError(error)) {
      markRemoteTableMissing(remoteTable, logger);
      return null;
    }
    throw error;
  }
  return Array.isArray(data) ? data : [];
}

async function pushDirtyRows(
  deps: FitnessSyncDeps,
  userId: string,
  localTable: SyncTableName,
  remoteTable: string,
  toRemote: (item: any, uid: string) => Record<string, unknown>,
  onConflict?: string
): Promise<number> {
  const logger = deps.logger ?? noopSyncLogger;
  if (isRemoteTableMissing(remoteTable)) return 0;
  const table = deps.db.getTable(localTable);
  const rows = await table.getDirty(userId);
  if (rows.length === 0) return 0;

  const payloads = rows.map((row) => toRemote(row, userId));
  for (let i = 0; i < payloads.length; i += CHUNK_SIZE) {
    const { error } = await upsertRowsWithColumnFallback(
      deps.supabase,
      remoteTable,
      payloads.slice(i, i + CHUNK_SIZE),
      { onConflict, logger }
    );
    if (error) {
      if (isMissingRelationError(error)) {
        markRemoteTableMissing(remoteTable, logger);
        return 0;
      }
      throw error;
    }
  }
  await acknowledgePush(deps.db, localTable, rows);
  return rows.length;
}

async function pullStandardRows(
  deps: FitnessSyncDeps,
  userId: string,
  localTable: SyncTableName,
  remoteTable: string,
  toLocal: (remote: any) => StorageRecord
): Promise<number> {
  const remoteRows = await pullFitnessTable(deps.supabase, remoteTable, userId, deps.logger ?? noopSyncLogger);
  if (remoteRows === null) return 0;

  const table = deps.db.getTable(localTable);
  const localMap = new Map((await table.whereEquals('userId', userId)).map((r) => [r.id, r]));
  let pulled = 0;
  for (const r of remoteRows) {
    const local = localMap.get(r.id);
    if (local?.isDirty) continue;
    if (!local || shouldApplyRemoteRecord(local as any, r)) {
      await table.put(toLocal(r));
      pulled++;
    }
  }
  return pulled;
}

export class FitnessSyncEngine implements ISynchronizer {
  public readonly domainName = 'Fitness';
  private readonly deps: FitnessSyncDeps;
  private readonly logger: SyncLogger;

  constructor(deps: FitnessSyncDeps) {
    this.deps = deps;
    this.logger = deps.logger ?? noopSyncLogger;
  }

  public async migrateOrphanedRecords(userId: string, tables = FITNESS_TABLES): Promise<SyncTableName[]> {
    if (!userId || userId === 'local-demo-user') return [];
    const changed: SyncTableName[] = [];
    await Promise.all(
      tables.map(async (tableName) => {
        const table = this.deps.db.getTable(tableName);
        const orphans = await table.whereEquals('userId', 'local-demo-user');
        if (orphans.length === 0) return;
        await this.deps.db.transaction([tableName], async (tx) => {
          await Promise.all(orphans.map((o) => tx.getTable(tableName).update(o.id, { userId, isDirty: true })));
        });
        changed.push(tableName);
      })
    );
    return changed;
  }

  private async deduplicateProfiles(userId: string): Promise<void> {
    const profiles = await this.deps.db.fitnessProfiles.whereEquals('userId', userId);
    if (profiles.length <= 1) return;
    profiles.sort(compareFitnessRecency as any);
    await this.deps.db.fitnessProfiles.bulkDelete(profiles.slice(1).map((p) => p.id));
  }

  private async deduplicateDailyLogs(userId: string): Promise<void> {
    const logs = await this.deps.db.fitnessDailyLogs.whereEquals('userId', userId);
    const byDate = new Map<string, StorageRecord[]>();
    for (const row of logs) {
      const key = String(row.date || '');
      const list = byDate.get(key) || [];
      list.push(row);
      byDate.set(key, list);
    }
    const toDelete: string[] = [];
    for (const group of byDate.values()) {
      if (group.length <= 1) continue;
      group.sort(compareFitnessRecency as any);
      for (const dup of group.slice(1)) toDelete.push(dup.id);
    }
    if (toDelete.length > 0) await this.deps.db.fitnessDailyLogs.bulkDelete(toDelete);
  }

  public async syncProfiles(userId: string): Promise<{ pushed: number; pulled: number }> {
    let pulled = 0;
    await this.deduplicateProfiles(userId);
    const remoteRows = await pullFitnessTable(this.deps.supabase, 'fitness_profiles', userId, this.logger);
    if (remoteRows === null) return { pushed: 0, pulled: 0 };

    const localProfile = (await this.deps.db.fitnessProfiles.whereEquals('userId', userId))[0];
    for (const r of remoteRows) {
      if (!localProfile || (!localProfile.isDirty && shouldApplyRemoteRecord(localProfile as any, r))) {
        if (localProfile && localProfile.id !== r.id) await this.deps.db.fitnessProfiles.delete(localProfile.id);
        await this.deps.db.fitnessProfiles.put(mapProfileToLocal(r) as unknown as StorageRecord);
        pulled++;
      } else if (localProfile.id !== r.id) {
        await this.deps.db.fitnessProfiles.delete(localProfile.id);
        await this.deps.db.fitnessProfiles.put({ ...localProfile, id: r.id, isDirty: true });
      }
    }
    const pushed = await pushDirtyRows(
      this.deps, userId, 'fitnessProfiles', 'fitness_profiles', mapProfileToRemote, 'user_id'
    );
    return { pushed, pulled };
  }

  public async syncDailyLogs(userId: string): Promise<{ pushed: number; pulled: number }> {
    let pulled = 0;
    await this.deduplicateDailyLogs(userId);
    const remoteRows = await pullFitnessTable(this.deps.supabase, 'fitness_daily_logs', userId, this.logger);
    if (remoteRows === null) return { pushed: 0, pulled: 0 };

    const localLogs = (await this.deps.db.fitnessDailyLogs.whereEquals('userId', userId)) as unknown as FitnessDailyLog[];
    const localByDate = new Map(localLogs.map((row) => [row.date, row]));
    const localById = new Map(localLogs.map((row) => [row.id, row]));

    for (const r of remoteRows) {
      const localMatch = localByDate.get(r.date) || localById.get(r.id);
      if (!localMatch) {
        const next = mapDailyLogToLocal(r);
        await this.deps.db.fitnessDailyLogs.put(next as unknown as StorageRecord);
        localByDate.set(next.date, next);
        pulled++;
      } else if (localMatch.isDirty) {
        const { merged } = mergeDailyLogWithRemote(localMatch, r);
        if (localMatch.id !== merged.id) await this.deps.db.fitnessDailyLogs.delete(localMatch.id);
        await this.deps.db.fitnessDailyLogs.put(merged as unknown as StorageRecord);
        localByDate.set(merged.date, merged);
        pulled++;
      } else if (shouldApplyRemoteRecord(localMatch as any, r)) {
        const next = mapDailyLogToLocal(r, localMatch.createdAt);
        if (localMatch.id !== next.id) await this.deps.db.fitnessDailyLogs.delete(localMatch.id);
        await this.deps.db.fitnessDailyLogs.put(next as unknown as StorageRecord);
        localByDate.set(next.date, next);
        pulled++;
      }
    }

    await this.deduplicateDailyLogs(userId);
    const pushed = await pushDirtyRows(
      this.deps, userId, 'fitnessDailyLogs', 'fitness_daily_logs', mapDailyLogToRemote, 'user_id,date'
    );
    return { pushed, pulled };
  }

  private async syncStandard(
    userId: string,
    localTable: SyncTableName,
    remoteTable: string,
    toRemote: (item: any, uid: string) => Record<string, unknown>,
    toLocal: (r: any) => unknown
  ): Promise<{ pushed: number; pulled: number }> {
    const pushed = await pushDirtyRows(this.deps, userId, localTable, remoteTable, toRemote);
    const pulled = await pullStandardRows(this.deps, userId, localTable, remoteTable, (r) => toLocal(r) as StorageRecord);
    return { pushed, pulled };
  }

  private async runStep(
    fn: () => Promise<{ pushed: number; pulled: number }>,
    errors: string[]
  ): Promise<{ pushed: number; pulled: number }> {
    try {
      return await fn();
    } catch (err: unknown) {
      this.logger.error('[FitnessSyncEngine] step failed', err);
      errors.push(err instanceof Error ? err.message : String(err));
      return { pushed: 0, pulled: 0 };
    }
  }

  public async sync(userId: string, tables = FITNESS_TABLES): Promise<SyncDomainResult> {
    if (!userId || userId === 'local-demo-user') {
      return { pushed: 0, pulled: 0, status: 'success', errors: [] };
    }
    const errors: string[] = [];
    const changedTables = new Set(await this.migrateOrphanedRecords(userId, tables));
    const run = async (table: SyncTableName, fn: () => Promise<{ pushed: number; pulled: number }>) => {
      if (!tables.includes(table)) return { pushed: 0, pulled: 0 };
      const result = await this.runStep(fn, errors);
      if (result.pulled || result.pushed) changedTables.add(table);
      return result;
    };

    const conflictStore: TemplateConflictPersistence | undefined =
      this.deps.conflictStore ??
      (this.deps.kv
        ? {
            getByTemplateId: async (uid, templateId) => {
              const list = await readTemplateConflictsFromKv(this.deps.kv!, uid);
              return list.find((item) => item.templateId === templateId);
            },
            save: async (record) => {
              await upsertTemplateConflictInKv(this.deps.kv!, record);
            },
          }
        : undefined);

    const tier1 = await Promise.all([
      run('fitnessProfiles', () => this.syncProfiles(userId)),
      run('fitnessDailyLogs', () => this.syncDailyLogs(userId)),
      run('mealTemplates', () => this.syncStandard(userId, 'mealTemplates', 'meal_templates', mapMealTemplateToRemote, mapMealTemplateToLocal)),
      run('workoutSessions', () => this.syncStandard(userId, 'workoutSessions', 'workout_sessions', mapWorkoutToRemote, mapWorkoutToLocal)),
      run('workoutTemplates', () =>
        syncWorkoutTemplatesTable(
          { db: this.deps.db, supabase: this.deps.supabase, logger: this.logger, conflictStore },
          userId
        )
      ),
      run('supplementInventory', () => this.syncStandard(userId, 'supplementInventory', 'supplement_inventory', mapSupplementToRemote, mapSupplementToLocal)),
    ]);
    const tier2 = await Promise.all([
      run('mealLogs', () => this.syncStandard(userId, 'mealLogs', 'meal_logs', mapMealLogToRemote, mapMealLogToLocal)),
      run('supplementLogs', () => this.syncStandard(userId, 'supplementLogs', 'supplement_logs', mapSupplementLogToRemote, mapSupplementLogToLocal)),
    ]);

    const totals = [...tier1, ...tier2].reduce(
      (acc, r) => ({ pushed: acc.pushed + r.pushed, pulled: acc.pulled + r.pulled }),
      { pushed: 0, pulled: 0 }
    );
    return { changedTables: [...changedTables], pushed: totals.pushed, pulled: totals.pulled, status: errors.length > 0 ? 'partial_failure' : 'success', errors };
  }
}
