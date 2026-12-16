import { acknowledgePush } from './acknowledge';
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { LocalDatabaseAdapter, StorageRecord, SyncTableName } from '@habitflow/storage';
import { shouldApplyRemoteRecord, upsertRowsWithColumnFallback } from '../column-fallback';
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
  logger?: SyncLogger;
}

const BATCH_SIZE = 50;
const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function resolveLatestTimestamp(records: StorageRecord[], field: 'updatedAt' | 'updated_at'): string {
  let latest = '';
  for (const r of records) {
    const val = r[field];
    if (typeof val === 'string' && val !== 'undefined' && val > latest) {
      latest = val;
    }
  }
  return latest || new Date(Date.now() - NINETY_DAYS_MS).toISOString();
}

interface IncrementalTableSpec {
  domainName: string;
  localTable: SyncTableName;
  remoteTable: string;
  timestampField: 'updatedAt' | 'updated_at';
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
  private readonly spec: IncrementalTableSpec;

  constructor(deps: CoreSyncDeps, spec: IncrementalTableSpec) {
    this.domainName = spec.domainName;
    this.db = deps.db;
    this.supabase = deps.supabase;
    this.logger = deps.logger ?? noopSyncLogger;
    this.spec = spec;
  }

  private async pushDirty(userId: string): Promise<number> {
    const table = this.db.getTable(this.spec.localTable);
    const pending = await table.getDirty(userId);
    const dirtyRows = pending.filter((row) => !row.deletedAt);
    let pushed = 0;

    // Core server tables use physical deletes. The local tombstone is the durable
    // outbox entry and survives restarts and retries until the server acknowledges.
    for (const row of pending.filter((item) => item.deletedAt)) {
      const { error } = await this.supabase.from(this.spec.remoteTable).delete()
        .eq('id', row.id).eq('user_id', userId);
      if (error) throw error;
      await acknowledgePush(this.db, this.spec.localTable, [row], true);
      pushed++;
    }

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

      await acknowledgePush(this.db, this.spec.localTable, batch);
      pushed += batch.length;
    }

    return pushed;
  }

  private async pullRemote(userId: string): Promise<number> {
    const table = this.db.getTable(this.spec.localTable);
    const localRows = await table.whereEquals('userId', userId);
    const since = resolveLatestTimestamp(localRows, this.spec.timestampField);

    const { data: remoteData, error: pullError } = await (this.supabase.from(this.spec.remoteTable) as any)
      .select('*')
      .eq('user_id', userId)
      .gt('updated_at', since);

    if (pullError) {
      throw new Error(`[${this.domainName} Pull Failure]: ${pullError.message}`);
    }
    if (!Array.isArray(remoteData) || remoteData.length === 0) return 0;

    let pulled = 0;
    await this.db.transaction([this.spec.localTable], async (tx) => {
      const table = tx.getTable(this.spec.localTable);
      for (const remote of remoteData) {
        let local = await table.get(remote.id);
        if (!local && this.spec.resolveConflict) {
          local = await this.spec.resolveConflict(tx, remote);
        }
        if (local?.isDirty || !shouldApplyRemoteRecord(local as any, remote)) continue;
        await table.put(this.spec.toLocal(remote, local));
        pulled++;
      }
    });
    return pulled;
  }

  public async sync(userId: string): Promise<SyncDomainResult> {
    const pushed = await this.pushDirty(userId);
    const pulled = await this.pullRemote(userId);
    return { pushed, pulled, status: 'success', changedTables: pulled || pushed ? [this.spec.localTable] : [] };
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
      timestampField: 'updatedAt',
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
      timestampField: 'updatedAt',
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
      timestampField: 'updatedAt',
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
      timestampField: 'updatedAt',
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
      timestampField: 'updated_at',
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
      timestampField: 'updatedAt',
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
    const dirtyRows = await this.db.userSettings.getDirty(userId);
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
      await acknowledgePush(this.db, 'userSettings', [settings]);
      pushed++;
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
    return { pushed, pulled: 1, status: 'success', changedTables: ['userSettings'] };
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
