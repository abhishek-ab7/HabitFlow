import {
  buildDraftDurationMinutes,
  buildDraftRpe,
  cloneWorkoutDraft,
  evaluateDraftForFinish,
  normalizeTemplateExercises,
  parseWorkoutDraft,
  type WorkoutDraft,
  type WorkoutSession,
  type WorkoutTemplate,
  type WorkoutTemplateConflictRecord,
} from '@habitflow/core';
import { db } from '@/lib/db';
import { getLocalIsoDate } from '@/lib/finance/credit-card-cycles';
import { logger } from '@/lib/logger';
import type { FitnessSliceCreator, FitnessStoreActions, FitnessStoreState } from './types';

class StaleWorkoutDraftError extends Error {
  constructor() {
    super('A newer workout draft was saved in another tab. Reload to continue editing.');
    this.name = 'StaleWorkoutDraftError';
  }
}

function notifyFitnessSync() {
  if (typeof window === 'undefined') return;
  import('@/lib/sync/sync-engine')
    .then(({ getSyncEngine }) => {
      getSyncEngine().triggerFitnessSync();
    })
    .catch((err) => {
      logger.warn('[FitnessStore] Sync trigger deferred:', err);
    });
}

function resolveUserId(override?: string, current?: string | null): string {
  return override || current || 'local-demo-user';
}

function makeCopyName(name: string): string {
  const trimmed = name.trim() || 'Workout Template';
  return /\(copy\)$/i.test(trimmed) ? trimmed : `${trimmed} (Copy)`;
}

function buildNewWorkoutSession(
  data: Parameters<FitnessStoreActions['addWorkoutSession']>[0],
  userId: string
): WorkoutSession {
  const now = new Date().toISOString();
  const durationMinutes = Math.max(1, Math.round(Number(data.durationMinutes) || 30));
  return {
    id: data.id || crypto.randomUUID(),
    userId,
    date: data.date || getLocalIsoDate(),
    title: data.title.trim() || 'Workout',
    workoutType: data.workoutType || 'strength',
    durationMinutes,
    estimatedCaloriesBurned: data.estimatedCaloriesBurned ?? Math.round(durationMinutes * 6),
    exercises: Array.isArray(data.exercises) ? data.exercises : [],
    rpe: data.rpe ?? null,
    notes: data.notes ?? null,
    source: data.source || 'manual',
    deletedAt: null,
    generationCounter: 1,
    isDirty: true,
    createdAt: now,
    updatedAt: now,
  };
}

async function emitWorkoutLoggedEvent(session: WorkoutSession) {
  try {
    const { CrossDomainActionMediator } = await import('../mediator');
    await CrossDomainActionMediator.onFitnessEvent({
      type: 'WORKOUT_LOGGED',
      date: session.date,
      workoutType: session.workoutType,
      durationMinutes: session.durationMinutes,
    });
  } catch (err) {
    logger.warn('[FitnessStore] Mediator workout auto-complete skipped:', err);
  }
}

type SetState = (
  partial:
    | Partial<FitnessStoreState>
    | ((state: FitnessStoreState) => Partial<FitnessStoreState>)
) => void;

class WebDraftWriteQueue {
  private epoch = 0;
  private pending: { epoch: number; expectedPrevRevision: number; draft: WorkoutDraft } | null = null;
  private inFlight: Promise<boolean> | null = null;

  public invalidate(): number {
    this.epoch++;
    this.pending = null;
    return this.epoch;
  }

  public currentEpoch(): number {
    return this.epoch;
  }

