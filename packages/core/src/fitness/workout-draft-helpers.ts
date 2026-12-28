import type {
  DraftExercise,
  DraftSet,
  WorkoutDraft,
  WorkoutExercise,
  WorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateConflictRecord,
  WorkoutTemplateExercise,
  WorkoutTemplateFormData,
  WorkoutTemplateSetTarget,
  WorkoutType,
} from '../types';
import type { KeyValueStorageAdapter } from '../adapters';
import { generateUuid } from '../uuid';
import { getNowIso } from '../date';
import { SPLIT_PRESETS, type SplitPreset } from './gym-workout-helpers';

export const WORKOUT_DRAFT_SCHEMA_VERSION = 1 as const;

export function getWorkoutDraftKvKey(userId: string): string {
  return `workoutDraft:v1:${userId}`;
}

export function getTemplateConflictsKvKey(userId: string): string {
  return `workoutTemplateConflicts:v1:${userId}`;
}

export function createDraftSet(partial?: Partial<DraftSet>): DraftSet {
  return {
    id: partial?.id ?? generateUuid(),
    weightInput: partial?.weightInput ?? '',
    repsInput: partial?.repsInput ?? '',
    isWarmup: Boolean(partial?.isWarmup),
    completed: Boolean(partial?.completed),
    rpe: partial?.rpe ?? null,
  };
}

export function createDraftExercise(
  name: string,
  sets: DraftSet[],
  options?: { id?: string; notes?: string }
): DraftExercise {
  return {
    id: options?.id ?? generateUuid(),
    name: name.trim(),
    notes: options?.notes,
    sets: sets.map((s) => ({ ...s })),
  };
}

const VALID_WEIGHT_RE = /^\d+(\.\d+)?$/;
const VALID_REPS_RE = /^[1-9]\d*$/;

export interface DraftSetValidationResult {
  valid: boolean;
  weightKg: number;
  reps: number;
  error?: string;
}

/**
 * Validates raw weight and rep strings for a draft set.
 * - Weight must be a finite nonnegative number (0 is valid for bodyweight; blank or trailing dot like "62." is rejected).
 * - Reps must be a positive whole integer.
 */
export function validateDraftSetInput(set: Pick<DraftSet, 'weightInput' | 'repsInput'>): DraftSetValidationResult {
  const rawWeight = (set.weightInput ?? '').trim();
  const rawReps = (set.repsInput ?? '').trim();

  if (!rawWeight || !VALID_WEIGHT_RE.test(rawWeight)) {
    return {
      valid: false,
      weightKg: 0,
      reps: 0,
      error: 'Enter a valid weight (use 0 for bodyweight)',
    };
  }

  const weightKg = Number(rawWeight);
  if (!Number.isFinite(weightKg) || weightKg < 0) {
    return {
      valid: false,
      weightKg: 0,
      reps: 0,
      error: 'Weight must be 0 or greater',
    };
  }

  if (!rawReps || !VALID_REPS_RE.test(rawReps)) {
    return {
      valid: false,
      weightKg,
      reps: 0,
      error: 'Enter positive whole reps',
    };
  }

  const reps = Number.parseInt(rawReps, 10);
  if (!Number.isInteger(reps) || reps <= 0) {
    return {
      valid: false,
      weightKg,
      reps: 0,
      error: 'Reps must be a positive whole number',
    };
  }

  return { valid: true, weightKg, reps };
}

export interface DraftSetCounts {
  totalSets: number;
  completedSets: number;
  uncheckedSets: number;
}

export function countDraftSets(exercises: readonly DraftExercise[]): DraftSetCounts {
  let totalSets = 0;
  let completedSets = 0;
  for (const ex of exercises) {
    for (const st of ex.sets) {
      totalSets++;
      if (st.completed) completedSets++;
    }
  }
  return {
    totalSets,
    completedSets,
    uncheckedSets: totalSets - completedSets,
  };
}

/**
 * Computes working volume (kg) for checked, non-warmup draft sets only.
 */
export function computeDraftCompletedVolume(exercises: readonly DraftExercise[]): number {
  let total = 0;
  for (const ex of exercises) {
    for (const st of ex.sets) {
      if (!st.completed || st.isWarmup) continue;
      const v = validateDraftSetInput(st);
      if (v.valid) {
        total += v.weightKg * v.reps;
      }
    }
  }
  return total;
}

