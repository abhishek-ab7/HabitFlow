/* eslint-disable @typescript-eslint/no-explicit-any */
import type { KeyValueStorageAdapter } from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';
import { shouldApplyRemoteRecord, upsertRowsWithColumnFallback } from '../column-fallback';
import { pullSyncPages, sameLocalRevision } from '../sync-pages';
import {
  buildRemoteSettingsPayload,
  mapCompletionToRemoteRow,
  mapGoalToRemoteRow,
  mapHabitToLegacyRow,
  mapHabitToRemoteRow,
  mapMilestoneToRemoteRow,
  mapMoodLogToRemoteRow,
  mapRemoteSettingsToLocal,
  mapRemoteToLocalCompletion,
  mapRemoteToLocalGoal,
  mapRemoteToLocalHabit,
  mapRemoteToLocalMilestone,
  mapRemoteToLocalMoodLog,
  mapRemoteToLocalTask,
  mapTaskToRemoteRow,
} from '../mappers/core-mappers';
import {
  type ISynchronizer,
  type SupabaseClientLike,
  type SyncDomainResult,
  type SyncLogger,
  noopSyncLogger,
} from '../types';

export interface CoreSyncDeps {
  db: LocalDatabaseAdapter;
  supabase: SupabaseClientLike;
  kv?: KeyValueStorageAdapter;
  logger?: SyncLogger;
}

const BATCH_SIZE = 50;

function isDirtyRecord(record: Record<string, unknown>): boolean {
  return record.isDirty === true || record.isDirty === 1;
}

interface IncrementalTableSpec {
  domainName: string;
  localTable: SyncTableName;
  remoteTable: string;
  onConflict: string;
  toRemote: (userId: string, item: any) => Record<string, unknown>;
  toLegacyRemote?: (userId: string, item: any) => Record<string, unknown>;
  toLocal: (remote: any, local: any) => StorageRecord;
  resolveConflict?: (db: LocalDatabaseAdapter, remote: any) => Promise<StorageRecord | undefined>;
}

class IncrementalCoreTableSynchronizer implements ISynchronizer {
  public readonly domainName: string;
  private readonly db: LocalDatabaseAdapter;
  private readonly supabase: SupabaseClientLike;
  private readonly logger: SyncLogger;
  private readonly kv: KeyValueStorageAdapter | undefined;
  private readonly spec: IncrementalTableSpec;

  constructor(deps: CoreSyncDeps, spec: IncrementalTableSpec) {
    this.domainName = spec.domainName;
    this.db = deps.db;
    this.supabase = deps.supabase;
    this.logger = deps.logger ?? noopSyncLogger;
    this.kv = deps.kv;
    this.spec = spec;
  }

  private async pushDirty(userId: string): Promise<number> {
    const table = this.db.getTable(this.spec.localTable);
    const allUserRows = await table.whereEquals('userId', userId);
    const dirtyRows = allUserRows.filter((row) => isDirtyRecord(row));
    let pushed = 0;

    for (let i = 0; i < dirtyRows.length; i += BATCH_SIZE) {
      const batch = dirtyRows.slice(i, i + BATCH_SIZE);
      const payload = batch.map((row) => this.spec.toRemote(userId, row));
      const { error } = await upsertRowsWithColumnFallback(
        this.supabase,
        this.spec.remoteTable,
        payload,
        { onConflict: this.spec.onConflict, logger: this.logger }
      );

      if (error) {
        if (this.spec.toLegacyRemote) {
          const legacyPayload = batch.map((row) => this.spec.toLegacyRemote!(userId, row));
          const { error: fallbackError } = await (this.supabase.from(this.spec.remoteTable) as any).upsert(
            legacyPayload,
            { onConflict: this.spec.onConflict }
          );
          if (fallbackError) {
            throw new Error(`[${this.domainName} Bulk Push Failure]: ${fallbackError.message}`);
          }
        } else {
          throw new Error(`[${this.domainName} Bulk Push Failure]: ${String(error.message ?? error)}`);
        }
      }

      await this.db.transaction([this.spec.localTable], async () => {
        for (const row of batch) {
          const current = await table.get(row.id);
          if (sameLocalRevision(row, current)) {
            await table.update(row.id, { isDirty: false });
            pushed++;
          }
        }
      });
    }

    return pushed;
  }

  private async pullRemote(userId: string): Promise<number> {
    const table = this.db.getTable(this.spec.localTable);
    return pullSyncPages<any>(this.supabase, this.kv, userId, this.spec.remoteTable, (remoteData) =>
      this.db.transaction([this.spec.localTable], async () => {
        let pulled = 0;
        for (const remote of remoteData) {
          let local = await table.get(remote.id);
          if (local && local.userId !== userId) continue;
          if (!local && this.spec.resolveConflict) {
            local = await this.spec.resolveConflict(this.db, remote);
          }
          if (!shouldApplyRemoteRecord(local as any, remote)) continue;
          await table.put(this.spec.toLocal(remote, local));
          pulled++;
        }
        return pulled;
      }));
  }

  public async sync(userId: string): Promise<SyncDomainResult> {
    const pushed = await this.pushDirty(userId);
    const pulled = await this.pullRemote(userId);
    return { pushed, pulled, status: 'success' };
  }
}

