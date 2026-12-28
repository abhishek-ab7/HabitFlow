import {
  buildDraftDurationMinutes,
  buildDraftRpe,
  cloneWorkoutDraft,
  evaluateDraftForFinish,
  generateUuid,
  getNowIso,
  getWorkoutDraftKvKey,
  normalizeTemplateExercises,
  parseWorkoutDraft,
  readTemplateConflictsFromKv,
  removeTemplateConflictFromKv,
  serializeWorkoutDraft,
  type WorkoutDraft,
  type WorkoutSession,
  type WorkoutTemplate,
  type WorkoutTemplateConflictRecord,
  type WorkoutTemplateFormData,
} from '@habitflow/core';
import { getControllersRuntime, resolveRuntimeUserId } from '../runtime';
import type { FinishWorkoutDraftResult, FitnessStoreState } from './fitness-store-types';

type SetState = (
  partial:
    | Partial<FitnessStoreState>
    | ((state: FitnessStoreState) => Partial<FitnessStoreState>)
) => void;
type GetState = () => FitnessStoreState;

class MobileDraftWriteQueue {
  private epoch = 0;
  private pending: { epoch: number; draft: WorkoutDraft } | null = null;
  private inFlight: Promise<boolean> | null = null;

  public invalidate(): number {
    this.epoch++;
    this.pending = null;
    return this.epoch;
  }

  public currentEpoch(): number {
    return this.epoch;
  }