export interface InvalidDraftSetRef {
  exerciseIndex: number;
  setIndex: number;
  exerciseId: string;
  setId: string;
  exerciseName: string;
  error: string;
}

export interface DraftFinishEvaluation {
  status: 'ready' | 'confirm_unchecked' | 'no_checked_sets' | 'invalid_checked_sets';
  totalSets: number;
  completedSets: number;
  uncheckedSets: number;
  invalidCheckedSets: InvalidDraftSetRef[];
  completedExercises: WorkoutExercise[];
  completedVolumeKg: number;
}

export function evaluateDraftForFinish(draft: Pick<WorkoutDraft, 'exercises'>): DraftFinishEvaluation {
  const counts = countDraftSets(draft.exercises);
  const invalidCheckedSets: InvalidDraftSetRef[] = [];
  const completedExercises: WorkoutExercise[] = [];
  let completedVolumeKg = 0;

  draft.exercises.forEach((ex, exerciseIndex) => {
    const validCompletedSets: WorkoutExercise['sets'] = [];
    ex.sets.forEach((st, setIndex) => {
      if (!st.completed) return;
      const check = validateDraftSetInput(st);
      if (!check.valid) {
        invalidCheckedSets.push({
          exerciseIndex,
          setIndex,
          exerciseId: ex.id,
          setId: st.id,
          exerciseName: ex.name,
          error: check.error ?? 'Invalid set value',
        });
        return;
      }
      validCompletedSets.push({
        reps: check.reps,
        weightKg: check.weightKg,
        isWarmup: st.isWarmup ? true : undefined,
        ...(st.rpe != null ? { rpe: st.rpe } : {}),
      });
      if (!st.isWarmup) {
        completedVolumeKg += check.weightKg * check.reps;
      }
    });

    if (validCompletedSets.length > 0) {
      completedExercises.push({
        name: ex.name.trim(),
        sets: validCompletedSets,
        ...(ex.notes?.trim() ? { notes: ex.notes.trim() } : {}),
      });
    }
  });

  if (invalidCheckedSets.length > 0) {
    return {
      status: 'invalid_checked_sets',
      ...counts,
      invalidCheckedSets,
      completedExercises,
      completedVolumeKg,
    };
  }

  if (counts.totalSets > 0 && counts.completedSets === 0) {
    return {
      status: 'no_checked_sets',
      ...counts,
      invalidCheckedSets,
      completedExercises: [],
      completedVolumeKg: 0,
    };
  }

  if (counts.uncheckedSets > 0) {
    return {
      status: 'confirm_unchecked',
      ...counts,
      invalidCheckedSets,
      completedExercises,
      completedVolumeKg,
    };
  }

  return {
    status: 'ready',
    ...counts,
    invalidCheckedSets,
    completedExercises,
    completedVolumeKg,
  };
}

export function cloneWorkoutDraft(draft: WorkoutDraft): WorkoutDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((st) => ({ ...st })),
    })),
  };
}

