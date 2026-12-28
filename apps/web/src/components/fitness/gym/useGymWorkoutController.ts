'use client';

import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useFitnessStore } from '@/lib/stores/fitness';
import { usePomodoroStore } from '@/lib/stores/pomodoro-store';
import { useFeedback } from '@/hooks/use-feedback';
import { getProgressiveOverloadHint } from '@/lib/fitness/shared-analytics';
import {
  searchExerciseLibrary,
  type ExerciseLibraryEntry,
} from '@/lib/fitness/exercise-library';
import type {
  WorkoutDraft,
  WorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateConflictRecord,
  WorkoutTemplateFormData,
} from '@/lib/types';
import {
  buildInitialExerciseSets,
  buildPreviousPerformanceIndex,
  buildTemplateFormFromSession,
  computeDraftCompletedVolume,
  countDraftSets,
  createDraftExercise,
  createDraftSet,
  createWorkoutDraft,
  createWorkoutDraftFromSession,
  createWorkoutDraftFromTemplate,
  evaluateDraftForFinish,
  getPreviousSetForDraftPosition,
  SPLIT_PRESETS,
  validateDraftSetInput,
  type OverloadTargetArgs,
  type RemoveSetArgs,
  type SplitPreset,
  type StartRestArgs,
} from '@/lib/fitness/gym-workout-helpers';
import type { DraftSetPatch } from './WorkoutExerciseCard';
import type { GymConfirmDialogProps } from './GymConfirmDialog';