  public enqueue(draft: WorkoutDraft, set: SetState): Promise<boolean> {
    const capturedEpoch = this.epoch;
    this.pending = { epoch: capturedEpoch, draft: cloneWorkoutDraft(draft) };
    set({
      activeWorkoutDraft: cloneWorkoutDraft(draft),
      draftOwnerUserId: draft.userId,
      draftHydrated: true,
      draftSaveStatus: 'saving',
      draftSaveError: null,
    });
    if (!this.inFlight) {
      this.inFlight = this.drain(set).finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  public async flush(): Promise<void> {
    if (this.inFlight) {
      await this.inFlight.catch(() => undefined);
    }
  }

  private async drain(set: SetState): Promise<boolean> {
    let lastOk = true;
    while (this.pending) {
      const next = this.pending;
      this.pending = null;
      if (next.epoch !== this.epoch) {
        continue;
      }
      try {
        const { kv } = getControllersRuntime();
        await kv.setItem(getWorkoutDraftKvKey(next.draft.userId), serializeWorkoutDraft(next.draft));
        if (next.epoch === this.epoch) {
          set({ draftSaveStatus: 'saved', draftSaveError: null });
        }
        lastOk = true;
      } catch (err) {
        lastOk = false;
        if (next.epoch === this.epoch) {
          set({
            draftSaveStatus: 'error',
            draftSaveError: err instanceof Error ? err.message : 'Failed to save workout draft',
          });
        }
      }
    }
    return lastOk;
  }
}

export const mobileDraftQueue = new MobileDraftWriteQueue();

function makeCopyName(name: string): string {
  const trimmed = name.trim() || 'Workout Template';
  return /\(copy\)$/i.test(trimmed) ? trimmed : `${trimmed} (Copy)`;
}

export function createMobileWorkoutExtensions(set: SetState, get: GetState) {
  return {
    loadWorkoutDraft: async (userIdOverride?: string): Promise<WorkoutDraft | null> => {
      const uid = userIdOverride || resolveRuntimeUserId();
      const startEpoch = mobileDraftQueue.currentEpoch();
      const { kv, db } = getControllersRuntime();
      const raw = await kv.getItem(getWorkoutDraftKvKey(uid));
      if (mobileDraftQueue.currentEpoch() !== startEpoch) {
        return get().activeWorkoutDraft;
      }
      const parsed = parseWorkoutDraft(raw, uid);

      if (!parsed) {
        if (uid === resolveRuntimeUserId() || userIdOverride) {
          set({
            activeWorkoutDraft: null,
            draftOwnerUserId: uid,
            draftHydrated: true,
            draftSaveStatus: 'idle',
            draftSaveError: null,
            draftRecoveryPromptVisible: false,
          });
        }
        return null;
      }

      // Crash precedence: if the session with this workoutId was already saved, discard the leftover draft.
      const existingSession = await db.getTable<WorkoutSession>('workoutSessions').get(parsed.workoutId);
      if (mobileDraftQueue.currentEpoch() !== startEpoch) {
        return get().activeWorkoutDraft;
      }
      if (existingSession && existingSession.userId === uid) {
        await kv.removeItem(getWorkoutDraftKvKey(uid));
        set({
          activeWorkoutDraft: null,
          draftOwnerUserId: uid,
          draftHydrated: true,
          draftSaveStatus: 'idle',
          draftSaveError: null,
          draftRecoveryPromptVisible: false,
        });
        return null;
      }

      set({
        activeWorkoutDraft: parsed,
        draftOwnerUserId: uid,
        draftHydrated: true,
        draftSaveStatus: 'saved',
        draftSaveError: null,
        draftRecoveryPromptVisible: true,
      });
      return parsed;
    },

    saveWorkoutDraft: async (draft: WorkoutDraft): Promise<boolean> => {
      const now = getNowIso();
      const current = get().activeWorkoutDraft;
      const nextRev =
        current && current.workoutId === draft.workoutId
          ? Math.max(current.revision, draft.revision) + 1
          : Math.max(1, draft.revision);
      const next: WorkoutDraft = {
        ...cloneWorkoutDraft(draft),
        revision: nextRev,
        updatedAt: now,
      };
      return mobileDraftQueue.enqueue(next, set);
    },

    replaceWorkoutDraft: async (nextDraft: WorkoutDraft): Promise<boolean> => {
      const previous = get().activeWorkoutDraft;
      const previousOwner = get().draftOwnerUserId;
      mobileDraftQueue.invalidate();
      await mobileDraftQueue.flush();
      const prepared: WorkoutDraft = {
        ...cloneWorkoutDraft(nextDraft),
        revision: 1,
        updatedAt: getNowIso(),
      };
      set({
        activeWorkoutDraft: prepared,
        draftOwnerUserId: prepared.userId,
        draftHydrated: true,
        draftSaveStatus: 'saving',
        draftSaveError: null,
        draftRecoveryPromptVisible: false,
      });
      try {
        const { kv } = getControllersRuntime();
        await kv.setItem(getWorkoutDraftKvKey(prepared.userId), serializeWorkoutDraft(prepared));
        set({ draftSaveStatus: 'saved', draftSaveError: null });
        return true;
      } catch (err) {
        set({
          activeWorkoutDraft: previous,
          draftOwnerUserId: previousOwner,
          draftSaveStatus: 'error',
          draftSaveError: err instanceof Error ? err.message : 'Failed to replace workout draft',
        });
        return false;
      }
    },

    flushWorkoutDraft: async (): Promise<void> => {
      await mobileDraftQueue.flush();
    },

    retrySaveWorkoutDraft: async (): Promise<boolean> => {
      const current = get().activeWorkoutDraft;
      if (!current) return true;
      return mobileDraftQueue.enqueue(current, set);
    },

    dismissDraftRecoveryPrompt: () => {
      set({ draftRecoveryPromptVisible: false });
    },

    discardWorkoutDraft: async (): Promise<void> => {
      const uid = get().draftOwnerUserId || resolveRuntimeUserId();
      mobileDraftQueue.invalidate();
      await mobileDraftQueue.flush();
      const { kv } = getControllersRuntime();
      await kv.removeItem(getWorkoutDraftKvKey(uid));
      set({
        activeWorkoutDraft: null,
        draftSaveStatus: 'idle',
        draftSaveError: null,
        draftRecoveryPromptVisible: false,
      });
    },

    finishWorkoutDraft: async (draftOverride?: WorkoutDraft): Promise<FinishWorkoutDraftResult> => {
      const draft = draftOverride ?? get().activeWorkoutDraft;
      if (!draft) {
        throw new Error('No active workout draft to finish');
      }
      if (get().isFinishingDraft) {
        throw new Error('Finish already in progress');
      }

      const evaluation = evaluateDraftForFinish(draft);
      if (evaluation.status === 'invalid_checked_sets') {
        throw new Error(evaluation.invalidCheckedSets[0]?.error || 'Invalid checked set');
      }
      if (evaluation.status === 'no_checked_sets') {
        throw new Error('Check off at least one completed set before finishing');
      }

      set({ isFinishingDraft: true });
      mobileDraftQueue.invalidate();
      await mobileDraftQueue.flush();

      try {
        const { db, kv } = getControllersRuntime();
        const now = getNowIso();
        const durationMinutes = buildDraftDurationMinutes(draft.durationInput, 45);
        const rpe = buildDraftRpe(draft.rpeInput);
        const candidate: WorkoutSession = {
          id: draft.workoutId,
          userId: draft.userId,
          date: draft.date.slice(0, 10),
          title: draft.title.trim() || 'Workout',
          workoutType: draft.workoutType || 'strength',
          durationMinutes,
          estimatedCaloriesBurned: Math.round(durationMinutes * 6),
          exercises: evaluation.completedExercises,
          rpe,
          notes: draft.notes.trim() || null,
          source: 'manual',
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };

        const committed = await db.transaction(['workoutSessions'], async (tx) => {
          const table = tx.getTable<WorkoutSession>('workoutSessions');
          const existing = await table.get(draft.workoutId);
          if (existing) {
            return { session: existing, alreadyCommitted: true };
          }
          await table.add(candidate);
          return { session: candidate, alreadyCommitted: false };
        });

        // Clear draft only after local session commit succeeded.
        await kv.removeItem(getWorkoutDraftKvKey(draft.userId));

        set((state) => {
          const existsInState = state.workoutSessions.some((w) => w.id === committed.session.id);
          const nextSessions = existsInState
            ? state.workoutSessions
            : [committed.session, ...state.workoutSessions].sort(
                (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
              );
          return {
            workoutSessions: nextSessions,
            activeWorkoutDraft: null,
            draftSaveStatus: 'idle',
            draftSaveError: null,
            draftRecoveryPromptVisible: false,
            isFinishingDraft: false,
          };
        });

        return committed;
      } catch (err) {
        set({
          isFinishingDraft: false,
          draftSaveStatus: 'error',
          draftSaveError: err instanceof Error ? err.message : 'Failed to save workout',
        });
        throw err;
      }
    },

    createWorkoutTemplate: async (
      data: WorkoutTemplateFormData,
      options?: { id?: string }
    ): Promise<WorkoutTemplate> => {
      const { db } = getControllersRuntime();
      const uid = resolveRuntimeUserId();
      const now = getNowIso();
      const id = options?.id || generateUuid();
      const table = db.getTable<WorkoutTemplate>('workoutTemplates');
      const existing = options?.id ? await table.get(id) : undefined;
      if (existing && !existing.deletedAt) {
        set((s) => ({
          workoutTemplates: s.workoutTemplates.some((t) => t.id === existing.id)
            ? s.workoutTemplates
            : [existing, ...s.workoutTemplates],
        }));
        return existing;
      }

      const template: WorkoutTemplate = {
        id,
        userId: uid,
        name: data.name.trim() || 'Untitled Routine',
        workoutType: data.workoutType || 'strength',
        notes: data.notes?.trim() ? data.notes.trim() : null,
        exercises: normalizeTemplateExercises(data.exercises || []),
        deletedAt: null,
        lastAckedGeneration: 0,
        createdAt: now,
        updatedAt: now,
      };
      await table.put(template);
      set((s) => ({
        workoutTemplates: [template, ...s.workoutTemplates.filter((t) => t.id !== template.id)].sort(
          (a, b) => b.updatedAt.localeCompare(a.updatedAt)
        ),
      }));
      return template;
    },

    updateWorkoutTemplate: async (
      id: string,
      patch: Partial<WorkoutTemplateFormData>
    ): Promise<WorkoutTemplate | undefined> => {
      const existing = get().workoutTemplates.find((t) => t.id === id);
      if (!existing) return undefined;
      const now = getNowIso();
      const changes: Partial<WorkoutTemplate> = {
        ...(patch.name !== undefined ? { name: patch.name.trim() || 'Untitled Routine' } : {}),
        ...(patch.workoutType !== undefined ? { workoutType: patch.workoutType } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() ? patch.notes.trim() : null } : {}),
        ...(patch.exercises !== undefined ? { exercises: normalizeTemplateExercises(patch.exercises) } : {}),
        updatedAt: now,
      };
      await getControllersRuntime().db.getTable<WorkoutTemplate>('workoutTemplates').update(id, changes);
      const updated: WorkoutTemplate = { ...existing, ...changes };
      set((s) => ({
        workoutTemplates: s.workoutTemplates
          .map((t) => (t.id === id ? updated : t))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      }));
      return updated;
    },

    deleteWorkoutTemplate: async (id: string): Promise<void> => {
      const now = getNowIso();
      await getControllersRuntime()
        .db.getTable<WorkoutTemplate>('workoutTemplates')
        .update(id, { deletedAt: now, updatedAt: now });
      set((s) => ({
        workoutTemplates: s.workoutTemplates.filter((t) => t.id !== id),
      }));
    },

    loadWorkoutTemplateConflicts: async (
      userIdOverride?: string
    ): Promise<WorkoutTemplateConflictRecord[]> => {
      const uid = userIdOverride || resolveRuntimeUserId();
      const conflicts = await readTemplateConflictsFromKv(getControllersRuntime().kv, uid);
      set({ workoutTemplateConflicts: conflicts });
      return conflicts;
    },

    resolveTemplateConflictSaveAsCopy: async (templateId: string): Promise<WorkoutTemplate | null> => {
      const uid = resolveRuntimeUserId();
      const conflict = get().workoutTemplateConflicts.find(
        (c) => c.templateId === templateId && c.userId === uid
      );
      if (!conflict) return null;

      const copy = await get().createWorkoutTemplate(
        {
          name: makeCopyName(conflict.localSnapshot.name),
          workoutType: conflict.localSnapshot.workoutType,
          notes: conflict.localSnapshot.notes ?? null,
          exercises: conflict.localSnapshot.exercises,
        },
        { id: conflict.copyId }
      );

      const remaining = await removeTemplateConflictFromKv(
        getControllersRuntime().kv,
        uid,
        templateId
      );
      set({ workoutTemplateConflicts: remaining });
      return copy;
    },

    resolveTemplateConflictDiscard: async (templateId: string): Promise<void> => {
      const uid = resolveRuntimeUserId();
      const remaining = await removeTemplateConflictFromKv(
        getControllersRuntime().kv,
        uid,
        templateId
      );
      set({ workoutTemplateConflicts: remaining });
    },

    resolveTemplateConflictDeleteUpdated: async (templateId: string): Promise<void> => {
      const uid = resolveRuntimeUserId();
      await get().deleteWorkoutTemplate(templateId);
      const remaining = await removeTemplateConflictFromKv(
        getControllersRuntime().kv,
        uid,
        templateId
      );
      set({ workoutTemplateConflicts: remaining });
    },
  };
}