export function createWorkoutDraft(params: {
  userId: string;
  date: string;
  title?: string;
  workoutType?: WorkoutType;
  selectedPresetId?: string;
  durationInput?: string;
  rpeInput?: string;
  notes?: string;
  exercises?: DraftExercise[];
  sourceTemplateId?: string | null;
  sourceTemplateName?: string | null;
  sourceSessionId?: string | null;
  now?: string;
}): WorkoutDraft {
  const now = params.now ?? getNowIso();
  const workoutType = params.workoutType ?? 'push';
  const preset: SplitPreset | undefined =
    SPLIT_PRESETS.find((p) => p.id === params.selectedPresetId) ??
    SPLIT_PRESETS.find((p) => p.workoutType === workoutType);

  return {
    version: WORKOUT_DRAFT_SCHEMA_VERSION,
    userId: params.userId,
    workoutId: generateUuid(),
    revision: 1,
    date: params.date.slice(0, 10),
    title: params.title ?? preset?.defaultTitle ?? 'Workout',
    workoutType,
    selectedPresetId: params.selectedPresetId ?? preset?.id ?? 'custom',
    durationInput: params.durationInput ?? String(preset?.defaultMins ?? 45),
    rpeInput: params.rpeInput ?? '8',
    notes: params.notes ?? '',
    exercises: (params.exercises ?? []).map((ex) => ({
      ...ex,
      sets: ex.sets.map((st) => ({ ...st })),
    })),
    sourceTemplateId: params.sourceTemplateId ?? null,
    sourceTemplateName: params.sourceTemplateName ?? null,
    sourceSessionId: params.sourceSessionId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export function createWorkoutDraftFromTemplate(
  template: WorkoutTemplate,
  userId: string,
  date: string,
  now?: string
): WorkoutDraft {
  const exercises: DraftExercise[] = (template.exercises ?? []).map((ex) => ({
    id: generateUuid(),
    name: ex.name.trim(),
    notes: ex.notes?.trim() ? ex.notes.trim() : undefined,
    sets: (ex.sets ?? []).map((st) => ({
      id: generateUuid(),
      weightInput: st.weightKg === null || st.weightKg === undefined ? '' : String(st.weightKg),
      repsInput: st.reps === null || st.reps === undefined ? '' : String(st.reps),
      isWarmup: Boolean(st.isWarmup),
      completed: false,
      rpe: null,
    })),
  }));

  const preset = SPLIT_PRESETS.find((p) => p.workoutType === template.workoutType);
  return createWorkoutDraft({
    userId,
    date,
    title: template.name.trim() || preset?.defaultTitle || 'Workout',
    workoutType: template.workoutType,
    selectedPresetId: preset?.id ?? 'custom',
    durationInput: String(preset?.defaultMins ?? 50),
    rpeInput: '8',
    notes: template.notes ?? '',
    exercises,
    sourceTemplateId: template.id,
    sourceTemplateName: template.name,
    now,
  });
}

export function createWorkoutDraftFromSession(
  session: WorkoutSession,
  userId: string,
  date: string,
  now?: string
): WorkoutDraft {
  const exercises: DraftExercise[] = (session.exercises ?? [])
    .filter((ex) => ex.name?.trim() && Array.isArray(ex.sets) && ex.sets.length > 0)
    .map((ex) => ({
      id: generateUuid(),
      name: ex.name.trim(),
      notes: ex.notes?.trim() ? ex.notes.trim() : undefined,
      sets: ex.sets.map((st) => ({
        id: generateUuid(),
        weightInput:
          typeof st.weightKg === 'number' && Number.isFinite(st.weightKg)
            ? String(Math.max(0, st.weightKg))
            : '0',
        repsInput:
          typeof st.reps === 'number' && Number.isFinite(st.reps) && st.reps > 0
            ? String(Math.round(st.reps))
            : '',
        isWarmup: Boolean(st.isWarmup),
        completed: false,
        rpe: null,
      })),
    }));

  const preset = SPLIT_PRESETS.find((p) => p.workoutType === session.workoutType);
  return createWorkoutDraft({
    userId,
    date,
    title: session.title.trim() || preset?.defaultTitle || 'Workout',
    workoutType: session.workoutType,
    selectedPresetId: preset?.id ?? 'custom',
    durationInput: String(Math.max(5, Math.round(session.durationMinutes || 45))),
    rpeInput: session.rpe != null ? String(session.rpe) : '8',
    notes: '',
    exercises,
    sourceSessionId: session.id,
    now,
  });
}

export function isSessionEligibleForHistoryActions(session: WorkoutSession): boolean {
  if (session.deletedAt) return false;
  return (session.exercises ?? []).some(
    (ex) => Boolean(ex.name?.trim()) && Array.isArray(ex.sets) && ex.sets.length > 0
  );
}

export function normalizeTemplateSetTarget(
  st: Partial<WorkoutTemplateSetTarget>
): WorkoutTemplateSetTarget {
  const reps =
    typeof st.reps === 'number' && Number.isFinite(st.reps) && st.reps > 0
      ? Math.round(st.reps)
      : null;
  const weightKg =
    typeof st.weightKg === 'number' && Number.isFinite(st.weightKg) && st.weightKg >= 0
      ? st.weightKg
      : null;
  return {
    reps,
    weightKg,
    ...(st.isWarmup ? { isWarmup: true } : { isWarmup: false }),
  };
}

export function normalizeTemplateExercises(
  exercises: readonly WorkoutTemplateExercise[]
): WorkoutTemplateExercise[] {
  return exercises
    .filter((ex) => Boolean(ex.name?.trim()))
    .map((ex) => ({
      name: ex.name.trim(),
      ...(ex.notes?.trim() ? { notes: ex.notes.trim() } : {}),
      sets: (ex.sets ?? []).map(normalizeTemplateSetTarget),
    }));
}

/**
 * Converts a historical WorkoutSession into an editable WorkoutTemplateFormData.
 * Strips completion marks, session dates, measured effort (RPE), elapsed duration, and calories.
 * Preserves exercise order, notes, warm-up flags, and numeric zero weights.
 */
export function buildTemplateFormFromSession(session: WorkoutSession): WorkoutTemplateFormData {
  const exercises: WorkoutTemplateExercise[] = (session.exercises ?? [])
    .filter((ex) => Boolean(ex.name?.trim()) && Array.isArray(ex.sets) && ex.sets.length > 0)
    .map((ex) => ({
      name: ex.name.trim(),
      ...(ex.notes?.trim() ? { notes: ex.notes.trim() } : {}),
      sets: ex.sets.map((st) => ({
        reps:
          typeof st.reps === 'number' && Number.isFinite(st.reps) && st.reps > 0
            ? Math.round(st.reps)
            : null,
        weightKg:
          typeof st.weightKg === 'number' && Number.isFinite(st.weightKg) && st.weightKg >= 0
            ? st.weightKg
            : null,
        isWarmup: Boolean(st.isWarmup),
      })),
    }));

  return {
    name: session.title.trim() || 'Saved Routine',
    workoutType: session.workoutType || 'strength',
    notes: session.notes?.trim() ? session.notes.trim() : null,
    exercises,
  };
}

export function areTemplatesContentEqual(
  a: Pick<WorkoutTemplate, 'name' | 'workoutType' | 'notes' | 'exercises' | 'deletedAt'>,
  b: Pick<WorkoutTemplate, 'name' | 'workoutType' | 'notes' | 'exercises' | 'deletedAt'>
): boolean {
  if ((a.name ?? '').trim() !== (b.name ?? '').trim()) return false;
  if (a.workoutType !== b.workoutType) return false;
  if ((a.notes ?? null) !== (b.notes ?? null)) return false;
  if (Boolean(a.deletedAt) !== Boolean(b.deletedAt)) return false;
  const exA = normalizeTemplateExercises(a.exercises ?? []);
  const exB = normalizeTemplateExercises(b.exercises ?? []);
  if (exA.length !== exB.length) return false;
  for (let i = 0; i < exA.length; i++) {
    if (exA[i].name !== exB[i].name) return false;
    if ((exA[i].notes ?? '') !== (exB[i].notes ?? '')) return false;
    if (exA[i].sets.length !== exB[i].sets.length) return false;
    for (let j = 0; j < exA[i].sets.length; j++) {
      const sa = exA[i].sets[j];
      const sb = exB[i].sets[j];
      if (sa.reps !== sb.reps || sa.weightKg !== sb.weightKg || Boolean(sa.isWarmup) !== Boolean(sb.isWarmup)) {
        return false;
      }
    }
  }
  return true;
}

export function serializeWorkoutDraft(draft: WorkoutDraft): string {
  return JSON.stringify(draft);
}

export function parseWorkoutDraft(raw: string | null | undefined, expectedUserId: string): WorkoutDraft | null {
  if (!raw || !expectedUserId) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkoutDraft>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== WORKOUT_DRAFT_SCHEMA_VERSION) return null;
    if (parsed.userId !== expectedUserId) return null;
    if (typeof parsed.workoutId !== 'string' || !parsed.workoutId.trim()) return null;
    if (typeof parsed.date !== 'string' || parsed.date.length < 10) return null;

    const exercises: DraftExercise[] = Array.isArray(parsed.exercises)
      ? parsed.exercises
          .filter((ex): ex is DraftExercise => Boolean(ex && typeof ex.name === 'string'))
          .map((ex) => ({
            id: typeof ex.id === 'string' && ex.id ? ex.id : generateUuid(),
            name: ex.name,
            ...(typeof ex.notes === 'string' && ex.notes ? { notes: ex.notes } : {}),
            sets: Array.isArray(ex.sets)
              ? ex.sets.map((st) => ({
                  id: typeof st?.id === 'string' && st.id ? st.id : generateUuid(),
                  weightInput: typeof st?.weightInput === 'string' ? st.weightInput : String(st?.weightInput ?? ''),
                  repsInput: typeof st?.repsInput === 'string' ? st.repsInput : String(st?.repsInput ?? ''),
                  isWarmup: Boolean(st?.isWarmup),
                  completed: Boolean(st?.completed),
                  rpe: typeof st?.rpe === 'number' ? st.rpe : null,
                }))
              : [],
          }))
      : [];

    const now = getNowIso();
    return {
      version: WORKOUT_DRAFT_SCHEMA_VERSION,
      userId: parsed.userId,
      workoutId: parsed.workoutId,
      revision: typeof parsed.revision === 'number' && parsed.revision >= 1 ? parsed.revision : 1,
      date: parsed.date.slice(0, 10),
      title: typeof parsed.title === 'string' ? parsed.title : 'Workout',
      workoutType: (parsed.workoutType as WorkoutType) || 'strength',
      selectedPresetId: typeof parsed.selectedPresetId === 'string' ? parsed.selectedPresetId : undefined,
      durationInput: typeof parsed.durationInput === 'string' ? parsed.durationInput : '45',
      rpeInput: typeof parsed.rpeInput === 'string' ? parsed.rpeInput : '8',
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      exercises,
      sourceTemplateId: parsed.sourceTemplateId ?? null,
      sourceTemplateName: parsed.sourceTemplateName ?? null,
      sourceSessionId: parsed.sourceSessionId ?? null,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : now,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : now,
    };
  } catch {
    return null;
  }
}