  public enqueue(draft: WorkoutDraft, expectedPrevRevision: number, set: SetState): Promise<boolean> {
    const capturedEpoch = this.epoch;
    const prevPending = this.pending;
    const baseExpectedRev =
      prevPending && prevPending.epoch === capturedEpoch && prevPending.draft.workoutId === draft.workoutId
        ? prevPending.expectedPrevRevision
        : expectedPrevRevision;

    this.pending = {
      epoch: capturedEpoch,
      expectedPrevRevision: baseExpectedRev,
      draft: cloneWorkoutDraft(draft),
    };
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
      if (next.epoch !== this.epoch) continue;

      try {
        await db.transaction('rw', db.workoutDrafts, async () => {
          const stored = await db.workoutDrafts.get(next.draft.userId);
          if (stored) {
            const differentWorkout = stored.workoutId !== next.draft.workoutId;
            const newerRevision = stored.revision > next.expectedPrevRevision;
            if (differentWorkout || newerRevision) {
              throw new StaleWorkoutDraftError();
            }
          }
          await db.workoutDrafts.put(next.draft);
        });
        if (next.epoch === this.epoch) {
          set({ draftSaveStatus: 'saved', draftSaveError: null });
        }
        lastOk = true;
      } catch (err) {
        lastOk = false;
        if (next.epoch === this.epoch) {
          const isStale = err instanceof StaleWorkoutDraftError;
          set({
            draftSaveStatus: isStale ? 'stale' : 'error',
            draftSaveError: err instanceof Error ? err.message : 'Failed to save workout draft',
          });
        }
      }
    }
    return lastOk;
  }
}

export const webDraftWriteQueue = new WebDraftWriteQueue();

type WorkoutSliceActions = Pick<
  FitnessStoreActions,
  | 'addWorkoutSession'
  | 'updateWorkoutSession'
  | 'deleteWorkoutSession'
  | 'loadWorkoutDraft'
  | 'reloadWorkoutDraft'
  | 'saveWorkoutDraft'
  | 'replaceWorkoutDraft'
  | 'flushWorkoutDraft'
  | 'retrySaveWorkoutDraft'
  | 'dismissDraftRecoveryPrompt'
  | 'discardWorkoutDraft'
  | 'finishWorkoutDraft'
  | 'addWorkoutTemplate'
  | 'updateWorkoutTemplate'
  | 'deleteWorkoutTemplate'
  | 'loadWorkoutTemplateConflicts'
  | 'resolveTemplateConflictSaveAsCopy'
  | 'resolveTemplateConflictDiscard'
  | 'resolveTemplateConflictDeleteUpdated'
>;

