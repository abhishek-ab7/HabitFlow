/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  areTemplatesContentEqual,
  generateUuid,
  getNowIso,
  type WorkoutTemplate,
  type WorkoutTemplateConflictKind,
  type WorkoutTemplateConflictRecord,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord } from '@habitflow/storage';
import {
  isMissingRelationError,
  isRemoteTableMissing,
  markRemoteTableMissing,
  shouldApplyRemoteRecord,
} from '../column-fallback';
import {
  mapWorkoutTemplateToLocal,
  mapWorkoutTemplateToRemote,
} from '../mappers/fitness-mappers';
import { type SupabaseClientLike, type SyncLogger, noopSyncLogger } from '../types';

export interface TemplateConflictPersistence {
  getByTemplateId(userId: string, templateId: string): Promise<WorkoutTemplateConflictRecord | undefined>;
  save(record: WorkoutTemplateConflictRecord): Promise<void>;
}

export interface WorkoutTemplateSyncDeps {
  db: LocalDatabaseAdapter;
  supabase: SupabaseClientLike;
  logger?: SyncLogger;
  conflictStore?: TemplateConflictPersistence;
}

const REMOTE_TABLE = 'workout_templates';

function cloneTemplate(t: WorkoutTemplate): WorkoutTemplate {
  return {
    ...t,
    exercises: (t.exercises ?? []).map((ex) => ({
      ...ex,
      sets: (ex.sets ?? []).map((s) => ({ ...s })),
    })),
  };
}

function classifyConflict(
  local: WorkoutTemplate,
  remote: WorkoutTemplate | null
): WorkoutTemplateConflictKind {
  if (!remote || (Boolean(remote.deletedAt) && !local.deletedAt)) {
    return 'remote_deleted';
  }
  if (Boolean(local.deletedAt) && !remote.deletedAt) {
    return 'delete_conflict';
  }
  return 'edit_conflict';
}

async function recordConflict(
  conflictStore: TemplateConflictPersistence | undefined,
  userId: string,
  local: WorkoutTemplate,
  remote: WorkoutTemplate | null
): Promise<void> {
  if (!conflictStore) return;
  const existing = await conflictStore.getByTemplateId(userId, local.id);
  const record: WorkoutTemplateConflictRecord = {
    id: `${userId}:${local.id}`,
    userId,
    templateId: local.id,
    copyId: existing?.copyId || generateUuid(),
    kind: classifyConflict(local, remote),
    localSnapshot: cloneTemplate(local),
    serverSnapshot: remote ? cloneTemplate(remote) : null,
    detectedAt: getNowIso(),
  };
  await conflictStore.save(record);
}

async function acknowledgeTemplatePush(
  db: LocalDatabaseAdapter,
  localId: string,
  sentLocalGen: number,
  acceptedRemoteGen: number
): Promise<void> {
  await db.transaction(['workoutTemplates'], async (tx) => {
    const table = tx.getTable<WorkoutTemplate>('workoutTemplates');
    const current = await table.get(localId);
    if (!current) return;
    // Preserve pending edits made while the push was in flight.
    if ((current.generationCounter ?? 1) !== sentLocalGen) {
      await table.update(localId, {
        lastAckedGeneration: acceptedRemoteGen,
        isDirty: true,
        generationCounter: current.generationCounter,
      } as Partial<WorkoutTemplate>);
      return;
    }
    await table.update(localId, {
      isDirty: false,
      generationCounter: acceptedRemoteGen,
      lastAckedGeneration: acceptedRemoteGen,
    } as Partial<WorkoutTemplate>);
  });
}

async function fetchRemoteTemplate(
  supabase: SupabaseClientLike,
  userId: string,
  id: string
): Promise<{ row: WorkoutTemplate | null; raw: any | null }> {
  const query = (supabase.from(REMOTE_TABLE) as any)
    .select('*')
    .eq('id', id)
    .eq('user_id', userId);
  const res = typeof query.maybeSingle === 'function' ? await query.maybeSingle() : await query;
  if (res?.error) throw res.error;
  const raw = Array.isArray(res?.data) ? res.data[0] ?? null : res?.data ?? null;
  return { raw, row: raw ? mapWorkoutTemplateToLocal(raw) : null };
}