async function resolveSameDateMoodConflict(
  db: LocalDatabaseAdapter,
  remote: any
): Promise<StorageRecord | undefined> {
  if (!remote.date) return undefined;
  const matches = await db.moodLogs.whereCompound(['userId', 'date'], [remote.user_id, remote.date]);
  const sameDate = matches[0];
  if (!sameDate || sameDate.id === remote.id) return undefined;

  const remoteGen = Number(remote.generation_counter || 0);
  const localGen = Number(sameDate.generationCounter || 0);
  const preferRemote =
    remoteGen !== localGen
      ? remoteGen > localGen
      : new Date(remote.updated_at || 0).getTime() >=
        new Date(String(sameDate.updatedAt || 0)).getTime();

  if (preferRemote) {
    await db.moodLogs.delete(sameDate.id);
    return undefined;
  }
  return sameDate;
}

export class HabitsSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'habits',
      localTable: 'habits',
      remoteTable: 'habits',
      onConflict: 'id',
      toRemote: mapHabitToRemoteRow,
      toLegacyRemote: mapHabitToLegacyRow,
      toLocal: (r, l) => mapRemoteToLocalHabit(r, l) as unknown as StorageRecord,
    });
  }
}

export class CompletionsSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'completions',
      localTable: 'completions',
      remoteTable: 'completions',
      onConflict: 'habit_id,date',
      toRemote: mapCompletionToRemoteRow,
      toLocal: (r, l) => mapRemoteToLocalCompletion(r, l) as unknown as StorageRecord,
    });
  }
}

export class GoalsSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'goals',
      localTable: 'goals',
      remoteTable: 'goals',
      onConflict: 'id',
      toRemote: mapGoalToRemoteRow,
      toLocal: (r, l) => mapRemoteToLocalGoal(r, l) as unknown as StorageRecord,
    });
  }
}

export class MilestonesSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'milestones',
      localTable: 'milestones',
      remoteTable: 'milestones',
      onConflict: 'id',
      toRemote: mapMilestoneToRemoteRow,
      toLocal: (r) => mapRemoteToLocalMilestone(r) as unknown as StorageRecord,
    });
  }
}

export class TasksSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'tasks',
      localTable: 'tasks',
      remoteTable: 'tasks',
      onConflict: 'id',
      toRemote: mapTaskToRemoteRow,
      toLocal: (r, l) => mapRemoteToLocalTask(r, l?.metadata) as unknown as StorageRecord,
    });
  }
}

export class MoodLogsSyncEngine extends IncrementalCoreTableSynchronizer {
  constructor(deps: CoreSyncDeps) {
    super(deps, {
      domainName: 'mood_logs',
      localTable: 'moodLogs',
      remoteTable: 'mood_logs',
      onConflict: 'user_id,date',
      toRemote: mapMoodLogToRemoteRow,
      toLocal: (r) => mapRemoteToLocalMoodLog(r) as unknown as StorageRecord,
      resolveConflict: resolveSameDateMoodConflict,
    });
  }
}

export class UserSettingsSyncEngine implements ISynchronizer {
  public readonly domainName = 'user_settings';
  private readonly db: LocalDatabaseAdapter;
  private readonly supabase: SupabaseClientLike;
  private readonly logger: SyncLogger;

  constructor(deps: CoreSyncDeps) {
    this.db = deps.db;
    this.supabase = deps.supabase;
    this.logger = deps.logger ?? noopSyncLogger;
  }

  public async sync(userId: string): Promise<SyncDomainResult> {
    const localRows = await this.db.userSettings.whereEquals('userId', userId);
    const dirtyRows = localRows.filter((s) => isDirtyRecord(s));
    let pushed = 0;

    for (const settings of dirtyRows) {
      const payload = buildRemoteSettingsPayload(userId, settings);
      const { error } = await upsertRowsWithColumnFallback(this.supabase, 'user_settings', payload, {
        onConflict: 'user_id',
        logger: this.logger,
      });
      if (error) {
        throw new Error(`[user_settings Push Failure]: ${String(error.message ?? error)}`);
      }
      await this.db.transaction(['userSettings'], async () => {
        const current = await this.db.userSettings.get(settings.id);
        if (!sameLocalRevision(settings, current)) return;
        await this.db.userSettings.update(settings.id, { isDirty: false });
        pushed++;
      });
    }

    const { data: remoteData, error: pullError } = await (this.supabase.from('user_settings') as any)
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (pullError) {
      throw new Error(`[user_settings Pull Failure]: ${pullError.message}`);
    }
    if (!remoteData) {
      return { pushed, pulled: 0, status: 'success' };
    }

    const local = (await this.db.userSettings.whereEquals('userId', userId))[0];
    if (!shouldApplyRemoteRecord(local as any, remoteData)) {
      return { pushed, pulled: 0, status: 'success' };
    }

    const mapped = mapRemoteSettingsToLocal(remoteData, local, userId) as StorageRecord;
    if (local) {
      await this.db.userSettings.update(local.id, mapped);
    } else {
      await this.db.userSettings.add(mapped);
    }
    return { pushed, pulled: 1, status: 'success' };
  }
}

export function createCoreSynchronizers(deps: CoreSyncDeps): ISynchronizer[] {
  return [
    new HabitsSyncEngine(deps),
    new CompletionsSyncEngine(deps),
    new GoalsSyncEngine(deps),
    new TasksSyncEngine(deps),
    new MilestonesSyncEngine(deps),
    new UserSettingsSyncEngine(deps),
    new MoodLogsSyncEngine(deps),
  ];
}