export function useGymWorkoutController({
  selectedDate,
  userId,
}: {
  selectedDate: string;
  userId: string;
}) {
  const workoutSessions = useFitnessStore((s) => s.workoutSessions);
  const workoutTemplates = useFitnessStore((s) => s.workoutTemplates);
  const workoutTemplateConflicts = useFitnessStore((s) => s.workoutTemplateConflicts);
  const activeDraft = useFitnessStore((s) => s.activeWorkoutDraft);
  const draftHydrated = useFitnessStore((s) => s.draftHydrated);
  const draftOwnerUserId = useFitnessStore((s) => s.draftOwnerUserId);
  const draftSaveStatus = useFitnessStore((s) => s.draftSaveStatus);
  const draftSaveError = useFitnessStore((s) => s.draftSaveError);
  const draftRecoveryPromptVisible = useFitnessStore((s) => s.draftRecoveryPromptVisible);
  const isFinishingDraft = useFitnessStore((s) => s.isFinishingDraft);

  const loadWorkoutDraft = useFitnessStore((s) => s.loadWorkoutDraft);
  const reloadWorkoutDraft = useFitnessStore((s) => s.reloadWorkoutDraft);
  const saveWorkoutDraft = useFitnessStore((s) => s.saveWorkoutDraft);
  const replaceWorkoutDraft = useFitnessStore((s) => s.replaceWorkoutDraft);
  const flushWorkoutDraft = useFitnessStore((s) => s.flushWorkoutDraft);
  const retrySaveWorkoutDraft = useFitnessStore((s) => s.retrySaveWorkoutDraft);
  const dismissDraftRecoveryPrompt = useFitnessStore((s) => s.dismissDraftRecoveryPrompt);
  const discardWorkoutDraft = useFitnessStore((s) => s.discardWorkoutDraft);
  const finishWorkoutDraft = useFitnessStore((s) => s.finishWorkoutDraft);
  const addWorkoutSession = useFitnessStore((s) => s.addWorkoutSession);
  const deleteWorkoutSession = useFitnessStore((s) => s.deleteWorkoutSession);

  const addWorkoutTemplate = useFitnessStore((s) => s.addWorkoutTemplate);
  const updateWorkoutTemplate = useFitnessStore((s) => s.updateWorkoutTemplate);
  const deleteWorkoutTemplate = useFitnessStore((s) => s.deleteWorkoutTemplate);
  const loadWorkoutTemplateConflicts = useFitnessStore((s) => s.loadWorkoutTemplateConflicts);
  const resolveTemplateConflictSaveAsCopy = useFitnessStore((s) => s.resolveTemplateConflictSaveAsCopy);
  const resolveTemplateConflictDiscard = useFitnessStore((s) => s.resolveTemplateConflictDiscard);
  const resolveTemplateConflictDeleteUpdated = useFitnessStore((s) => s.resolveTemplateConflictDeleteUpdated);

  const startGymRestTimer = usePomodoroStore((s) => s.startGymRestTimer);
  const feedback = useFeedback();

  // Untouched idle preset defaults (does not create a draft until first meaningful edit)
  const [idlePresetId, setIdlePresetId] = useState<string>('push');
  const [exerciseQuery, setExerciseQuery] = useState<string>('');
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [isQuickSaving, setIsQuickSaving] = useState<boolean>(false);
  const [invalidSetErrors, setInvalidSetErrors] = useState<Map<string, string>>(() => new Map());
  const [dismissedConflictIds, setDismissedConflictIds] = useState<Set<string>>(() => new Set());

  // Template editor modal state
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateEditorTitle, setTemplateEditorTitle] = useState('New Workout Template');
  const [templateInitialValue, setTemplateInitialValue] = useState<WorkoutTemplateFormData | null>(null);

  // Unified confirmation modal state
  const [confirmDialog, setConfirmDialog] = useState<Omit<GymConfirmDialogProps, 'open'> | null>(null);

  // Refs to set inputs so "Review" returns focus to the first unchecked / invalid row
  const rowControlRefs = useRef<Map<string, HTMLElement>>(new Map());
  const registerRowControlRef = useCallback((setId: string, el: HTMLElement | null) => {
    if (el) rowControlRefs.current.set(setId, el);
    else rowControlRefs.current.delete(setId);
  }, []);

  const focusSetControl = useCallback((setId: string | undefined) => {
    if (!setId) return;
    requestAnimationFrame(() => {
      const el = rowControlRefs.current.get(setId);
      el?.focus();
    });
  }, []);

  // Wait for account identity, then hydrate draft & conflicts
  useEffect(() => {
    if (!userId) return;
    if (!draftHydrated || draftOwnerUserId !== userId) {
      void loadWorkoutDraft(userId);
    }
    void loadWorkoutTemplateConflicts(userId);
  }, [userId, draftHydrated, draftOwnerUserId, loadWorkoutDraft, loadWorkoutTemplateConflicts]);

  // Flush pending draft writes on pagehide, visibilitychange, and tab unmount
  useEffect(() => {
    const handleFlush = () => {
      void flushWorkoutDraft();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') handleFlush();
    };
    window.addEventListener('pagehide', handleFlush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibility);
      void flushWorkoutDraft();
    };
  }, [flushWorkoutDraft]);

  const idlePreset = useMemo(
    () => SPLIT_PRESETS.find((p) => p.id === idlePresetId) ?? SPLIT_PRESETS[0],
    [idlePresetId]
  );

  const selectedPresetId = activeDraft?.selectedPresetId ?? idlePreset.id;
  const workoutType = activeDraft?.workoutType ?? idlePreset.workoutType;
  const title = activeDraft?.title ?? idlePreset.defaultTitle;
  const durationInput = activeDraft?.durationInput ?? String(idlePreset.defaultMins);
  const rpeInput = activeDraft?.rpeInput ?? '8';
  const notes = activeDraft?.notes ?? '';
  const exercises = useMemo(() => activeDraft?.exercises ?? [], [activeDraft?.exercises]);
  const workoutDate = activeDraft?.date ?? selectedDate;

  const suggestions = useMemo(
    () => searchExerciseLibrary(exerciseQuery, workoutType).slice(0, 8),
    [exerciseQuery, workoutType]
  );

  const activeSessions = useMemo(
    () => workoutSessions.filter((w) => !w.deletedAt),
    [workoutSessions]
  );

  const activeTemplates = useMemo(
    () => workoutTemplates.filter((t) => !t.deletedAt),
    [workoutTemplates]
  );

  const previousIndex = useMemo(
    () => buildPreviousPerformanceIndex(activeSessions, workoutDate, activeDraft?.workoutId),
    [activeSessions, workoutDate, activeDraft?.workoutId]
  );

  const previousSetsByExercise = useMemo(
    () =>
      exercises.map((ex, exIdx) =>
        ex.sets.map((_st, setIdx) =>
          getPreviousSetForDraftPosition(previousIndex, exercises, exIdx, setIdx)
        )
      ),
    [previousIndex, exercises]
  );

  const totalVolumeKg = useMemo(() => computeDraftCompletedVolume(exercises), [exercises]);
  const setCounts = useMemo(() => countDraftSets(exercises), [exercises]);

  const overloadHintsByExercise = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getProgressiveOverloadHint>>();
    for (const ex of exercises) {
      if (!map.has(ex.name)) {
        map.set(ex.name, getProgressiveOverloadHint(activeSessions, ex.name, activeDraft?.workoutId));
      }
    }
    return map;
  }, [activeSessions, exercises, activeDraft?.workoutId]);

  const mutateDraft = useCallback(
    (updater: (current: WorkoutDraft) => WorkoutDraft) => {
      if (isFinishingDraft || draftSaveStatus === 'stale') return;
      if (draftRecoveryPromptVisible) dismissDraftRecoveryPrompt();
      const base =
        activeDraft ??
        createWorkoutDraft({
          userId,
          date: selectedDate,
          title: idlePreset.defaultTitle,
          workoutType: idlePreset.workoutType,
          selectedPresetId: idlePreset.id,
          durationInput: String(idlePreset.defaultMins),
          rpeInput: '8',
          notes: '',
          exercises: [],
        });
      const next = updater(base);
      void saveWorkoutDraft(next);
    },
    [
      isFinishingDraft,
      draftSaveStatus,
      draftRecoveryPromptVisible,
      dismissDraftRecoveryPrompt,
      activeDraft,
      userId,
      selectedDate,
      idlePreset,
      saveWorkoutDraft,
    ]
  );

  const handleSelectSplit = (preset: SplitPreset) => {
    feedback.tap();
    if (!activeDraft) {
      setIdlePresetId(preset.id);
      return;
    }
    mutateDraft((d) => ({
      ...d,
      selectedPresetId: preset.id,
      workoutType: preset.workoutType,
      title: preset.defaultTitle,
      durationInput: String(preset.defaultMins),
    }));
  };

  const handleAddExercise = (entryOrName: ExerciseLibraryEntry | string) => {
    const name = typeof entryOrName === 'string' ? entryOrName.trim() : entryOrName.name;
    if (!name) return;
    const hint = getProgressiveOverloadHint(activeSessions, name, activeDraft?.workoutId);
    const baseSets = buildInitialExerciseSets(entryOrName, hint);
    const draftSets = baseSets.map((s) =>
      createDraftSet({
        weightInput: String(s.weightKg),
        repsInput: String(s.reps),
        isWarmup: Boolean(s.isWarmup),
        completed: false,
      })
    );
    mutateDraft((d) => ({
      ...d,
      exercises: [...d.exercises, createDraftExercise(name, draftSets)],
    }));
    setExerciseQuery('');
    setShowSuggestions(false);
  };

  const handleUpdateSet = ({
    exIdx,
    setIdx,
    patch,
  }: {
    exIdx: number;
    setIdx: number;
    patch: DraftSetPatch;
  }) => {
    const targetSetId = exercises[exIdx]?.sets[setIdx]?.id;
    if (targetSetId && invalidSetErrors.has(targetSetId)) {
      setInvalidSetErrors((prev) => {
        const next = new Map(prev);
        next.delete(targetSetId);
        return next;
      });
    }
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((st, j) => (j === setIdx ? { ...st, ...patch } : st)),
            }
      ),
    }));
  };

  const handleToggleCompleted = ({ exIdx, setIdx }: { exIdx: number; setIdx: number }) => {
    const st = exercises[exIdx]?.sets[setIdx];
    if (!st) return;

    if (!st.completed) {
      const check = validateDraftSetInput(st);
      if (!check.valid) {
        const msg = check.error || 'Enter weight (0 for bodyweight) and positive reps first';
        setInvalidSetErrors((prev) => new Map(prev).set(st.id, msg));
        toast.error(msg);
        focusSetControl(st.id);
        return;
      }
    }

    setInvalidSetErrors((prev) => {
      if (!prev.has(st.id)) return prev;
      const next = new Map(prev);
      next.delete(st.id);
      return next;
    });

    feedback.complete();
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, completed: !s.completed } : s)),
            }
      ),
    }));
  };

  const handleAddSet = (exIdx: number) => {
    feedback.complete();
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) => {
        if (i !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            createDraftSet({
              weightInput: last?.weightInput ?? '20',
              repsInput: last?.repsInput ?? '10',
              isWarmup: false,
              completed: false,
            }),
          ],
        };
      }),
    }));
  };

  const handleRemoveSet = ({ exIdx, setIdx }: RemoveSetArgs) => {
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i === exIdx && ex.sets.length > 1
          ? { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) }
          : ex
      ),
    }));
  };

  const handleApplyOverloadTarget = ({ exIdx, weightKg, reps }: OverloadTargetArgs) => {
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((st) =>
                st.isWarmup
                  ? st
                  : { ...st, weightInput: String(weightKg), repsInput: String(reps) }
              ),
            }
      ),
    }));
    toast.success(`Applied target ${weightKg} kg × ${reps} reps`);
  };

  const handleStartRest = ({ seconds, exerciseName }: StartRestArgs) => {
    feedback.toggle(true);
    startGymRestTimer(seconds, exerciseName);
    toast.success(`Rest timer started: ${seconds}s`);
  };

  const requestStartReplacementDraft = (nextDraft: WorkoutDraft, sourceLabel: string) => {
    if (!activeDraft) {
      void replaceWorkoutDraft(nextDraft).then((ok) => {
        if (ok) {
          setInvalidSetErrors(new Map());
          toast.success(`Started ${sourceLabel}`);
        }
      });
      return;
    }

    setConfirmDialog({
      title: 'Workout already in progress',
      description: `You have an active workout ("${activeDraft.title || 'Workout'}"). Resume it, or discard it to start "${sourceLabel}"?`,
      cancelLabel: 'Resume current',
      confirmLabel: 'Discard & start new',
      confirmVariant: 'destructive',
      onCancel: () => {
        setConfirmDialog(null);
        dismissDraftRecoveryPrompt();
      },
      onConfirm: () => {
        setConfirmDialog(null);
        void replaceWorkoutDraft(nextDraft).then((ok) => {
          if (ok) {
            setInvalidSetErrors(new Map());
            toast.success(`Started ${sourceLabel}`);
          } else {
            toast.error('Could not start new workout; kept your active draft');
          }
        });
      },
    });
  };

  const requestDiscardDraft = () => {
    if (!activeDraft) return;
    setConfirmDialog({
      title: 'Discard unfinished workout?',
      description: `Discard "${activeDraft.title || 'Workout'}" (${setCounts.completedSets}/${setCounts.totalSets} sets completed)? This cannot be undone.`,
      cancelLabel: 'Keep workout',
      confirmLabel: 'Discard workout',
      confirmVariant: 'destructive',
      onCancel: () => setConfirmDialog(null),
      onConfirm: () => {
        setConfirmDialog(null);
        void discardWorkoutDraft(userId).then(() => {
          setInvalidSetErrors(new Map());
          toast.info('Workout draft discarded');
        });
      },
    });
  };

  const commitActiveDraft = async (draftToCommit: WorkoutDraft) => {
    feedback.milestone();
    try {
      const result = await finishWorkoutDraft(draftToCommit);
      setInvalidSetErrors(new Map());
      toast.success(
        result.alreadyCommitted
          ? `${result.session.title} was already saved`
          : `Saved ${result.session.title} (${result.session.durationMinutes}m)`,
        {
          description:
            result.session.exercises.length > 0
              ? `${result.session.exercises.length} exercises · ${Math.round(totalVolumeKg).toLocaleString()} kg volume`
              : 'Matching Exercise habit auto-ticked',
        }
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save workout. Your draft is safe.');
    }
  };

  const handleSaveWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFinishingDraft || isQuickSaving) return;

    if (draftSaveStatus === 'stale') {
      toast.error('Reload the newer draft from the other tab before saving.');
      return;
    }

    // Untouched quick-log (e.g. Walk / Cardio with 0 exercises)
    if (!activeDraft) {
      setIsQuickSaving(true);
      feedback.milestone();
      try {
        const saved = await addWorkoutSession(
          {
            date: selectedDate,
            title: title.trim() || 'Workout',
            workoutType,
            durationMinutes: Math.max(5, Math.round(Number(durationInput) || 30)),
            exercises: [],
            rpe: Number(rpeInput) || 8,
            notes: notes.trim() || null,
            source: 'manual',
          },
          userId
        );
        toast.success(`Saved ${saved.title} (${saved.durationMinutes}m)`, {
          description: 'Matching Exercise habit auto-ticked',
        });
      } finally {
        setIsQuickSaving(false);
      }
      return;
    }

    const evaluation = evaluateDraftForFinish(activeDraft);

    if (evaluation.status === 'invalid_checked_sets') {
      const nextErrors = new Map<string, string>();
      for (const inv of evaluation.invalidCheckedSets) {
        nextErrors.set(inv.setId, inv.error);
      }
      setInvalidSetErrors(nextErrors);
      const first = evaluation.invalidCheckedSets[0];
      toast.error(`${first.exerciseName}: ${first.error}`);
      focusSetControl(first.setId);
      return;
    }

    if (evaluation.status === 'no_checked_sets') {
      const firstSetId = activeDraft.exercises[0]?.sets[0]?.id;
      setConfirmDialog({
        title: 'No completed sets checked',
        description:
          'Check off the sets you completed before finishing, or discard this unfinished workout.',
        cancelLabel: 'Return to workout',
        confirmLabel: 'Discard workout',
        confirmVariant: 'destructive',
        onCancel: () => {
          setConfirmDialog(null);
          focusSetControl(firstSetId);
        },
        onConfirm: () => {
          setConfirmDialog(null);
          void discardWorkoutDraft(userId).then(() => {
            setInvalidSetErrors(new Map());
            toast.info('Workout draft discarded');
          });
        },
      });
      return;
    }

    if (evaluation.status === 'confirm_unchecked') {
      const firstUncheckedId = activeDraft.exercises
        .flatMap((ex) => ex.sets)
        .find((st) => !st.completed)?.id;
      setConfirmDialog({
        title: `${evaluation.uncheckedSets} unchecked ${evaluation.uncheckedSets === 1 ? 'set' : 'sets'}`,
        description: `Only checked sets count toward volume and future comparisons. Save ${evaluation.completedSets} completed ${evaluation.completedSets === 1 ? 'set' : 'sets'}?`,
        cancelLabel: 'Review sets',
        confirmLabel: `Save ${evaluation.completedSets} completed ${evaluation.completedSets === 1 ? 'set' : 'sets'}`,
        confirmVariant: 'default',
        onCancel: () => {
          setConfirmDialog(null);
          focusSetControl(firstUncheckedId);
        },
        onConfirm: () => {
          setConfirmDialog(null);
          void commitActiveDraft(activeDraft);
        },
      });
      return;
    }

    await commitActiveDraft(activeDraft);
  };

  // Templates & history actions
  const handleStartTemplate = (template: WorkoutTemplate) => {
    const nextDraft = createWorkoutDraftFromTemplate(template, userId, selectedDate);
    requestStartReplacementDraft(nextDraft, template.name);
  };

  const handleRepeatSession = (session: WorkoutSession) => {
    const nextDraft = createWorkoutDraftFromSession(session, userId, selectedDate);
    requestStartReplacementDraft(nextDraft, session.title);
  };

  const openNewTemplateEditor = () => {
    setEditingTemplateId(null);
    setTemplateEditorTitle('New Workout Template');
    setTemplateInitialValue(null);
    setTemplateEditorOpen(true);
  };

  const openEditTemplateEditor = (template: WorkoutTemplate) => {
    setEditingTemplateId(template.id);
    setTemplateEditorTitle('Edit Workout Template');
    setTemplateInitialValue({
      name: template.name,
      workoutType: template.workoutType,
      notes: template.notes ?? null,
      exercises: template.exercises,
    });
    setTemplateEditorOpen(true);
  };

  const openSaveFromHistoryEditor = (session: WorkoutSession) => {
    setEditingTemplateId(null);
    setTemplateEditorTitle('Save Workout as Template');
    setTemplateInitialValue(buildTemplateFormFromSession(session));
    setTemplateEditorOpen(true);
  };

  const handleSaveTemplate = async (data: WorkoutTemplateFormData) => {
    if (editingTemplateId) {
      await updateWorkoutTemplate(editingTemplateId, data);
      toast.success(`Updated template "${data.name}"`);
    } else {
      await addWorkoutTemplate(data, userId);
      toast.success(`Saved template "${data.name}"`);
    }
  };

  const requestDeleteTemplate = (template: WorkoutTemplate) => {
    setConfirmDialog({
      title: `Delete "${template.name}"?`,
      description: 'This removes the template across your synced devices. Any active workout will stay intact.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete template',
      confirmVariant: 'destructive',
      onCancel: () => setConfirmDialog(null),
      onConfirm: () => {
        setConfirmDialog(null);
        void deleteWorkoutTemplate(template.id).then(() => {
          toast.success(`Deleted "${template.name}"`);
        });
      },
    });
  };

  const handleSaveConflictCopy = (templateId: string) => {
    void resolveTemplateConflictSaveAsCopy(templateId, userId).then((copy) => {
      if (copy) toast.success(`Saved "${copy.name}" as a separate template`);
    });
  };

  const requestDiscardConflict = (conflict: WorkoutTemplateConflictRecord) => {
    if (conflict.kind === 'delete_conflict') {
      void resolveTemplateConflictDiscard(conflict.templateId, userId).then(() => {
        toast.info('Kept updated routine');
      });
      return;
    }
    setConfirmDialog({
      title: 'Discard offline changes?',
      description: `Your competing edits to "${conflict.localSnapshot.name}" will be discarded.`,
      cancelLabel: 'Keep prompt',
      confirmLabel: 'Discard changes',
      confirmVariant: 'destructive',
      onCancel: () => setConfirmDialog(null),
      onConfirm: () => {
        setConfirmDialog(null);
        void resolveTemplateConflictDiscard(conflict.templateId, userId).then(() => {
          toast.info('Discarded conflicting edits');
        });
      },
    });
  };

  const requestDeleteUpdatedConflict = (conflict: WorkoutTemplateConflictRecord) => {
    setConfirmDialog({
      title: `Delete updated "${conflict.serverSnapshot?.name || conflict.localSnapshot.name}"?`,
      description: 'Confirm deleting the updated routine from all synced devices.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete routine',
      confirmVariant: 'destructive',
      onCancel: () => setConfirmDialog(null),
      onConfirm: () => {
        setConfirmDialog(null);
        void resolveTemplateConflictDeleteUpdated(conflict.templateId, userId).then(() => {
          toast.success('Deleted template');
        });
      },
    });
  };

  return {
    splitPresets: SPLIT_PRESETS,
    activeDraft,
    draftRecoveryPromptVisible,
    draftSaveStatus,
    draftSaveError,
    workoutDate,
    selectedPresetId,
    title,
    setTitle: (val: string) => mutateDraft((d) => ({ ...d, title: val })),
    durationInput,
    setDurationInput: (val: string) => mutateDraft((d) => ({ ...d, durationInput: val })),
    rpeInput,
    setRpeInput: (val: string) => mutateDraft((d) => ({ ...d, rpeInput: val })),
    notes,
    setNotes: (val: string) => mutateDraft((d) => ({ ...d, notes: val })),
    exercises,
    exerciseQuery,
    setExerciseQuery,
    showSuggestions,
    setShowSuggestions,
    expandedSessionId,
    setExpandedSessionId,
    isSaving: isFinishingDraft || isQuickSaving,
    suggestions,
    activeSessions,
    activeTemplates,
    workoutTemplateConflicts,
    dismissedConflictIds,
    dismissConflict: (templateId: string) =>
      setDismissedConflictIds((prev) => new Set([...prev, templateId])),
    totalVolumeKg,
    setCounts,
    overloadHintsByExercise,
    previousSetsByExercise,
    invalidSetErrors,
    registerRowControlRef,
    handleSelectSplit,
    handleAddExercise,
    handleRemoveExercise: (idx: number) =>
      mutateDraft((d) => ({ ...d, exercises: d.exercises.filter((_, i) => i !== idx) })),
    handleUpdateSet,
    handleToggleCompleted,
    handleAddSet,
    handleRemoveSet,
    handleApplyOverloadTarget,
    handleStartRest,
    handleSaveWorkout,
    handleResumeDraft: () => dismissDraftRecoveryPrompt(),
    requestDiscardDraft,
    handleRetrySaveDraft: () => void retrySaveWorkoutDraft(),
    handleReloadStaleDraft: () => void reloadWorkoutDraft(userId),
    handleStartTemplate,
    handleRepeatSession,
    openNewTemplateEditor,
    openEditTemplateEditor,
    openSaveFromHistoryEditor,
    requestDeleteTemplate,
    templateEditorOpen,
    setTemplateEditorOpen,
    templateEditorTitle,
    templateInitialValue,
    handleSaveTemplate,
    handleSaveConflictCopy,
    requestDiscardConflict,
    requestDeleteUpdatedConflict,
    confirmDialog,
    deleteWorkoutSession: (id: string) => {
      void deleteWorkoutSession(id);
      toast.success('Workout removed');
    },
  };
}