async function executeConditionalUpdate(
  supabase: SupabaseClientLike,
  payload: Record<string, unknown>,
  userId: string,
  expectedRemoteGen: number
): Promise<{ supported: boolean; rows: any[] | null; error: any }> {
  const fromApi = supabase.from(REMOTE_TABLE) as any;
  if (typeof fromApi.update !== 'function') {
    return { supported: false, rows: null, error: null };
  }
  const updateBuilder = fromApi
    .update(payload)
    .eq('id', payload.id)
    .eq('user_id', userId)
    .eq('generation_counter', expectedRemoteGen);
  const res =
    typeof updateBuilder.select === 'function'
      ? await updateBuilder.select('*')
      : await updateBuilder;
  return {
    supported: true,
    rows: Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [],
    error: res?.error ?? null,
  };
}

async function executeUpsert(
  supabase: SupabaseClientLike,
  payload: Record<string, unknown>
): Promise<{ rows: any[] | null; error: any }> {
  const fromApi = supabase.from(REMOTE_TABLE) as any;
  const resOrBuilder = fromApi.upsert([payload], { onConflict: 'id' });
  const res =
    resOrBuilder && typeof resOrBuilder.select === 'function'
      ? await resOrBuilder.select('*')
      : await resOrBuilder;
  const rows =
    res?.data === undefined || res?.data === null
      ? null
      : Array.isArray(res.data)
        ? res.data
        : [res.data];
  return { rows, error: res?.error ?? null };
}

async function applyRemoteTemplate(
  db: LocalDatabaseAdapter,
  remote: WorkoutTemplate
): Promise<void> {
  await db.getTable<WorkoutTemplate>('workoutTemplates').put({
    ...remote,
    isDirty: false,
    lastAckedGeneration: remote.generationCounter ?? 1,
  });
}

async function handleDirtyTemplate(params: {
  deps: WorkoutTemplateSyncDeps;
  userId: string;
  local: WorkoutTemplate;
  remote: WorkoutTemplate | undefined;
  logger: SyncLogger;
}): Promise<{ pushed: number; pulled: number; missingTable?: boolean }> {
  const { deps, userId, local, remote, logger } = params;
  const sentLocalGen = local.generationCounter ?? 1;
  const lastAcked = local.lastAckedGeneration ?? 0;

  if (remote) {
    const remoteGen = remote.generationCounter ?? 1;
    if (remoteGen > lastAcked) {
      if (areTemplatesContentEqual(local, remote)) {
        await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, remoteGen);
        return { pushed: 0, pulled: 0 };
      }
      await recordConflict(deps.conflictStore, userId, local, remote);
      await applyRemoteTemplate(deps.db, remote);
      return { pushed: 0, pulled: 1 };
    }

    const nextGen = Math.max(sentLocalGen, remoteGen + 1);
    const payload = mapWorkoutTemplateToRemote(local, userId, nextGen);
    const cond = await executeConditionalUpdate(deps.supabase, payload, userId, remoteGen);
    if (cond.error) {
      if (isMissingRelationError(cond.error)) {
        markRemoteTableMissing(REMOTE_TABLE, logger);
        return { pushed: 0, pulled: 0, missingTable: true };
      }
      throw cond.error;
    }

    if (cond.supported) {
      const returned = cond.rows?.[0];
      if (returned) {
        const mapped = mapWorkoutTemplateToLocal(returned);
        if (mapped.generationCounter === nextGen && areTemplatesContentEqual(local, mapped)) {
          await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, nextGen);
          return { pushed: 1, pulled: 0 };
        }
        await recordConflict(deps.conflictStore, userId, local, mapped);
        await applyRemoteTemplate(deps.db, mapped);
        return { pushed: 0, pulled: 1 };
      }

      // Conditional update affected 0 rows: re-fetch server state to distinguish retry vs conflict.
      const latest = await fetchRemoteTemplate(deps.supabase, userId, local.id);
      if (latest.row) {
        if (areTemplatesContentEqual(local, latest.row)) {
          await acknowledgeTemplatePush(
            deps.db,
            local.id,
            sentLocalGen,
            latest.row.generationCounter ?? nextGen
          );
          return { pushed: 0, pulled: 0 };
        }
        await recordConflict(deps.conflictStore, userId, local, latest.row);
        await applyRemoteTemplate(deps.db, latest.row);
        return { pushed: 0, pulled: 1 };
      }

      if (!local.deletedAt) {
        await recordConflict(deps.conflictStore, userId, local, null);
        await deps.db.getTable<WorkoutTemplate>('workoutTemplates').put({
          ...local,
          deletedAt: getNowIso(),
          isDirty: false,
          lastAckedGeneration: nextGen,
        });
        return { pushed: 0, pulled: 1 };
      }
      await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, nextGen);
      return { pushed: 0, pulled: 0 };
    }

    // Fallback for test mocks without `.update()`: upsert and verify returned row if present.
    const up = await executeUpsert(deps.supabase, payload);
    if (up.error) {
      if (isMissingRelationError(up.error)) {
        markRemoteTableMissing(REMOTE_TABLE, logger);
        return { pushed: 0, pulled: 0, missingTable: true };
      }
      throw up.error;
    }
    const upRow = up.rows?.[0];
    if (upRow) {
      const mapped = mapWorkoutTemplateToLocal(upRow);
      if (mapped.generationCounter !== nextGen || !areTemplatesContentEqual(local, mapped)) {
        await recordConflict(deps.conflictStore, userId, local, mapped);
        await applyRemoteTemplate(deps.db, mapped);
        return { pushed: 0, pulled: 1 };
      }
    }
    await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, nextGen);
    return { pushed: 1, pulled: 0 };
  }

  // No remote row exists yet.
  if (lastAcked > 0) {
    // Previously synced row was hard-deleted on server.
    if (!local.deletedAt) {
      await recordConflict(deps.conflictStore, userId, local, null);
      await deps.db.getTable<WorkoutTemplate>('workoutTemplates').put({
        ...local,
        deletedAt: getNowIso(),
        isDirty: false,
      });
      return { pushed: 0, pulled: 1 };
    }
    await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, lastAcked);
    return { pushed: 0, pulled: 0 };
  }

  const nextGen = Math.max(1, sentLocalGen);
  const payload = mapWorkoutTemplateToRemote(local, userId, nextGen);
  const up = await executeUpsert(deps.supabase, payload);
  if (up.error) {
    if (isMissingRelationError(up.error)) {
      markRemoteTableMissing(REMOTE_TABLE, logger);
      return { pushed: 0, pulled: 0, missingTable: true };
    }
    throw up.error;
  }
  const upRow = up.rows?.[0];
  if (upRow) {
    const mapped = mapWorkoutTemplateToLocal(upRow);
    if (mapped.generationCounter !== nextGen || !areTemplatesContentEqual(local, mapped)) {
      await recordConflict(deps.conflictStore, userId, local, mapped);
      await applyRemoteTemplate(deps.db, mapped);
      return { pushed: 0, pulled: 1 };
    }
  }
  await acknowledgeTemplatePush(deps.db, local.id, sentLocalGen, nextGen);
  return { pushed: 1, pulled: 0 };
}

