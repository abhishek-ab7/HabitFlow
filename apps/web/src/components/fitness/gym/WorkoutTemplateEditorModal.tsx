'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Search, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  searchExerciseLibrary,
  type ExerciseLibraryEntry,
} from '@/lib/fitness/exercise-library';
import { cn } from '@/lib/utils';
import type { WorkoutTemplateFormData, WorkoutType } from '@/lib/types';

const TEMPLATE_WORKOUT_TYPES: Array<{ id: WorkoutType; label: string }> = [
  { id: 'push', label: 'Push' },
  { id: 'pull', label: 'Pull' },
  { id: 'legs', label: 'Legs' },
  { id: 'upper', label: 'Upper' },
  { id: 'lower', label: 'Lower' },
  { id: 'full_body', label: 'Full Body' },
  { id: 'cardio', label: 'Cardio' },
  { id: 'strength', label: 'Strength' },
];

interface EditableSet {
  id: string;
  weightInput: string;
  repsInput: string;
  isWarmup: boolean;
}

interface EditableExercise {
  id: string;
  name: string;
  notes: string;
  sets: EditableSet[];
}

function parseOptionalWeight(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseOptionalReps(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function WorkoutTemplateEditorModal({
  open,
  title,
  initialValue,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  title: string;
  initialValue: WorkoutTemplateFormData | null;
  onOpenChange: (open: boolean) => void;
  onSave: (data: WorkoutTemplateFormData) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [workoutType, setWorkoutType] = useState<WorkoutType>('push');
  const [notes, setNotes] = useState('');
  const [exercises, setExercises] = useState<EditableExercise[]>([]);
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setExerciseQuery('');
    if (initialValue) {
      setName(initialValue.name);
      setWorkoutType(initialValue.workoutType || 'strength');
      setNotes(initialValue.notes ?? '');
      setExercises(
        (initialValue.exercises ?? []).map((ex) => ({
          id: crypto.randomUUID(),
          name: ex.name,
          notes: ex.notes ?? '',
          sets: (ex.sets ?? []).map((st) => ({
            id: crypto.randomUUID(),
            weightInput: st.weightKg === null || st.weightKg === undefined ? '' : String(st.weightKg),
            repsInput: st.reps === null || st.reps === undefined ? '' : String(st.reps),
            isWarmup: Boolean(st.isWarmup),
          })),
        }))
      );
    } else {
      setName('');
      setWorkoutType('push');
      setNotes('');
      setExercises([]);
    }
  }, [open, initialValue]);

  const suggestions = searchExerciseLibrary(exerciseQuery, workoutType).slice(0, 6);

  const handleAddExercise = (entryOrName: ExerciseLibraryEntry | string) => {
    const isCustom = typeof entryOrName === 'string';
    const exName = isCustom ? entryOrName.trim() : entryOrName.name;
    if (!exName) return;
    const defaultSets = isCustom ? 3 : Math.max(1, entryOrName.defaultSets);
    const defaultReps = isCustom ? 10 : entryOrName.defaultReps;
    const defaultWeight = isCustom ? '' : entryOrName.defaultWeightKg > 0 ? String(entryOrName.defaultWeightKg) : '';

    setExercises((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: exName,
        notes: '',
        sets: Array.from({ length: defaultSets }, () => ({
          id: crypto.randomUUID(),
          weightInput: defaultWeight,
          repsInput: String(defaultReps),
          isWarmup: false,
        })),
      },
    ]);
    setExerciseQuery('');
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        workoutType,
        notes: notes.trim() || null,
        exercises: exercises.map((ex) => ({
          name: ex.name.trim(),
          ...(ex.notes.trim() ? { notes: ex.notes.trim() } : {}),
          sets: ex.sets.map((st) => ({
            weightKg: parseOptionalWeight(st.weightInput),
            reps: parseOptionalReps(st.repsInput),
            isWarmup: st.isWarmup,
          })),
        })),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[620px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 space-y-1">
              <label htmlFor="tpl-name-input" className="text-xs font-medium text-muted-foreground">
                Routine Name
              </label>
              <Input
                id="tpl-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Push Day"
                required
              />
            </div>
            <div className="sm:col-span-5 space-y-1">
              <label htmlFor="tpl-type-select" className="text-xs font-medium text-muted-foreground">
                Workout Type
              </label>
              <select
                id="tpl-type-select"
                value={workoutType}
                onChange={(e) => setWorkoutType(e.target.value as WorkoutType)}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs"
              >
                {TEMPLATE_WORKOUT_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="tpl-notes-input" className="text-xs font-medium text-muted-foreground">
              Routine Notes (optional)
            </label>
            <Input
              id="tpl-notes-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Tempo, cues, rest targets..."
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-border/60">
            <label htmlFor="tpl-exercise-search" className="text-xs font-semibold text-foreground block">
              Add Exercises
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="tpl-exercise-search"
                  value={exerciseQuery}
                  onChange={(e) => setExerciseQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && exerciseQuery.trim()) {
                      e.preventDefault();
                      handleAddExercise(exerciseQuery);
                    }
                  }}
                  placeholder="Search or enter custom exercise..."
                  className="pl-8 h-9 text-xs"
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!exerciseQuery.trim()}
                onClick={() => handleAddExercise(exerciseQuery)}
              >
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map((entry) => (
                <button
                  key={entry.name}
                  type="button"
                  onClick={() => handleAddExercise(entry)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border bg-muted/40 hover:bg-muted text-[11px] text-foreground"
                >
                  <Plus className="h-3 w-3 text-emerald-500" />
                  {entry.name}
                </button>
              ))}
            </div>
          </div>

          {exercises.length > 0 && (
            <div className="space-y-3">
              {exercises.map((ex, exIdx) => (
                <div key={ex.id} className="rounded-xl border border-border bg-muted/20 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground">
                      {exIdx + 1}. {ex.name}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={exIdx === 0}
                        onClick={() => moveExercise(exIdx, -1)}
                        aria-label={`Move ${ex.name} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={exIdx === exercises.length - 1}
                        onClick={() => moveExercise(exIdx, 1)}
                        aria-label={`Move ${ex.name} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => setExercises((p) => p.filter((_, i) => i !== exIdx))}
                        aria-label={`Remove ${ex.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <Input
                    value={ex.notes}
                    onChange={(e) =>
                      setExercises((p) =>
                        p.map((item, i) => (i === exIdx ? { ...item, notes: e.target.value } : item))
                      )
                    }
                    placeholder="Exercise notes (optional)"
                    className="h-8 text-xs"
                  />

                  <div className="space-y-1.5">
                    <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold uppercase text-muted-foreground px-1">
                      <span className="col-span-2">Set</span>
                      <span className="col-span-4">Target kg (opt)</span>
                      <span className="col-span-4">Target reps (opt)</span>
                      <span className="col-span-2 text-right">Act</span>
                    </div>
                    {ex.sets.map((st, setIdx) => (
                      <div key={st.id} className="grid grid-cols-12 gap-2 items-center">
                        <button
                          type="button"
                          onClick={() =>
                            setExercises((p) =>
                              p.map((item, i) =>
                                i !== exIdx
                                  ? item
                                  : {
                                      ...item,
                                      sets: item.sets.map((s, j) =>
                                        j === setIdx ? { ...s, isWarmup: !s.isWarmup } : s
                                      ),
                                    }
                              )
                            )
                          }
                          aria-label={`Toggle warm-up for ${ex.name} set ${setIdx + 1}`}
                          className={cn(
                            'col-span-2 h-8 rounded-lg text-xs font-mono font-bold border',
                            st.isWarmup
                              ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400'
                              : 'bg-background border-border text-foreground'
                          )}
                        >
                          {st.isWarmup ? 'W' : `#${setIdx + 1}`}
                        </button>
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={st.weightInput}
                          placeholder="Blank / 0"
                          aria-label={`${ex.name} set ${setIdx + 1} target weight kg`}
                          onChange={(e) =>
                            setExercises((p) =>
                              p.map((item, i) =>
                                i !== exIdx
                                  ? item
                                  : {
                                      ...item,
                                      sets: item.sets.map((s, j) =>
                                        j === setIdx ? { ...s, weightInput: e.target.value } : s
                                      ),
                                    }
                              )
                            )
                          }
                          className="col-span-4 h-8 text-xs font-mono"
                        />
                        <Input
                          type="text"
                          inputMode="numeric"
                          value={st.repsInput}
                          placeholder="Blank"
                          aria-label={`${ex.name} set ${setIdx + 1} target reps`}
                          onChange={(e) =>
                            setExercises((p) =>
                              p.map((item, i) =>
                                i !== exIdx
                                  ? item
                                  : {
                                      ...item,
                                      sets: item.sets.map((s, j) =>
                                        j === setIdx ? { ...s, repsInput: e.target.value } : s
                                      ),
                                    }
                              )
                            )
                          }
                          className="col-span-4 h-8 text-xs font-mono"
                        />
                        <div className="col-span-2 flex justify-end">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={ex.sets.length <= 1}
                            onClick={() =>
                              setExercises((p) =>
                                p.map((item, i) =>
                                  i === exIdx
                                    ? { ...item, sets: item.sets.filter((_, j) => j !== setIdx) }
                                    : item
                                )
                              )
                            }
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            aria-label={`Remove set ${setIdx + 1}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs gap-1 text-primary"
                    onClick={() =>
                      setExercises((p) =>
                        p.map((item, i) => {
                          if (i !== exIdx) return item;
                          const last = item.sets[item.sets.length - 1];
                          return {
                            ...item,
                            sets: [
                              ...item.sets,
                              {
                                id: crypto.randomUUID(),
                                weightInput: last?.weightInput ?? '',
                                repsInput: last?.repsInput ?? '10',
                                isWarmup: false,
                              },
                            ],
                          };
                        })
                      )
                    }
                  >
                    <Plus className="h-3 w-3" /> Add Set
                  </Button>
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || saving}>
              {saving ? 'Saving...' : 'Save Template'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
