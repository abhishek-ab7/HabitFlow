import type {
  DraftExercise,
  PreviousExerciseHistory,
  PreviousSetEntry,
  WorkoutSession,
} from '../types';

export type PreviousPerformanceIndex = ReadonlyMap<string, PreviousExerciseHistory>;

export function normalizeExerciseName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Builds a lookup index mapping normalized exercise name -> latest eligible session's
 * warmup and working sets on or before `workoutDate`, across all routines.
 *
 * Rules:
 * - Ignores deleted sessions, `excludeSessionId` (e.g. current draft ID), sessions after `workoutDate`,
 *   and exercises with no recorded sets.
 * - Sorts eligible sessions by date descending, breaking ties by `createdAt` descending.
 * - Combines repeated occurrences of the same exercise within a single session in display order.
 * - Warm-up sets and working sets are indexed separately by position.
 * - Never backfills missing positions from an older session.
 */
export function buildPreviousPerformanceIndex(
  sessions: readonly WorkoutSession[],
  workoutDate: string,
  excludeSessionId?: string
): PreviousPerformanceIndex {
  const cutoffDate = (workoutDate || '').slice(0, 10);
  const eligible = sessions
    .filter((s) => {
      if (s.deletedAt) return false;
      if (excludeSessionId && s.id === excludeSessionId) return false;
      const sessionDate = (s.date || '').slice(0, 10);
      if (!sessionDate) return false;
      if (cutoffDate && sessionDate > cutoffDate) return false;
      return Array.isArray(s.exercises) && s.exercises.length > 0;
    })
    .slice()
    .sort((a, b) => {
      const dateCmp = (b.date || '').slice(0, 10).localeCompare((a.date || '').slice(0, 10));
      if (dateCmp !== 0) return dateCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

  const index = new Map<string, PreviousExerciseHistory>();

  for (const session of eligible) {
    const groupedInSession = new Map<
      string,
      { warmups: PreviousSetEntry[]; working: PreviousSetEntry[] }
    >();

    for (const ex of session.exercises ?? []) {
      const key = normalizeExerciseName(ex.name || '');
      if (!key || index.has(key)) continue;
      if (!Array.isArray(ex.sets) || ex.sets.length === 0) continue;

      let bucket = groupedInSession.get(key);
      if (!bucket) {
        bucket = { warmups: [], working: [] };
        groupedInSession.set(key, bucket);
      }

      for (const st of ex.sets) {
        const reps = Number(st.reps);
        const weightKg = Number(st.weightKg);
        if (!Number.isFinite(reps) || reps <= 0) continue;
        if (!Number.isFinite(weightKg) || weightKg < 0) continue;
        const entry: PreviousSetEntry = {
          reps: Math.round(reps),
          weightKg,
          isWarmup: Boolean(st.isWarmup),
        };
        if (entry.isWarmup) {
          bucket.warmups.push(entry);
        } else {
          bucket.working.push(entry);
        }
      }
    }

    const sessionDate = (session.date || '').slice(0, 10);
    for (const [key, bucket] of groupedInSession.entries()) {
      if (bucket.warmups.length === 0 && bucket.working.length === 0) continue;
      if (!index.has(key)) {
        index.set(key, {
          sessionId: session.id,
          date: sessionDate,
          warmups: bucket.warmups,
          working: bucket.working,
        });
      }
    }
  }

  return index;
}

/**
 * Resolves the previous set matching the (exIdx, setIdx) position in the active draft.
 * Combines repeated occurrences of the same exercise in display order and matches
 * warm-ups against warm-ups and working sets against working sets by position.
 */
export function getPreviousSetForDraftPosition(
  index: PreviousPerformanceIndex,
  exercises: readonly Pick<DraftExercise, 'name' | 'sets'>[],
  exIdx: number,
  setIdx: number
): PreviousSetEntry | null {
  const targetEx = exercises[exIdx];
  if (!targetEx) return null;
  const targetSet = targetEx.sets[setIdx];
  if (!targetSet) return null;

  const key = normalizeExerciseName(targetEx.name || '');
  if (!key) return null;
  const history = index.get(key);
  if (!history) return null;

  const isWarmup = Boolean(targetSet.isWarmup);
  let position = 0;

  for (let i = 0; i <= exIdx; i++) {
    const ex = exercises[i];
    if (normalizeExerciseName(ex.name || '') !== key) continue;
    const limit = i === exIdx ? setIdx : ex.sets.length;
    for (let j = 0; j < limit; j++) {
      if (Boolean(ex.sets[j]?.isWarmup) === isWarmup) {
        position++;
      }
    }
  }

  const list = isWarmup ? history.warmups : history.working;
  return list[position] ?? null;
}

/**
 * Formats a previous set for display. Preserves 0 kg loads; uses an em-dash for missing comparisons.
 */
export function formatPreviousSetLabel(entry: PreviousSetEntry | null): string {
  if (!entry) return '—';
  return `${entry.weightKg} kg × ${entry.reps}`;
}
