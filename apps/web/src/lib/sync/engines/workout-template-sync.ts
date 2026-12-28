/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  areTemplatesContentEqual,
  type WorkoutTemplate,
  type WorkoutTemplateConflictKind,
  type WorkoutTemplateConflictRecord,
} from '@habitflow/core';
import { db } from '@/lib/db';
import { isMissingRelationError, shouldApplyRemoteRecord } from './column-fallback';
import { mapWorkoutTemplateToLocal, mapWorkoutTemplateToRemote } from './fitness-mappers';
import { logFitnessSync, missingRemoteFitnessTables, pullFitnessTable } from './fitness-sync-runner';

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

async function saveConflictRecord(
  userId: string,
  local: WorkoutTemplate,
  remote: WorkoutTemplate | null
): Promise<void> {
  const id = `${userId}:${local.id}`;
  const existing = await db.workoutTemplateConflicts.get(id);
  const record: WorkoutTemplateConflictRecord = {
    id,
    userId,
    templateId: local.id,
    copyId: existing?.copyId || crypto.randomUUID(),
    kind: classifyConflict(local, remote),
    localSnapshot: cloneTemplate(local),
    serverSnapshot: remote ? cloneTemplate(remote) : null,
    detectedAt: new Date().toISOString(),
  };
  await db.workoutTemplateConflicts.put(record);
}

async function acknowledgeTemplatePush(
  localId: string,
  sentLocalGen: number,
  acceptedRemoteGen: number
): Promise<void> {
  await db.transaction('rw', db.workoutTemplates, async () => {
    const current = await db.workoutTemplates.get(localId);
    if (!current) return;
    if ((current.generationCounter ?? 1) !== sentLocalGen) {
      await db.workoutTemplates.put({
        ...current,
        lastAckedGeneration: acceptedRemoteGen,
        isDirty: true,
      });
      return;
    }
    await db.workoutTemplates.update(localId, {
      isDirty: false,
      generationCounter: acceptedRemoteGen,
      lastAckedGeneration: acceptedRemoteGen,
    });
  });
}

async function applyRemoteTemplate(remote: WorkoutTemplate): Promise<void> {
  await db.workoutTemplates.put({
    ...remote,
    isDirty: false,
    lastAckedGeneration: remote.generationCounter ?? 1,
  });
}

async function fetchRemoteTemplate(
  supabase: any,
  userId: string,
  id: string
): Promise<WorkoutTemplate | null> {
  const query = supabase
    .from(REMOTE_TABLE)
    .select('*')
    .eq('id', id)
    .eq('user_id', userId);
  const res = typeof query.maybeSingle === 'function' ? await query.maybeSingle() : await query;
  if (res?.error) throw res.error;
  const raw = Array.isArray(res?.data) ? res.data[0] ?? null : res?.data ?? null;
  return raw ? mapWorkoutTemplateToLocal(raw) : null;
}

async function executeConditionalUpdate(
  supabase: any,
  payload: Record<string, any>,
  userId: string,
  expectedRemoteGen: number
): Promise<{ supported: boolean; rows: any[] | null; error: any }> {
  const fromApi = supabase.from(REMOTE_TABLE);
  if (typeof fromApi.update !== 'function') {
    return { supported: false, rows: null, error: null };
  }
  const builder = fromApi
    .update(payload)
    .eq('id', payload.id)
    .eq('user_id', userId)
    .eq('generation_counter', expectedRemoteGen);
  const res = typeof builder.select === 'function' ? await builder.select('*') : await builder;
  return {
    supported: true,
    rows: Array.isArray(res?.data) ? res.data : res?.data ? [res.data] : [],
    error: res?.error ?? null,
  };
}

