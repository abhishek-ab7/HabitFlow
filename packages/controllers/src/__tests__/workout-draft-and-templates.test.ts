import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createDraftExercise,
  createDraftSet,
  createWorkoutDraft,
  getWorkoutDraftKvKey,
  serializeWorkoutDraft,
  upsertTemplateConflictInKv,
  type KeyValueStorageAdapter,
  type WorkoutTemplate,
} from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  configureControllersRuntime,
  resetControllersRuntime,
  useFitnessStore,
} from '../index';

function createMemoryKv(): KeyValueStorageAdapter & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: async (key, value) => {
      store.set(key, value);
    },
    removeItem: async (key) => {
      store.delete(key);
    },
  };
}

describe('Shared FitnessStore workout drafts, exactly-once finish, and templates', () => {
  let db: ReturnType<typeof createMemoryDatabaseAdapter>;
  let kv: ReturnType<typeof createMemoryKv>;
  let currentUserId = 'user-1';

  beforeEach(() => {
    db = createMemoryDatabaseAdapter();
    kv = createMemoryKv();
    currentUserId = 'user-1';
    configureControllersRuntime({
      db,
      kv,
      getUserId: () => currentUserId,
    });
    useFitnessStore.getState().resetStore();
  });

  afterEach(() => {
    useFitnessStore.getState().resetStore();
    resetControllersRuntime();
  });

  it('saves, restores, and isolates drafts per account while keeping original date', async () => {
    const draft = createWorkoutDraft({
      userId: 'user-1',
      date: '2026-12-27',
      title: 'Late Night Push',
      workoutType: 'push',
      exercises: [
        createDraftExercise('Bench Press', [
          createDraftSet({ weightInput: '62.', repsInput: '10', completed: false }),
          createDraftSet({ weightInput: '60', repsInput: '10', completed: true }),
        ]),
      ],
    });

    const ok = await useFitnessStore.getState().saveWorkoutDraft(draft);
    expect(ok).toBe(true);
    expect(useFitnessStore.getState().draftSaveStatus).toBe('saved');

    // Simulate restart
    useFitnessStore.getState().resetStore();
    const restored = await useFitnessStore.getState().loadWorkoutDraft('user-1');
    expect(restored?.workoutId).toBe(draft.workoutId);
    expect(restored?.date).toBe('2026-12-27');
    expect(restored?.exercises[0].sets[0].weightInput).toBe('62.');
    expect(restored?.exercises[0].sets[1].completed).toBe(true);
    expect(useFitnessStore.getState().draftRecoveryPromptVisible).toBe(true);

    // Account isolation: user-2 sees no draft
    currentUserId = 'user-2';
    const otherUserDraft = await useFitnessStore.getState().loadWorkoutDraft('user-2');
    expect(otherUserDraft).toBeNull();
  });

  it('prevents delayed writes from reviving a discarded draft and keeps draft on failed write for retry', async () => {
    let releaseFirstWrite!: () => void;
    const firstWriteStarted = new Promise<void>((resolve) => {
      vi.spyOn(kv, 'setItem').mockImplementationOnce(async (key, value) => {
        resolve();
        await new Promise<void>((r) => {
          releaseFirstWrite = r;
        });
        kv.store.set(key, value);
      });
    });

    const draft = createWorkoutDraft({
      userId: 'user-1',
      date: '2026-12-28',
      title: 'Push',
      exercises: [
        createDraftExercise('Bench Press', [createDraftSet({ weightInput: '60', repsInput: '10' })]),
      ],
    });

    const pendingSave = useFitnessStore.getState().saveWorkoutDraft(draft);
    await firstWriteStarted;

    // Discard while the write is still in-flight
    const discardPromise = useFitnessStore.getState().discardWorkoutDraft();
    releaseFirstWrite();
    await Promise.all([pendingSave, discardPromise]);

    expect(useFitnessStore.getState().activeWorkoutDraft).toBeNull();
    expect(kv.getItem(getWorkoutDraftKvKey('user-1'))).toBeNull();

    // Failed write keeps live draft visible and allows retry
    vi.spyOn(kv, 'setItem').mockRejectedValueOnce(new Error('SQLite busy'));
    const failedOk = await useFitnessStore.getState().saveWorkoutDraft(draft);
    expect(failedOk).toBe(false);
    expect(useFitnessStore.getState().draftSaveStatus).toBe('error');
    expect(useFitnessStore.getState().activeWorkoutDraft?.workoutId).toBe(draft.workoutId);

    const retryOk = await useFitnessStore.getState().retrySaveWorkoutDraft();
    expect(retryOk).toBe(true);
    expect(useFitnessStore.getState().draftSaveStatus).toBe('saved');
  });

  it('commits finish exactly once on retry after interrupted draft cleanup and prefers stored session after crash', async () => {
    const draft = createWorkoutDraft({
      userId: 'user-1',
      date: '2026-12-28',
      title: 'Push Day',
      exercises: [
        createDraftExercise('Bench Press', [
          createDraftSet({ weightInput: '62.5', repsInput: '10', completed: true }),
          createDraftSet({ weightInput: '62.5', repsInput: '8', completed: false }),
        ]),
      ],
    });

    await useFitnessStore.getState().saveWorkoutDraft(draft);

    // Simulate interruption right between writing workoutSessions and clearing KV draft
    vi.spyOn(kv, 'removeItem').mockRejectedValueOnce(new Error('Process killed before draft delete'));
    await expect(useFitnessStore.getState().finishWorkoutDraft()).rejects.toThrow('Process killed');

    // Session was committed locally, leftover draft still exists
    expect(await db.workoutSessions.count()).toBe(1);
    expect(kv.getItem(getWorkoutDraftKvKey('user-1'))).not.toBeNull();

    // Retrying finish recognizes the already committed session by workoutId, avoids duplicate, clears draft
    const retry = await useFitnessStore.getState().finishWorkoutDraft();
    expect(retry.alreadyCommitted).toBe(true);
    expect(retry.session.id).toBe(draft.workoutId);
    expect(retry.session.exercises[0].sets).toHaveLength(1);
    expect(await db.workoutSessions.count()).toBe(1);
    expect(kv.getItem(getWorkoutDraftKvKey('user-1'))).toBeNull();
    expect(useFitnessStore.getState().workoutSessions).toHaveLength(1);

    // Crash precedence: if a leftover draft points to an already-saved session ID, loadWorkoutDraft clears it
    await kv.setItem(getWorkoutDraftKvKey('user-1'), serializeWorkoutDraft(draft));
    const afterCrash = await useFitnessStore.getState().loadWorkoutDraft('user-1');
    expect(afterCrash).toBeNull();
    expect(kv.getItem(getWorkoutDraftKvKey('user-1'))).toBeNull();
  });

  it('supports template CRUD and idempotent conflict recovery via Save as copy', async () => {
    const created = await useFitnessStore.getState().createWorkoutTemplate({
      name: 'Push Day',
      workoutType: 'push',
      notes: 'Heavy bench',
      exercises: [
        { name: 'Bench Press', sets: [{ reps: 8, weightKg: 60, isWarmup: false }] },
      ],
    });
    expect(created.name).toBe('Push Day');
    expect(useFitnessStore.getState().workoutTemplates).toHaveLength(1);

    const updated = await useFitnessStore.getState().updateWorkoutTemplate(created.id, {
      name: 'Push Day A',
    });
    expect(updated?.name).toBe('Push Day A');

    // Seed a persisted conflict record (simulating offline competing edit)
    const localSnap: WorkoutTemplate = {
      ...created,
      name: 'Push Day Local',
    };
    await upsertTemplateConflictInKv(kv, {
      id: `user-1:${created.id}`,
      userId: 'user-1',
      templateId: created.id,
      copyId: 'stable-copy-uuid-1',
      kind: 'edit_conflict',
      localSnapshot: localSnap,
      serverSnapshot: updated ?? created,
      detectedAt: '2026-12-28T10:00:00.000Z',
    });

    const conflicts = await useFitnessStore.getState().loadWorkoutTemplateConflicts('user-1');
    expect(conflicts).toHaveLength(1);

    // Save as copy creates exactly one copy using stable copyId and clears conflict
    const copy = await useFitnessStore.getState().resolveTemplateConflictSaveAsCopy(created.id);
    expect(copy?.id).toBe('stable-copy-uuid-1');
    expect(copy?.name).toBe('Push Day Local (Copy)');
    expect(useFitnessStore.getState().workoutTemplates).toHaveLength(2);
    expect(useFitnessStore.getState().workoutTemplateConflicts).toHaveLength(0);

    // Deleting original leaves copy intact
    await useFitnessStore.getState().deleteWorkoutTemplate(created.id);
    expect(useFitnessStore.getState().workoutTemplates).toHaveLength(1);
    expect(useFitnessStore.getState().workoutTemplates[0].id).toBe('stable-copy-uuid-1');
  });
});
