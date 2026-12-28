'use client';

import { Plus, Search, Sparkles, Timer, Trash2, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { usePomodoroStore } from '@/lib/stores/pomodoro-store';
import type { getProgressiveOverloadHint } from '@/lib/fitness/shared-analytics';
import type { ExerciseLibraryEntry } from '@/lib/fitness/exercise-library';
import {
  formatPreviousSetLabel,
  type OverloadTargetArgs,
  type RemoveSetArgs,
  type StartRestArgs,
} from '@/lib/fitness/gym-workout-helpers';
import { cn } from '@/lib/utils';
import type { DraftExercise, DraftSet, PreviousSetEntry } from '@/lib/types';

export interface DraftSetPatch {
  weightInput?: string;
  repsInput?: string;
  isWarmup?: boolean;
}

function WorkoutSetRow({
  exerciseName,
  st,
  exIdx,
  setIdx,
  previous,
  canRemove,
  errorMessage,
  registerControlRef,
  onUpdateSet,
  onToggleCompleted,
  onRemoveSet,
}: {
  exerciseName: string;
  st: DraftSet;
  exIdx: number;
  setIdx: number;
  previous: PreviousSetEntry | null;
  canRemove: boolean;
  errorMessage?: string | null;
  registerControlRef?: (setId: string, el: HTMLElement | null) => void;
  onUpdateSet: (args: { exIdx: number; setIdx: number; patch: DraftSetPatch }) => void;
  onToggleCompleted: (args: { exIdx: number; setIdx: number }) => void;
  onRemoveSet: (args: RemoveSetArgs) => void;
}) {
  const prevLabel = formatPreviousSetLabel(previous);
  const setKindLabel = st.isWarmup ? 'warm-up' : 'working';
  const errorId = errorMessage ? `set-err-${st.id}` : undefined;
  const checkboxId = `set-done-${st.id}`;

  return (
    <div
      className={cn(
        'rounded-lg border px-2 py-1.5 transition-colors space-y-1',
        st.completed
          ? 'bg-emerald-500/10 border-emerald-500/30'
          : 'bg-background border-transparent',
        errorMessage && 'border-destructive bg-destructive/5'
      )}
    >
      <div className="grid grid-cols-12 gap-2 items-center">
        <button
          type="button"
          onClick={() => onUpdateSet({ exIdx, setIdx, patch: { isWarmup: !st.isWarmup } })}
          aria-label={`Toggle warm-up for ${exerciseName} set ${setIdx + 1}`}
          aria-pressed={st.isWarmup}
          className={cn(
            'col-span-2 sm:col-span-1 h-8 rounded-lg text-xs font-mono font-bold border transition-colors',
            st.isWarmup
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400'
              : 'bg-muted/40 border-border text-foreground'
          )}
        >
          {st.isWarmup ? 'W' : `#${setIdx + 1}`}
        </button>

        <div
          className="col-span-8 sm:col-span-3 text-xs font-mono text-muted-foreground truncate"
          title={`Previous: ${prevLabel}`}
        >
          <span className="sm:hidden text-[10px] uppercase mr-1">Prev:</span>
          <span>{prevLabel}</span>
        </div>

        <div className="col-span-2 sm:hidden flex justify-end">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={!canRemove}
            onClick={() => onRemoveSet({ exIdx, setIdx })}
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            aria-label={`Remove ${exerciseName} set ${setIdx + 1}`}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>

        <Input
          ref={(el) => registerControlRef?.(st.id, el)}
          type="text"
          inputMode="decimal"
          aria-label={`${exerciseName} set ${setIdx + 1} weight kg`}
          aria-invalid={errorMessage ? true : undefined}
          aria-describedby={errorId}
          placeholder="kg"
          value={st.weightInput}
          onChange={(e) => onUpdateSet({ exIdx, setIdx, patch: { weightInput: e.target.value } })}
          className="col-span-5 sm:col-span-3 h-8 text-xs font-mono tabular-nums"
        />

        <Input
          type="text"
          inputMode="numeric"
          aria-label={`${exerciseName} set ${setIdx + 1} reps`}
          aria-invalid={errorMessage ? true : undefined}
          aria-describedby={errorId}
          placeholder="reps"
          value={st.repsInput}
          onChange={(e) => onUpdateSet({ exIdx, setIdx, patch: { repsInput: e.target.value } })}
          className="col-span-4 sm:col-span-2 h-8 text-xs font-mono tabular-nums"
        />

        <div className="col-span-3 sm:col-span-2 flex items-center justify-end sm:justify-center">
          <label
            htmlFor={checkboxId}
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -my-2 cursor-pointer"
          >
            <input
              id={checkboxId}
              type="checkbox"
              checked={st.completed}
              onChange={() => onToggleCompleted({ exIdx, setIdx })}
              aria-label={`Mark ${exerciseName} ${setKindLabel} set ${setIdx + 1} completed`}
              aria-describedby={errorId}
              className="h-5 w-5 rounded border-border accent-emerald-600 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            />
          </label>
        </div>

        <div className="hidden sm:flex sm:col-span-1 justify-end">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={!canRemove}
            onClick={() => onRemoveSet({ exIdx, setIdx })}
            className="h-7 w-7 text-muted-foreground hover:text-destructive"
            aria-label={`Remove ${exerciseName} set ${setIdx + 1}`}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {errorMessage && (
        <p id={errorId} role="alert" className="text-[11px] font-medium text-destructive px-1">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

export function WorkoutExerciseCard(props: {
  ex: DraftExercise;
  exIdx: number;
  hint?: ReturnType<typeof getProgressiveOverloadHint>;
  previousSets: Array<PreviousSetEntry | null>;
  invalidSetErrors: ReadonlyMap<string, string>;
  registerControlRef?: (setId: string, el: HTMLElement | null) => void;
  onApplyOverload: (args: OverloadTargetArgs) => void;
  onStartRest: (args: StartRestArgs) => void;
  onRemoveExercise: (exIdx: number) => void;
  onUpdateSet: (args: { exIdx: number; setIdx: number; patch: DraftSetPatch }) => void;
  onToggleCompleted: (args: { exIdx: number; setIdx: number }) => void;
  onAddSet: (exIdx: number) => void;
  onRemoveSet: (args: RemoveSetArgs) => void;
}) {
  const {
    ex,
    exIdx,
    hint,
    previousSets,
    invalidSetErrors,
    registerControlRef,
    onApplyOverload,
    onStartRest,
    onRemoveExercise,
    onUpdateSet,
    onToggleCompleted,
    onAddSet,
    onRemoveSet,
  } = props;
  const completedCount = ex.sets.filter((s) => s.completed).length;

  return (
    <div className="rounded-xl border border-border bg-background p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-foreground">{ex.name}</span>
            <Badge variant="outline" className="text-[10px]">
              {completedCount}/{ex.sets.length} done
            </Badge>
          </div>
          {ex.notes && <p className="text-xs text-muted-foreground italic">{ex.notes}</p>}
          {hint && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2.5 py-1.5">
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              <span className="font-medium">{hint.suggestionText}</span>
              <button
                type="button"
                onClick={() =>
                  onApplyOverload({
                    exIdx,
                    weightKg: hint.recommendedWeightKg,
                    reps: hint.recommendedReps,
                  })
                }
                className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-semibold hover:bg-emerald-700"
              >
                <Sparkles className="h-2.5 w-2.5" /> Apply Target
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          {([60, 90, 120] as const).map((secs) => (
            <button
              key={secs}
              type="button"
              onClick={() => onStartRest({ seconds: secs, exerciseName: ex.name })}
              className="px-2 py-1 rounded-lg border border-border bg-muted/40 hover:border-cyan-500 text-[11px] font-mono font-semibold text-foreground"
              aria-label={`Start ${secs}s rest timer for ${ex.name}`}
            >
              {secs}s
            </button>
          ))}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-7 w-7 text-destructive"
            onClick={() => onRemoveExercise(exIdx)}
            aria-label={`Remove ${ex.name}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-2">
          <span className="col-span-1">Set</span>
          <span className="col-span-3">Previous</span>
          <span className="col-span-3">Weight (kg)</span>
          <span className="col-span-2">Reps</span>
          <span className="col-span-2 text-center">Done</span>
          <span className="col-span-1 text-right">Act</span>
        </div>
        {ex.sets.map((st, setIdx) => (
          <WorkoutSetRow
            key={st.id}
            exerciseName={ex.name}
            st={st}
            exIdx={exIdx}
            setIdx={setIdx}
            previous={previousSets[setIdx] ?? null}
            canRemove={ex.sets.length > 1}
            errorMessage={invalidSetErrors.get(st.id) ?? null}
            registerControlRef={registerControlRef}
            onUpdateSet={onUpdateSet}
            onToggleCompleted={onToggleCompleted}
            onRemoveSet={onRemoveSet}
          />
        ))}
      </div>

      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => onAddSet(exIdx)}
        className="h-7 text-xs gap-1 text-primary"
      >
        <Plus className="h-3 w-3" /> Add Set
      </Button>
    </div>
  );
}

export function RestTimerBar({ onStartRest }: { onStartRest: (secs: 60 | 90 | 120) => void }) {
  const timerRunning = usePomodoroStore((s) => s.isRunning);
  const timerMode = usePomodoroStore((s) => s.mode);
  const timerLeft = usePomodoroStore((s) => s.timeLeft);

  return (
    <div className="flex items-center gap-1.5 bg-muted/40 border border-border rounded-xl px-2.5 py-1.5">
      <Timer className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
      <span className="text-[11px] font-medium text-muted-foreground mr-1">
        {timerRunning && timerMode === 'gym_rest'
          ? `${Math.floor(timerLeft / 60)}:${String(timerLeft % 60).padStart(2, '0')}`
          : 'Rest:'}
      </span>
      {([60, 90, 120] as const).map((secs) => (
        <button
          key={secs}
          type="button"
          onClick={() => onStartRest(secs)}
          className="px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-background border border-border hover:border-cyan-500/60 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
        >
          {secs}s
        </button>
      ))}
    </div>
  );
}

export function ExerciseSearchPicker({
  query,
  showSuggestions,
  suggestions,
  onQueryChange,
  onFocus,
  onAddExercise,
}: {
  query: string;
  showSuggestions: boolean;
  suggestions: ExerciseLibraryEntry[];
  onQueryChange: (q: string) => void;
  onFocus: () => void;
  onAddExercise: (entry: string | ExerciseLibraryEntry) => void;
}) {
  return (
    <div className="space-y-2 pt-2 border-t border-border/60">
      <label htmlFor="gym-exercise-search" className="text-xs font-semibold text-foreground block">
        Add Exercises (Indian Gym Library + Autocomplete)
      </label>
      <div className="relative flex gap-2">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            id="gym-exercise-search"
            value={query}
            onFocus={onFocus}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && query.trim()) {
                e.preventDefault();
                onAddExercise(query);
              }
            }}
            placeholder="Search exercise (e.g. Incline Dumbbell Press, Squat, Lat Pulldown)..."
            className="pl-8"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={!query.trim()}
          onClick={() => onAddExercise(query)}
          className="shrink-0 gap-1"
        >
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {suggestions.slice(0, showSuggestions ? 8 : 5).map((entry) => (
          <button
            key={entry.name}
            type="button"
            onClick={() => onAddExercise(entry)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-xs text-foreground transition-colors"
          >
            <Plus className="h-3 w-3 text-emerald-500" />
            <span>{entry.name}</span>
            <span className="text-[10px] text-muted-foreground">({entry.muscleGroup})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
