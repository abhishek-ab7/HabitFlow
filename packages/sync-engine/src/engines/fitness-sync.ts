/* eslint-disable @typescript-eslint/no-explicit-any */
import type { FitnessDailyLog } from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';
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
  logger?: SyncLogger;
}

const FITNESS_TABLES: readonly SyncTableName[] = [
  'fitnessProfiles', 'fitnessDailyLogs', 'mealTemplates', 'mealLogs',
  'workoutSessions', 'supplementInventory', 'supplementLogs',
];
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
  const rows = (await table.whereEquals('userId', userId)).filter((r) => Boolean(r.isDirty));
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
  for (const row of rows) await table.update(row.id, { isDirty: false });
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

  public async migrateOrphanedRecords(userId: string): Promise<void> {
    if (!userId || userId === 'local-demo-user') return;
    await Promise.all(
      FITNESS_TABLES.map(async (tableName) => {
        const table = this.deps.db.getTable(tableName);
        const orphans = await table.whereEquals('userId', 'local-demo-user');
        if (orphans.length === 0) return;
        await this.deps.db.transaction([tableName], async () => {
          await Promise.all(orphans.map((o) => table.update(o.id, { userId, isDirty: true })));
        });
      })
    );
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

  public async sync(userId: string): Promise<SyncDomainResult> {
    if (!userId || userId === 'local-demo-user') {
      return { pushed: 0, pulled: 0, status: 'success', errors: [] };
    }
    const errors: string[] = [];
    await this.migrateOrphanedRecords(userId);

    const tier1 = await Promise.all([
      this.runStep(() => this.syncProfiles(userId), errors),
      this.runStep(() => this.syncDailyLogs(userId), errors),
      this.runStep(() => this.syncStandard(userId, 'mealTemplates', 'meal_templates', mapMealTemplateToRemote, mapMealTemplateToLocal), errors),
      this.runStep(() => this.syncStandard(userId, 'workoutSessions', 'workout_sessions', mapWorkoutToRemote, mapWorkoutToLocal), errors),
      this.runStep(() => this.syncStandard(userId, 'supplementInventory', 'supplement_inventory', mapSupplementToRemote, mapSupplementToLocal), errors),
    ]);
    const tier2 = await Promise.all([
      this.runStep(() => this.syncStandard(userId, 'mealLogs', 'meal_logs', mapMealLogToRemote, mapMealLogToLocal), errors),
      this.runStep(() => this.syncStandard(userId, 'supplementLogs', 'supplement_logs', mapSupplementLogToRemote, mapSupplementLogToLocal), errors),
    ]);

    const totals = [...tier1, ...tier2].reduce(
      (acc, r) => ({ pushed: acc.pushed + r.pushed, pulled: acc.pulled + r.pulled }),
      { pushed: 0, pulled: 0 }
    );
    return { pushed: totals.pushed, pulled: totals.pulled, status: errors.length > 0 ? 'partial_failure' : 'success', errors };
  }
}