async function executeUpsert(
  supabase: any,
  payload: Record<string, any>
): Promise<{ rows: any[] | null; error: any }> {
  const fromApi = supabase.from(REMOTE_TABLE);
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

async function handleDirtyTemplate(params: {
  supabase: any;
  userId: string;
  local: WorkoutTemplate;
  remote: WorkoutTemplate | undefined;
}): Promise<{ pushed: number; pulled: number; missingTable?: boolean }> {
  const { supabase, userId, local, remote } = params;
  const sentLocalGen = local.generationCounter ?? 1;
  const lastAcked = local.lastAckedGeneration ?? 0;

  if (remote) {
    const remoteGen = remote.generationCounter ?? 1;
    if (remoteGen > lastAcked) {
      if (areTemplatesContentEqual(local, remote)) {
        await acknowledgeTemplatePush(local.id, sentLocalGen, remoteGen);
        return { pushed: 0, pulled: 0 };
      }
      await saveConflictRecord(userId, local, remote);
      await applyRemoteTemplate(remote);
      return { pushed: 0, pulled: 1 };
    }

    const nextGen = Math.max(sentLocalGen, remoteGen + 1);
    const payload = mapWorkoutTemplateToRemote(local, userId, nextGen);
    const cond = await executeConditionalUpdate(supabase, payload, userId, remoteGen);
    if (cond.error) {
      if (isMissingRelationError(cond.error)) {
        missingRemoteFitnessTables.add(REMOTE_TABLE);
        logFitnessSync('warn', `Remote table '${REMOTE_TABLE}' missing on push; skipping.`);
        return { pushed: 0, pulled: 0, missingTable: true };
      }
      throw cond.error;
    }

    if (cond.supported) {
      const returned = cond.rows?.[0];
      if (returned) {
        const mapped = mapWorkoutTemplateToLocal(returned);
        if (mapped.generationCounter === nextGen && areTemplatesContentEqual(local, mapped)) {
          await acknowledgeTemplatePush(local.id, sentLocalGen, nextGen);
          return { pushed: 1, pulled: 0 };
        }
        await saveConflictRecord(userId, local, mapped);
        await applyRemoteTemplate(mapped);
        return { pushed: 0, pulled: 1 };
      }

      const latest = await fetchRemoteTemplate(supabase, userId, local.id);
      if (latest) {
        if (areTemplatesContentEqual(local, latest)) {
          await acknowledgeTemplatePush(local.id, sentLocalGen, latest.generationCounter ?? nextGen);
          return { pushed: 0, pulled: 0 };
        }
        await saveConflictRecord(userId, local, latest);
        await applyRemoteTemplate(latest);
        return { pushed: 0, pulled: 1 };
      }

      if (!local.deletedAt) {
        await saveConflictRecord(userId, local, null);
        await db.workoutTemplates.put({
          ...local,
          deletedAt: new Date().toISOString(),
          isDirty: false,
          lastAckedGeneration: nextGen,
        });
        return { pushed: 0, pulled: 1 };
      }
      await acknowledgeTemplatePush(local.id, sentLocalGen, nextGen);
      return { pushed: 0, pulled: 0 };
    }

    const up = await executeUpsert(supabase, payload);
    if (up.error) {
      if (isMissingRelationError(up.error)) {
        missingRemoteFitnessTables.add(REMOTE_TABLE);
        return { pushed: 0, pulled: 0, missingTable: true };
      }
      throw up.error;
    }
    const upRow = up.rows?.[0];
    if (upRow) {
      const mapped = mapWorkoutTemplateToLocal(upRow);
      if (mapped.generationCounter !== nextGen || !areTemplatesContentEqual(local, mapped)) {
        await saveConflictRecord(userId, local, mapped);
        await applyRemoteTemplate(mapped);
        return { pushed: 0, pulled: 1 };
      }
    }
    await acknowledgeTemplatePush(local.id, sentLocalGen, nextGen);
    return { pushed: 1, pulled: 0 };
  }

  if (lastAcked > 0) {
    if (!local.deletedAt) {
      await saveConflictRecord(userId, local, null);
      await db.workoutTemplates.put({
        ...local,
        deletedAt: new Date().toISOString(),
        isDirty: false,
      });
      return { pushed: 0, pulled: 1 };
    }
    await acknowledgeTemplatePush(local.id, sentLocalGen, lastAcked);
    return { pushed: 0, pulled: 0 };
  }

  const nextGen = Math.max(1, sentLocalGen);
  const payload = mapWorkoutTemplateToRemote(local, userId, nextGen);
  const up = await executeUpsert(supabase, payload);
  if (up.error) {
    if (isMissingRelationError(up.error)) {
      missingRemoteFitnessTables.add(REMOTE_TABLE);
      return { pushed: 0, pulled: 0, missingTable: true };
    }
    throw up.error;
  }
  const upRow = up.rows?.[0];
  if (upRow) {
    const mapped = mapWorkoutTemplateToLocal(upRow);
    if (mapped.generationCounter !== nextGen || !areTemplatesContentEqual(local, mapped)) {
      await saveConflictRecord(userId, local, mapped);
      await applyRemoteTemplate(mapped);
      return { pushed: 0, pulled: 1 };
    }
  }
  await acknowledgeTemplatePush(local.id, sentLocalGen, nextGen);
  return { pushed: 1, pulled: 0 };
}

export async function syncWorkoutTemplatesWeb(
  supabase: any,
  userId: string
): Promise<{ pushed: number; pulled: number }> {
  const remoteRawRows = await pullFitnessTable(supabase, REMOTE_TABLE, userId);
  if (remoteRawRows === null) return { pushed: 0, pulled: 0 };

  const remoteById = new Map<string, { raw: any; mapped: WorkoutTemplate }>();
  for (const r of remoteRawRows) {
    remoteById.set(r.id, { raw: r, mapped: mapWorkoutTemplateToLocal(r) });
  }

  const localRows = await db.workoutTemplates.where('userId').equals(userId).toArray();
  const handledIds = new Set<string>();
  let pushed = 0;
  let pulled = 0;

  for (const local of localRows) {
    if (!local.isDirty) continue;
    handledIds.add(local.id);
    const outcome = await handleDirtyTemplate({
      supabase,
      userId,
      local,
      remote: remoteById.get(local.id)?.mapped,
    });
    pushed += outcome.pushed;
    pulled += outcome.pulled;
    if (outcome.missingTable) return { pushed, pulled };
  }

  for (const [id, { raw, mapped }] of remoteById.entries()) {
    if (handledIds.has(id)) continue;
    const current = await db.workoutTemplates.get(id);
    if (current?.isDirty) continue;
    if (!current || shouldApplyRemoteRecord(current, raw)) {
      await applyRemoteTemplate(mapped);
      pulled++;
    }
  }

  return { pushed, pulled };
}
