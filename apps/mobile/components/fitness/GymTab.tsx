import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  CheckCircle2,
  Edit3,
  LayoutTemplate,
  Play,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react-native';
import {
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
  getIstIsoDate,
  getPreviousSetForDraftPosition,
  validateDraftSetInput,
  type WorkoutDraft,
  type WorkoutSession,
  type WorkoutTemplate,
  type WorkoutTemplateFormData,
  type WorkoutType,
} from '@habitflow/core';
import {
  formatPomodoroTime,
  resolveRuntimeUserId,
  useFitnessStore,
  usePlatform,
  usePomodoroStore,
} from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, EmptyState, SectionHeader } from '../ui';
import { GymExercisePickerModal } from './GymExercisePickerModal';
import {
  GymDraftRecoveryBanner,
  GymDraftSaveStatusBar,
  GymTemplateConflictBanners,
} from './GymDraftBanners';
import { GymSetRow } from './GymSetRow';
import { GymTemplateEditorModal } from './GymTemplateEditorModal';
import { GymHistoryCard } from './GymHistoryCard';

const WORKOUT_TYPES: { id: WorkoutType; label: string }[] = [
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'upper', label: 'Upper' },
  { id: 'lower', label: 'Lower' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'full_body', label: 'Full Body' },
];

export function GymTab(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const { isReady, userId: authUserId } = useMobileApp();
  const effectiveUserId = authUserId ?? resolveRuntimeUserId();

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
  const saveWorkoutDraft = useFitnessStore((s) => s.saveWorkoutDraft);
  const replaceWorkoutDraft = useFitnessStore((s) => s.replaceWorkoutDraft);
  const flushWorkoutDraft = useFitnessStore((s) => s.flushWorkoutDraft);
  const retrySaveWorkoutDraft = useFitnessStore((s) => s.retrySaveWorkoutDraft);
  const dismissDraftRecoveryPrompt = useFitnessStore((s) => s.dismissDraftRecoveryPrompt);
  const discardWorkoutDraft = useFitnessStore((s) => s.discardWorkoutDraft);
  const finishWorkoutDraft = useFitnessStore((s) => s.finishWorkoutDraft);
  const deleteWorkout = useFitnessStore((s) => s.deleteWorkout);

  const createWorkoutTemplate = useFitnessStore((s) => s.createWorkoutTemplate);
  const updateWorkoutTemplate = useFitnessStore((s) => s.updateWorkoutTemplate);
  const deleteWorkoutTemplate = useFitnessStore((s) => s.deleteWorkoutTemplate);
  const loadWorkoutTemplateConflicts = useFitnessStore((s) => s.loadWorkoutTemplateConflicts);
  const resolveTemplateConflictSaveAsCopy = useFitnessStore((s) => s.resolveTemplateConflictSaveAsCopy);
  const resolveTemplateConflictDiscard = useFitnessStore((s) => s.resolveTemplateConflictDiscard);
  const resolveTemplateConflictDeleteUpdated = useFitnessStore((s) => s.resolveTemplateConflictDeleteUpdated);

  const startGymRestTimer = usePomodoroStore((s) => s.startGymRestTimer);
  const isRestRunning = usePomodoroStore((s) => s.isRunning && s.mode === 'gym_rest');
  const timeLeft = usePomodoroStore((s) => s.timeLeft);

  // Untouched form defaults (does not persist until first meaningful edit)
  const [idleWorkoutType, setIdleWorkoutType] = useState<WorkoutType>('push');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [highlightedSetId, setHighlightedSetId] = useState<string | null>(null);
  const [dismissedConflictIds, setDismissedConflictIds] = useState<Set<string>>(() => new Set());

  // Template editor modal state
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [templateEditorTitle, setTemplateEditorTitle] = useState('New Workout Template');
  const [templateInitialValue, setTemplateInitialValue] = useState<WorkoutTemplateFormData | null>(null);

  useEffect(() => {
    if (!isReady) return;
    if (!draftHydrated || draftOwnerUserId !== effectiveUserId) {
      void loadWorkoutDraft(effectiveUserId);
    }
    void loadWorkoutTemplateConflicts(effectiveUserId);
  }, [
    isReady,
    effectiveUserId,
    draftHydrated,
    draftOwnerUserId,
    loadWorkoutDraft,
    loadWorkoutTemplateConflicts,
  ]);

  useEffect(() => {
    return () => {
      void flushWorkoutDraft();
    };
  }, [flushWorkoutDraft]);

  const workoutType = activeDraft?.workoutType ?? idleWorkoutType;
  const title = activeDraft?.title ?? '';
  const durationInput = activeDraft?.durationInput ?? '45';
  const notes = activeDraft?.notes ?? '';
  const exercises = useMemo(() => activeDraft?.exercises ?? [], [activeDraft?.exercises]);
  const workoutDate = activeDraft?.date ?? getIstIsoDate();

  const previousIndex = useMemo(
    () => buildPreviousPerformanceIndex(workoutSessions, workoutDate, activeDraft?.workoutId),
    [workoutSessions, workoutDate, activeDraft?.workoutId]
  );

  const completedVolumeKg = useMemo(() => computeDraftCompletedVolume(exercises), [exercises]);
  const setCounts = useMemo(() => countDraftSets(exercises), [exercises]);

  const mutateDraft = (updater: (current: WorkoutDraft) => WorkoutDraft) => {
    if (isFinishingDraft) return;
    if (draftRecoveryPromptVisible) dismissDraftRecoveryPrompt();
    const base =
      activeDraft ??
      createWorkoutDraft({
        userId: effectiveUserId,
        date: getIstIsoDate(),
        workoutType: idleWorkoutType,
        title: '',
        durationInput: '45',
        notes: '',
        exercises: [],
      });
    const next = updater(base);
    void saveWorkoutDraft(next);
  };

  const requestStartReplacementDraft = (nextDraft: WorkoutDraft, sourceLabel: string) => {
    if (!activeDraft) {
      void replaceWorkoutDraft(nextDraft).then((ok) => {
        if (ok) notifier.success(`Started ${sourceLabel}`);
      });
      return;
    }

    Alert.alert(
      'Workout already in progress',
      `You have an active workout ("${activeDraft.title || 'Workout'}"). Resume it or discard it to start ${sourceLabel}?`,
      [
        {
          text: 'Resume current',
          style: 'cancel',
          onPress: () => dismissDraftRecoveryPrompt(),
        },
        {
          text: 'Discard & start new',
          style: 'destructive',
          onPress: () => {
            void replaceWorkoutDraft(nextDraft).then((ok) => {
              if (ok) {
                setHighlightedSetId(null);
                notifier.success(`Started ${sourceLabel}`);
              } else {
                notifier.error('Could not start new workout; kept your active draft');
              }
            });
          },
        },
      ]
    );
  };

  const confirmDiscardDraft = () => {
    if (!activeDraft) return;
    Alert.alert(
      'Discard unfinished workout?',
      `Discard "${activeDraft.title || 'Workout'}" (${setCounts.completedSets}/${setCounts.totalSets} sets done)? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            void discardWorkoutDraft().then(() => {
              setHighlightedSetId(null);
              notifier.info('Workout draft discarded');
            });
          },
        },
      ]
    );
  };

  const handleAddExercise = (entry: {
    name: string;
    defaultSets: number;
    defaultReps: number;
    defaultWeightKg: number;
  }) => {
    const initialSets = Array.from({ length: Math.max(1, entry.defaultSets) }, () =>
      createDraftSet({
        repsInput: String(entry.defaultReps),
        weightInput: String(entry.defaultWeightKg),
        isWarmup: false,
        completed: false,
      })
    );
    mutateDraft((d) => ({
      ...d,
      exercises: [...d.exercises, createDraftExercise(entry.name, initialSets)],
    }));
  };

  const handleUpdateSetField = (
    exIdx: number,
    setIdx: number,
    field: 'weightInput' | 'repsInput',
    raw: string
  ) => {
    setHighlightedSetId(null);
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, [field]: raw } : s)),
            }
      ),
    }));
  };

  const handleToggleWarmup = (exIdx: number, setIdx: number) => {
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, isWarmup: !s.isWarmup } : s)),
            }
      ),
    }));
  };

  const handleToggleCompleted = (exIdx: number, setIdx: number) => {
    const ex = exercises[exIdx];
    const st = ex?.sets[setIdx];
    if (!st) return;

    if (!st.completed) {
      const check = validateDraftSetInput(st);
      if (!check.valid) {
        setHighlightedSetId(st.id);
        notifier.error(check.error || 'Enter weight and reps before checking off');
        return;
      }
    }

    setHighlightedSetId(null);
    void Haptics.selectionAsync().catch(() => undefined);
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((item, i) =>
        i !== exIdx
          ? item
          : {
              ...item,
              sets: item.sets.map((s, j) => (j === setIdx ? { ...s, completed: !s.completed } : s)),
            }
      ),
    }));
  };

  const handleAddSet = (exIdx: number) => {
    void Haptics.selectionAsync().catch(() => undefined);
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

  const handleRemoveSet = (exIdx: number, setIdx: number) => {
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.map((ex, i) =>
        i === exIdx && ex.sets.length > 1
          ? { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) }
          : ex
      ),
    }));
  };

  const handleRemoveExercise = (exIdx: number) => {
    mutateDraft((d) => ({
      ...d,
      exercises: d.exercises.filter((_, i) => i !== exIdx),
    }));
  };

  const handleRestTimer = (exerciseName?: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    startGymRestTimer(90, exerciseName);
    notifier.info(exerciseName ? `90s Rest · ${exerciseName}` : '90s Rest timer started');
  };

  const executeFinishCommit = async (draftToCommit: WorkoutDraft) => {
    const splitLabel = WORKOUT_TYPES.find((t) => t.id === draftToCommit.workoutType)?.label ?? 'Workout';
    const finalized: WorkoutDraft = {
      ...draftToCommit,
      title: draftToCommit.title.trim() || `${splitLabel} Session`,
    };
    try {
      const result = await finishWorkoutDraft(finalized);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setHighlightedSetId(null);
      notifier.success(
        result.alreadyCommitted ? 'Workout was already saved' : `Saved ${result.session.title}`
      );
    } catch (err) {
      notifier.error(err instanceof Error ? err.message : 'Could not save workout. Your draft is safe.');
    }
  };

  const handleFinishSession = () => {
    if (isFinishingDraft || !activeDraft) return;
    const evaluation = evaluateDraftForFinish(activeDraft);

    if (evaluation.status === 'invalid_checked_sets') {
      const first = evaluation.invalidCheckedSets[0];
      if (first) setHighlightedSetId(first.setId);
      notifier.error(`${first?.exerciseName}: ${first?.error || 'Fix checked set values'}`);
      return;
    }

    if (evaluation.status === 'no_checked_sets') {
      Alert.alert(
        'No completed sets checked',
        'Check off the sets you completed before finishing, or discard this workout.',
        [
          { text: 'Return to workout', style: 'cancel' },
          {
            text: 'Discard workout',
            style: 'destructive',
            onPress: () => void discardWorkoutDraft(),
          },
        ]
      );
      return;
    }

    if (evaluation.status === 'confirm_unchecked') {
      Alert.alert(
        `${evaluation.uncheckedSets} unchecked ${evaluation.uncheckedSets === 1 ? 'set' : 'sets'}`,
        `Only checked sets count toward history and volume. Save ${evaluation.completedSets} completed ${evaluation.completedSets === 1 ? 'set' : 'sets'}?`,
        [
          { text: 'Review sets', style: 'cancel' },
          {
            text: `Save ${evaluation.completedSets} completed`,
            onPress: () => void executeFinishCommit(activeDraft),
          },
        ]
      );
      return;
    }

    void executeFinishCommit(activeDraft);
  };

  const handleStartTemplate = (template: WorkoutTemplate) => {
    const nextDraft = createWorkoutDraftFromTemplate(template, effectiveUserId, getIstIsoDate());
    requestStartReplacementDraft(nextDraft, template.name);
  };

  const handleRepeatSession = (session: WorkoutSession) => {
    const nextDraft = createWorkoutDraftFromSession(session, effectiveUserId, getIstIsoDate());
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
      notifier.success(`Updated "${data.name}"`);
    } else {
      await createWorkoutTemplate(data);
      notifier.success(`Saved template "${data.name}"`);
    }
  };

  const confirmDeleteTemplate = (template: WorkoutTemplate) => {
    Alert.alert(
      'Delete template?',
      `Delete "${template.name}"? Any ongoing workout will stay unaffected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteWorkoutTemplate(template.id).then(() => {
              notifier.info(`Deleted "${template.name}"`);
            });
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <GymTemplateConflictBanners
        conflicts={workoutTemplateConflicts}
        dismissedIds={dismissedConflictIds}
        onDismiss={(templateId) =>
          setDismissedConflictIds((prev) => new Set([...prev, templateId]))
        }
        onSaveAsCopy={(templateId) => {
          void resolveTemplateConflictSaveAsCopy(templateId).then((copy) => {
            if (copy) notifier.success(`Saved "${copy.name}" as a separate routine`);
          });
        }}
        onDiscard={(templateId) => {
          void resolveTemplateConflictDiscard(templateId).then(() => {
            notifier.info('Conflict resolved');
          });
        }}
        onDeleteUpdated={(templateId) => {
          void resolveTemplateConflictDeleteUpdated(templateId).then(() => {
            notifier.info('Template deleted');
          });
        }}
      />

      {activeDraft && draftRecoveryPromptVisible ? (
        <GymDraftRecoveryBanner
          draft={activeDraft}
          onResume={() => dismissDraftRecoveryPrompt()}
          onDiscard={confirmDiscardDraft}
        />
      ) : null}

      <Card surface="hero" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title="Active Workout Session"
          subtitle={
            isRestRunning
              ? `Rest timer: ${formatPomodoroTime(timeLeft)}`
              : activeDraft
                ? `${workoutDate} · ${setCounts.completedSets}/${setCounts.totalSets} sets done`
                : 'Choose split, template, or add exercises'
          }
          action={
            <Button
              label={isRestRunning ? formatPomodoroTime(timeLeft) : 'Rest 90s'}
              size="sm"
              variant={isRestRunning ? 'primary' : 'secondary'}
              leftIcon={<Timer size={14} color={isRestRunning ? tokens.primaryForeground : tokens.info} />}
              onPress={() => handleRestTimer()}
            />
          }
        />

        <GymDraftSaveStatusBar
          status={draftSaveStatus}
          error={draftSaveError}
          onRetry={() => void retrySaveWorkoutDraft()}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {WORKOUT_TYPES.map((t) => (
            <Chip
              key={t.id}
              label={t.label}
              selected={workoutType === t.id}
              onPress={() => {
                if (activeDraft) {
                  mutateDraft((d) => ({ ...d, workoutType: t.id }));
                } else {
                  setIdleWorkoutType(t.id);
                }
              }}
            />
          ))}
        </ScrollView>

        <View style={styles.metaRow}>
          <TextInput
            value={title}
            onChangeText={(val) => mutateDraft((d) => ({ ...d, title: val }))}
            placeholder="Session title (optional)"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              styles.flexInput,
              { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background },
            ]}
          />
          <TextInput
            value={durationInput}
            onChangeText={(val) => mutateDraft((d) => ({ ...d, durationInput: val }))}
            keyboardType="numeric"
            placeholder="45m"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              styles.durInput,
              { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background },
            ]}
          />
        </View>

        {exercises.map((ex, exIdx) => (
          <View
            key={ex.id}
            style={[styles.exBox, { backgroundColor: tokens.background, borderColor: tokens.border }]}
          >
            <View style={styles.exHeader}>
              <Text style={[styles.exName, { color: tokens.foreground }]} numberOfLines={1}>
                {ex.name}
              </Text>
              <View style={styles.exActions}>
                <Pressable
                  onPress={() => handleRestTimer(ex.name)}
                  hitSlop={6}
                  style={[styles.restPill, { backgroundColor: `${tokens.info}20` }]}
                >
                  <Timer size={12} color={tokens.info} />
                  <Text style={[styles.restPillText, { color: tokens.info }]}>90s</Text>
                </Pressable>
                <Pressable
                  onPress={() => handleRemoveExercise(exIdx)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${ex.name}`}
                >
                  <X size={16} color={tokens.mutedForeground} />
                </Pressable>
              </View>
            </View>

            {ex.notes ? (
              <Text style={[styles.exNotes, { color: tokens.mutedForeground }]}>{ex.notes}</Text>
            ) : null}

            {ex.sets.map((s, setIdx) => (
              <GymSetRow
                key={s.id}
                exerciseName={ex.name}
                set={s}
                setIdx={setIdx}
                previous={getPreviousSetForDraftPosition(previousIndex, exercises, exIdx, setIdx)}
                canRemove={ex.sets.length > 1}
                highlighted={highlightedSetId === s.id}
                onToggleWarmup={() => handleToggleWarmup(exIdx, setIdx)}
                onChangeWeight={(raw) => handleUpdateSetField(exIdx, setIdx, 'weightInput', raw)}
                onChangeReps={(raw) => handleUpdateSetField(exIdx, setIdx, 'repsInput', raw)}
                onToggleCompleted={() => handleToggleCompleted(exIdx, setIdx)}
                onRemove={() => handleRemoveSet(exIdx, setIdx)}
              />
            ))}

            <Button label="+ Add Set" size="sm" variant="ghost" onPress={() => handleAddSet(exIdx)} />
          </View>
        ))}

        {activeDraft ? (
          <TextInput
            value={notes}
            onChangeText={(val) => mutateDraft((d) => ({ ...d, notes: val }))}
            placeholder="Session notes (optional)"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              { borderColor: tokens.border, color: tokens.foreground, backgroundColor: tokens.background },
            ]}
          />
        ) : null}

        {completedVolumeKg > 0 ? (
          <Text style={[styles.volText, { color: tokens.mutedForeground }]}>
            Completed volume: <Text style={{ color: tokens.foreground, fontWeight: '700' }}>{Math.round(completedVolumeKg).toLocaleString()} kg</Text>
          </Text>
        ) : null}

        <View style={styles.footerBtns}>
          <Button
            label="Add Exercise"
            size="sm"
            variant="secondary"
            leftIcon={<Plus size={14} color={tokens.foreground} />}
            onPress={() => setPickerOpen(true)}
            style={styles.flexBtn}
          />
          <Button
            label="Finish & Save"
            size="sm"
            variant="primary"
            leftIcon={<CheckCircle2 size={14} color={tokens.primaryForeground} />}
            onPress={handleFinishSession}
            loading={isFinishingDraft}
            disabled={!activeDraft || (exercises.length === 0 && !title.trim())}
            style={styles.flexBtn}
          />
        </View>

        {activeDraft ? (
          <Button
            label="Discard Active Workout"
            size="sm"
            variant="ghost"
            onPress={confirmDiscardDraft}
          />
        ) : null}
      </Card>

      <Card surface="card" domain="fitness" style={styles.cardGap}>
        <SectionHeader
          title={`Workout Templates (${workoutTemplates.length})`}
          subtitle="Synced routines available offline"
          action={
            <Button
              label="New"
              size="sm"
              variant="secondary"
              leftIcon={<Plus size={13} color={tokens.foreground} />}
              onPress={openNewTemplateEditor}
            />
          }
        />
        {workoutTemplates.length === 0 ? (
          <EmptyState
            icon={<LayoutTemplate size={22} color={tokens.primary} />}
            title="No templates yet"
            subtitle="Create Push, Pull, or Legs routines once and reuse them anywhere."
          />
        ) : (
          workoutTemplates.map((tpl) => {
            const totalSets = tpl.exercises.reduce((acc, e) => acc + e.sets.length, 0);
            return (
              <View key={tpl.id} style={[styles.tplRow, { borderTopColor: tokens.border }]}>
                <View style={styles.tplInfo}>
                  <Text style={[styles.tplTitle, { color: tokens.foreground }]} numberOfLines={1}>
                    {tpl.name}
                  </Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {tpl.workoutType.replace('_', ' ')} · {tpl.exercises.length} ex · {totalSets} sets
                  </Text>
                </View>
                <View style={styles.tplActions}>
                  <Pressable
                    onPress={() => handleStartTemplate(tpl)}
                    accessibilityRole="button"
                    accessibilityLabel={`Start ${tpl.name}`}
                    style={[styles.startPill, { backgroundColor: tokens.primary }]}
                  >
                    <Play size={11} color={tokens.primaryForeground} />
                    <Text style={[styles.startPillText, { color: tokens.primaryForeground }]}>Start</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openEditTemplateEditor(tpl)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${tpl.name}`}
                  >
                    <Edit3 size={15} color={tokens.mutedForeground} />
                  </Pressable>
                  <Pressable
                    onPress={() => confirmDeleteTemplate(tpl)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${tpl.name}`}
                  >
                    <Trash2 size={15} color={tokens.mutedForeground} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </Card>

      <GymHistoryCard
        sessions={workoutSessions}
        onRepeat={handleRepeatSession}
        onSaveAsTemplate={openSaveFromHistoryEditor}
        onDelete={(id) => void deleteWorkout(id)}
      />

      <GymExercisePickerModal
        visible={pickerOpen}
        workoutType={workoutType}
        onClose={() => setPickerOpen(false)}
        onSelect={handleAddExercise}
      />

      <GymTemplateEditorModal
        visible={templateEditorOpen}
        modeTitle={templateEditorTitle}
        initialValue={templateInitialValue}
        onClose={() => setTemplateEditorOpen(false)}
        onSave={handleSaveTemplate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  cardGap: { gap: SPACING.sm + 2 },
  chipRow: { flexDirection: 'row', gap: SPACING.sm },
  metaRow: { flexDirection: 'row', gap: SPACING.sm },
  input: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    fontSize: 13,
  },
  flexInput: { flex: 1 },
  durInput: { width: 72, textAlign: 'center' },
  exBox: { borderWidth: 1, borderRadius: RADII.lg, padding: SPACING.sm + 2, gap: SPACING.sm },
  exHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  exName: { fontSize: 14, fontWeight: '700', flex: 1 },
  exNotes: { fontSize: 11, fontStyle: 'italic' },
  exActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  restPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADII.full },
  restPillText: { fontSize: 11, fontWeight: '700' },
  volText: { fontSize: 12 },
  footerBtns: { flexDirection: 'row', gap: SPACING.sm, paddingTop: SPACING.xs },
  flexBtn: { flex: 1 },
  tplRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
  },
  tplInfo: { flex: 1, gap: 2 },
  tplTitle: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, textTransform: 'capitalize' },
  tplActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 2 },
  startPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  startPillText: { fontSize: 11, fontWeight: '700' },
});