export async function syncWorkoutTemplatesTable(
  deps: WorkoutTemplateSyncDeps,
  userId: string
): Promise<{ pushed: number; pulled: number }> {
  const logger = deps.logger ?? noopSyncLogger;
  if (isRemoteTableMissing(REMOTE_TABLE)) return { pushed: 0, pulled: 0 };

  const { data, error } = await (deps.supabase.from(REMOTE_TABLE) as any)
    .select('*')
    .eq('user_id', userId);
  if (error) {
    if (isMissingRelationError(error)) {
      markRemoteTableMissing(REMOTE_TABLE, logger);
      return { pushed: 0, pulled: 0 };
    }
    throw error;
  }

  const remoteRawRows: any[] = Array.isArray(data) ? data : [];
  const remoteById = new Map<string, { raw: any; mapped: WorkoutTemplate }>();
  for (const r of remoteRawRows) {
    remoteById.set(r.id, { raw: r, mapped: mapWorkoutTemplateToLocal(r) });
  }

  const table = deps.db.getTable<WorkoutTemplate>('workoutTemplates');
  const localRows = await table.whereEquals('userId', userId);
  const handledIds = new Set<string>();

  let pushed = 0;
  let pulled = 0;

  for (const local of localRows) {
    if (!local.isDirty) continue;
    handledIds.add(local.id);
    const remoteEntry = remoteById.get(local.id);
    const outcome = await handleDirtyTemplate({
      deps,
      userId,
      local,
      remote: remoteEntry?.mapped,
      logger,
    });
    pushed += outcome.pushed;
    pulled += outcome.pulled;
    if (outcome.missingTable) return { pushed, pulled };
  }

  for (const [id, { raw, mapped }] of remoteById.entries()) {
    if (handledIds.has(id)) continue;
    const current = await table.get(id);
    if (current?.isDirty) continue;
    if (!current || shouldApplyRemoteRecord(current as unknown as StorageRecord, raw)) {
      await applyRemoteTemplate(deps.db, mapped);
      pulled++;
    }
  }

  return { pushed, pulled };
}