export function buildDraftDurationMinutes(durationInput: string, fallback = 45): number {
  const parsed = Number.parseInt(durationInput.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(1, Math.min(600, parsed));
}

export function buildDraftRpe(rpeInput: string | undefined): number | null {
  if (!rpeInput || !rpeInput.trim()) return null;
  const parsed = Number.parseInt(rpeInput.trim(), 10);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(1, Math.min(10, parsed));
}

export async function readTemplateConflictsFromKv(
  kv: KeyValueStorageAdapter,
  userId: string
): Promise<WorkoutTemplateConflictRecord[]> {
  if (!userId) return [];
  const raw = await kv.getItem(getTemplateConflictsKvKey(userId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is WorkoutTemplateConflictRecord =>
        Boolean(item && typeof item === 'object' && item.userId === userId && typeof item.templateId === 'string')
    );
  } catch {
    return [];
  }
}

export async function upsertTemplateConflictInKv(
  kv: KeyValueStorageAdapter,
  record: WorkoutTemplateConflictRecord
): Promise<WorkoutTemplateConflictRecord[]> {
  const existing = await readTemplateConflictsFromKv(kv, record.userId);
  const prior = existing.find((c) => c.templateId === record.templateId);
  const merged: WorkoutTemplateConflictRecord = {
    ...record,
    copyId: prior?.copyId || record.copyId,
  };
  const next = [...existing.filter((c) => c.templateId !== record.templateId), merged];
  await kv.setItem(getTemplateConflictsKvKey(record.userId), JSON.stringify(next));
  return next;
}

export async function removeTemplateConflictFromKv(
  kv: KeyValueStorageAdapter,
  userId: string,
  templateId: string
): Promise<WorkoutTemplateConflictRecord[]> {
  const existing = await readTemplateConflictsFromKv(kv, userId);
  const next = existing.filter((c) => c.templateId !== templateId);
  if (next.length === 0) {
    await kv.removeItem(getTemplateConflictsKvKey(userId));
  } else {
    await kv.setItem(getTemplateConflictsKvKey(userId), JSON.stringify(next));
  }
  return next;
}