export const createWorkoutSlice: FitnessSliceCreator<WorkoutSliceActions> = (set, get) => {
  const hydrateDraftForUser = async (
    userIdOverride: string | undefined,
    showRecoveryPrompt: boolean
  ): Promise<WorkoutDraft | null> => {
    const userId = resolveUserId(userIdOverride, get().currentUserId);
    const startEpoch = webDraftWriteQueue.currentEpoch();
    const stored = await db.workoutDrafts.get(userId);
    if (webDraftWriteQueue.currentEpoch() !== startEpoch) {
      return get().activeWorkoutDraft;
    }
    const parsed = stored ? parseWorkoutDraft(JSON.stringify(stored), userId) : null;

    if (!parsed) {
      set({
        activeWorkoutDraft: null,
        draftOwnerUserId: userId,
        draftHydrated: true,
        draftSaveStatus: 'idle',
        draftSaveError: null,
        draftRecoveryPromptVisible: false,
      });
      return null;
    }

    // Crash precedence: matching stored session supersedes leftover draft.
    const existingSession = await db.workoutSessions.get(parsed.workoutId);
    if (webDraftWriteQueue.currentEpoch() !== startEpoch) {
      return get().activeWorkoutDraft;
    }
    if (existingSession && existingSession.userId === userId) {
      await db.workoutDrafts.delete(userId);
      set({
        activeWorkoutDraft: null,
        draftOwnerUserId: userId,
        draftHydrated: true,
        draftSaveStatus: 'idle',
        draftSaveError: null,
        draftRecoveryPromptVisible: false,
      });
      return null;
    }

    set({
      activeWorkoutDraft: parsed,
      draftOwnerUserId: userId,
      draftHydrated: true,
      draftSaveStatus: 'saved',
      draftSaveError: null,
      draftRecoveryPromptVisible: showRecoveryPrompt,
    });
    return parsed;
  };

  return {
    addWorkoutSession: async (data, userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const session = buildNewWorkoutSession(data, userId);

      await db.workoutSessions.put(session);
      set((state) => ({
        workoutSessions: [session, ...state.workoutSessions.filter((w) => w.id !== session.id)].sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
        ),
        currentUserId: userId,
      }));
      notifyFitnessSync();
      await emitWorkoutLoggedEvent(session);
      return session;
    },

    updateWorkoutSession: async (id, patch) => {
      const existing =
        get().workoutSessions.find((w) => w.id === id) ||
        (await db.workoutSessions.get(id));
      if (!existing) return null;

      const now = new Date().toISOString();
      const updated: WorkoutSession = {
        ...existing,
        ...patch,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        generationCounter: (existing.generationCounter || 1) + 1,
        isDirty: true,
        updatedAt: now,
      };

      await db.workoutSessions.put(updated);
      set((state) => ({
        workoutSessions: state.workoutSessions
          .map((w) => (w.id === id ? updated : w))
          .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      }));
      notifyFitnessSync();
      return updated;
    },

    deleteWorkoutSession: async (id) => {
      const existing =
        get().workoutSessions.find((w) => w.id === id) ||
        (await db.workoutSessions.get(id));
      if (!existing) return;

      const now = new Date().toISOString();
      await db.workoutSessions.update(id, {
        deletedAt: now,
        updatedAt: now,
        isDirty: true,
        generationCounter: (existing.generationCounter || 1) + 1,
      });

      set((state) => ({
        workoutSessions: state.workoutSessions.filter((w) => w.id !== id),
      }));
      notifyFitnessSync();
    },

    loadWorkoutDraft: async (userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      if (get().draftHydrated && get().draftOwnerUserId === userId) {
        return get().activeWorkoutDraft;
      }
      webDraftWriteQueue.invalidate();
      return hydrateDraftForUser(userId, true);
    },

    reloadWorkoutDraft: async (userIdOverride) => {
      webDraftWriteQueue.invalidate();
      await webDraftWriteQueue.flush();
      return hydrateDraftForUser(userIdOverride, false);
    },

    saveWorkoutDraft: async (draft) => {
      const current = get().activeWorkoutDraft;
      const expectedPrevRevision =
        current && current.workoutId === draft.workoutId ? current.revision : 0;
      const next: WorkoutDraft = {
        ...cloneWorkoutDraft(draft),
        revision: expectedPrevRevision + 1,
        updatedAt: new Date().toISOString(),
      };
      return webDraftWriteQueue.enqueue(next, expectedPrevRevision, set);
    },

    replaceWorkoutDraft: async (nextDraft) => {
      const previous = get().activeWorkoutDraft;
      const previousOwner = get().draftOwnerUserId;
      webDraftWriteQueue.invalidate();
      await webDraftWriteQueue.flush();

      const prepared: WorkoutDraft = {
        ...cloneWorkoutDraft(nextDraft),
        revision: 1,
        updatedAt: new Date().toISOString(),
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
        await db.transaction('rw', db.workoutDrafts, async () => {
          await db.workoutDrafts.put(prepared);
        });
        set({ draftSaveStatus: 'saved', draftSaveError: null });
        return true;
      } catch (err) {
        set({
          activeWorkoutDraft: previous,
          draftOwnerUserId: previousOwner,
          draftSaveStatus: 'error',
          draftSaveError: err instanceof Error ? err.message : 'Failed to start new workout',
        });
        return false;
      }
    },

    flushWorkoutDraft: async () => {
      await webDraftWriteQueue.flush();
    },

    retrySaveWorkoutDraft: async () => {
      const current = get().activeWorkoutDraft;
      if (!current) return true;
      const expectedPrevRevision = Math.max(0, current.revision - 1);
      return webDraftWriteQueue.enqueue(current, expectedPrevRevision, set);
    },

    dismissDraftRecoveryPrompt: () => {
      set({ draftRecoveryPromptVisible: false });
    },

    discardWorkoutDraft: async (userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().draftOwnerUserId || get().currentUserId);
      webDraftWriteQueue.invalidate();
      await webDraftWriteQueue.flush();
      await db.workoutDrafts.delete(userId);
      set({
        activeWorkoutDraft: null,
        draftSaveStatus: 'idle',
        draftSaveError: null,
        draftRecoveryPromptVisible: false,
      });
    },

    finishWorkoutDraft: async (draftOverride) => {
      const draft = draftOverride ?? get().activeWorkoutDraft;
      if (!draft) {
        throw new Error('No active workout draft to finish');
      }
      if (get().isFinishingDraft) {
        throw new Error('Workout finish already in progress');
      }

      const evaluation = evaluateDraftForFinish(draft);
      if (evaluation.status === 'invalid_checked_sets') {
        throw new Error(evaluation.invalidCheckedSets[0]?.error || 'Fix invalid checked sets before finishing');
      }
      if (evaluation.status === 'no_checked_sets') {
        throw new Error('Check off at least one completed set before finishing');
      }

      set({ isFinishingDraft: true });
      webDraftWriteQueue.invalidate();
      await webDraftWriteQueue.flush();

      try {
        const now = new Date().toISOString();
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
          generationCounter: 1,
          isDirty: true,
          createdAt: now,
          updatedAt: now,
        };

        const committed = await db.transaction(
          'rw',
          [db.workoutSessions, db.workoutDrafts],
          async () => {
            const existing = await db.workoutSessions.get(draft.workoutId);
            if (existing) {
              const stored = await db.workoutDrafts.get(draft.userId);
              if (stored && stored.workoutId === draft.workoutId) {
                await db.workoutDrafts.delete(draft.userId);
              }
              return { session: existing, alreadyCommitted: true };
            }

            const stored = await db.workoutDrafts.get(draft.userId);
            if (stored && (stored.workoutId !== draft.workoutId || stored.revision > draft.revision)) {
              throw new StaleWorkoutDraftError();
            }

            await db.workoutSessions.add(candidate);
            await db.workoutDrafts.delete(draft.userId);
            return { session: candidate, alreadyCommitted: false };
          }
        );

        set((state) => {
          const existsInState = state.workoutSessions.some((w) => w.id === committed.session.id);
          return {
            workoutSessions: existsInState
              ? state.workoutSessions
              : [committed.session, ...state.workoutSessions].sort(
                  (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
                ),
            activeWorkoutDraft: null,
            draftSaveStatus: 'idle',
            draftSaveError: null,
            draftRecoveryPromptVisible: false,
            isFinishingDraft: false,
          };
        });

        if (!committed.alreadyCommitted) {
          notifyFitnessSync();
          await emitWorkoutLoggedEvent(committed.session);
        }

        return committed;
      } catch (err) {
        const isStale = err instanceof StaleWorkoutDraftError;
        set({
          isFinishingDraft: false,
          draftSaveStatus: isStale ? 'stale' : 'error',
          draftSaveError: err instanceof Error ? err.message : 'Failed to save workout',
        });
        throw err;
      }
    },

    addWorkoutTemplate: async (data, userIdOverride, options) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const now = new Date().toISOString();
      const id = options?.id || crypto.randomUUID();
      if (options?.id) {
        const existing = await db.workoutTemplates.get(id);
        if (existing && !existing.deletedAt) {
          set((state) => ({
            workoutTemplates: state.workoutTemplates.some((t) => t.id === existing.id)
              ? state.workoutTemplates
              : [existing, ...state.workoutTemplates],
          }));
          return existing;
        }
      }

      const template: WorkoutTemplate = {
        id,
        userId,
        name: data.name.trim() || 'Untitled Routine',
        workoutType: data.workoutType || 'strength',
        notes: data.notes?.trim() ? data.notes.trim() : null,
        exercises: normalizeTemplateExercises(data.exercises || []),
        deletedAt: null,
        generationCounter: 1,
        lastAckedGeneration: 0,
        isDirty: true,
        createdAt: now,
        updatedAt: now,
      };
      await db.workoutTemplates.put(template);
      set((state) => ({
        workoutTemplates: [template, ...state.workoutTemplates.filter((t) => t.id !== template.id)].sort(
          (a, b) => b.updatedAt.localeCompare(a.updatedAt)
        ),
        currentUserId: userId,
      }));
      notifyFitnessSync();
      return template;
    },

    updateWorkoutTemplate: async (id, patch) => {
      const existing =
        get().workoutTemplates.find((t) => t.id === id) ||
        (await db.workoutTemplates.get(id));
      if (!existing) return null;

      const now = new Date().toISOString();
      const updated: WorkoutTemplate = {
        ...existing,
        ...(patch.name !== undefined ? { name: patch.name.trim() || 'Untitled Routine' } : {}),
        ...(patch.workoutType !== undefined ? { workoutType: patch.workoutType } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() ? patch.notes.trim() : null } : {}),
        ...(patch.exercises !== undefined ? { exercises: normalizeTemplateExercises(patch.exercises) } : {}),
        generationCounter: (existing.generationCounter || 1) + 1,
        isDirty: true,
        updatedAt: now,
      };

      await db.workoutTemplates.put(updated);
      set((state) => ({
        workoutTemplates: state.workoutTemplates
          .map((t) => (t.id === id ? updated : t))
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      }));
      notifyFitnessSync();
      return updated;
    },

    deleteWorkoutTemplate: async (id) => {
      const existing =
        get().workoutTemplates.find((t) => t.id === id) ||
        (await db.workoutTemplates.get(id));
      if (!existing) return;

      const now = new Date().toISOString();
      await db.workoutTemplates.update(id, {
        deletedAt: now,
        updatedAt: now,
        isDirty: true,
        generationCounter: (existing.generationCounter || 1) + 1,
      });

      set((state) => ({
        workoutTemplates: state.workoutTemplates.filter((t) => t.id !== id),
      }));
      notifyFitnessSync();
    },

    loadWorkoutTemplateConflicts: async (userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const list = await db.workoutTemplateConflicts.where('userId').equals(userId).toArray();
      set({ workoutTemplateConflicts: list });
      return list;
    },

    resolveTemplateConflictSaveAsCopy: async (templateId, userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const conflictId = `${userId}:${templateId}`;
      const conflict: WorkoutTemplateConflictRecord | undefined =
        get().workoutTemplateConflicts.find((c) => c.id === conflictId) ||
        (await db.workoutTemplateConflicts.get(conflictId));
      if (!conflict) return null;

      const copy = await get().addWorkoutTemplate(
        {
          name: makeCopyName(conflict.localSnapshot.name),
          workoutType: conflict.localSnapshot.workoutType,
          notes: conflict.localSnapshot.notes ?? null,
          exercises: conflict.localSnapshot.exercises,
        },
        userId,
        { id: conflict.copyId }
      );

      await db.workoutTemplateConflicts.delete(conflictId);
      set((state) => ({
        workoutTemplateConflicts: state.workoutTemplateConflicts.filter((c) => c.id !== conflictId),
      }));
      return copy;
    },

    resolveTemplateConflictDiscard: async (templateId, userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const conflictId = `${userId}:${templateId}`;
      await db.workoutTemplateConflicts.delete(conflictId);
      set((state) => ({
        workoutTemplateConflicts: state.workoutTemplateConflicts.filter((c) => c.id !== conflictId),
      }));
    },

    resolveTemplateConflictDeleteUpdated: async (templateId, userIdOverride) => {
      const userId = resolveUserId(userIdOverride, get().currentUserId);
      const conflictId = `${userId}:${templateId}`;
      await get().deleteWorkoutTemplate(templateId);
      await db.workoutTemplateConflicts.delete(conflictId);
      set((state) => ({
        workoutTemplateConflicts: state.workoutTemplateConflicts.filter((c) => c.id !== conflictId),
      }));
    },
  };
};
