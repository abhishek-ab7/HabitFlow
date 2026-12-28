'use client';

import { AlertTriangle, Check, CheckCircle2, Clock, Dumbbell, Flame, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useGymWorkoutController } from './gym/useGymWorkoutController';
import {
  ExerciseSearchPicker,
  RestTimerBar,
  WorkoutExerciseCard,
} from './gym/WorkoutExerciseCard';
import { WorkoutHistoryList } from './gym/WorkoutHistoryList';
import {
  WorkoutTemplateConflictsBanner,
  WorkoutTemplatesSection,
} from './gym/WorkoutTemplatesSection';
import { WorkoutTemplateEditorModal } from './gym/WorkoutTemplateEditorModal';
import { GymConfirmDialog } from './gym/GymConfirmDialog';

interface GymWorkoutTabProps {
  selectedDate: string;
  userId: string;
}

export function GymWorkoutTab({ selectedDate, userId }: GymWorkoutTabProps) {
  const g = useGymWorkoutController({ selectedDate, userId });

  return (
    <div className="space-y-5">
      <WorkoutTemplateConflictsBanner
        conflicts={g.workoutTemplateConflicts}
        dismissedIds={g.dismissedConflictIds}
        onDismiss={g.dismissConflict}
        onSaveAsCopy={g.handleSaveConflictCopy}
        onRequestDiscard={g.requestDiscardConflict}
        onRequestDeleteUpdated={g.requestDeleteUpdatedConflict}
      />

      {g.activeDraft && g.draftRecoveryPromptVisible && (
        <div
          role="region"
          aria-label="Unfinished workout recovery"
          className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <RotateCcw className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Resume unfinished workout: {g.activeDraft.title || 'Workout'}
              </p>
              <p className="text-xs text-muted-foreground">
                {g.activeDraft.date} · {g.setCounts.completedSets}/{g.setCounts.totalSets} sets completed
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={g.handleResumeDraft}>
              Resume
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={g.requestDiscardDraft}>
              Discard
            </Button>
          </div>
        </div>
      )}

      {g.draftSaveStatus === 'stale' && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs text-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{g.draftSaveError || 'A newer workout draft was saved in another tab.'}</span>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={g.handleReloadStaleDraft} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Reload latest draft
          </Button>
        </div>
      )}

      {g.draftSaveStatus === 'error' && (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Unsaved changes: {g.draftSaveError || 'Could not persist draft locally.'}</span>
          </div>
          <Button type="button" size="sm" variant="destructive" onClick={g.handleRetrySaveDraft} className="gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Retry
          </Button>
        </div>
      )}

      <form
        onSubmit={g.handleSaveWorkout}
        className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Dumbbell className="h-4 w-4 text-emerald-500" />
              Log Gym / Training Session ({g.workoutDate})
            </h3>
            <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
              <span>Split presets, previous sets, completion checkboxes &amp; rest timer</span>
              {g.activeDraft && g.draftSaveStatus === 'saving' && (
                <span className="inline-flex items-center gap-1 text-muted-foreground font-medium">
                  · Saving draft…
                </span>
              )}
              {g.activeDraft && g.draftSaveStatus === 'saved' && (
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-3 w-3" /> Saved locally
                </span>
              )}
            </p>
          </div>
          <RestTimerBar
            onStartRest={(secs) =>
              g.handleStartRest({
                seconds: secs,
                exerciseName: g.exercises[g.exercises.length - 1]?.name,
              })
            }
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {g.splitPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => g.handleSelectSplit(preset)}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all',
                g.selectedPresetId === preset.id
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'bg-background border-border text-muted-foreground hover:text-foreground hover:bg-muted/50'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 space-y-1">
            <label htmlFor="gym-session-title" className="text-xs font-medium text-muted-foreground">
              Session Title
            </label>
            <Input
              id="gym-session-title"
              value={g.title}
              onChange={(e) => g.setTitle(e.target.value)}
              placeholder="e.g. Push Day — Chest & Shoulders"
              required
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <label
              htmlFor="gym-session-duration"
              className="text-xs font-medium text-muted-foreground flex items-center gap-1"
            >
              <Clock className="h-3 w-3" /> Duration (min)
            </label>
            <Input
              id="gym-session-duration"
              type="text"
              inputMode="numeric"
              value={g.durationInput}
              onChange={(e) => g.setDurationInput(e.target.value)}
            />
          </div>
          <div className="sm:col-span-3 space-y-1">
            <label
              htmlFor="gym-session-rpe"
              className="text-xs font-medium text-muted-foreground flex items-center gap-1"
            >
              <Flame className="h-3 w-3 text-amber-500" /> Effort (RPE 1-10)
            </label>
            <Input
              id="gym-session-rpe"
              type="text"
              inputMode="numeric"
              value={g.rpeInput}
              onChange={(e) => g.setRpeInput(e.target.value)}
            />
          </div>
        </div>

        <ExerciseSearchPicker
          query={g.exerciseQuery}
          showSuggestions={g.showSuggestions}
          suggestions={g.suggestions}
          onFocus={() => g.setShowSuggestions(true)}
          onQueryChange={(q) => {
            g.setExerciseQuery(q);
            g.setShowSuggestions(true);
          }}
          onAddExercise={g.handleAddExercise}
        />

        {g.exercises.length > 0 && (
          <div className="space-y-3">
            {g.exercises.map((ex, exIdx) => (
              <WorkoutExerciseCard
                key={ex.id}
                ex={ex}
                exIdx={exIdx}
                hint={g.overloadHintsByExercise.get(ex.name)}
                previousSets={g.previousSetsByExercise[exIdx] ?? []}
                invalidSetErrors={g.invalidSetErrors}
                registerControlRef={g.registerRowControlRef}
                onApplyOverload={g.handleApplyOverloadTarget}
                onStartRest={g.handleStartRest}
                onRemoveExercise={g.handleRemoveExercise}
                onUpdateSet={g.handleUpdateSet}
                onToggleCompleted={g.handleToggleCompleted}
                onAddSet={g.handleAddSet}
                onRemoveSet={g.handleRemoveSet}
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
          <div className="flex-1 min-w-[200px]">
            <Input
              value={g.notes}
              onChange={(e) => g.setNotes(e.target.value)}
              placeholder="Optional session notes (pump, PRs, joints)..."
              className="h-9 text-xs"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {g.setCounts.totalSets > 0 && (
              <span className="text-xs font-mono text-muted-foreground">
                {g.setCounts.completedSets}/{g.setCounts.totalSets} done
              </span>
            )}
            {g.totalVolumeKg > 0 && (
              <span className="text-xs font-mono text-muted-foreground">
                Vol: <strong className="text-foreground">{Math.round(g.totalVolumeKg).toLocaleString()} kg</strong>
              </span>
            )}
            {g.activeDraft && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={g.requestDiscardDraft}
                className="text-muted-foreground hover:text-destructive gap-1"
              >
                <Trash2 className="h-3.5 w-3.5" /> Discard
              </Button>
            )}
            <Button type="submit" disabled={g.isSaving || g.draftSaveStatus === 'stale'} className="gap-1.5">
              <Check className="h-4 w-4" />
              {g.isSaving ? 'Saving...' : 'Finish & Save'}
            </Button>
          </div>
        </div>
      </form>

      <WorkoutTemplatesSection
        templates={g.activeTemplates}
        onCreateNew={g.openNewTemplateEditor}
        onStartTemplate={g.handleStartTemplate}
        onEditTemplate={g.openEditTemplateEditor}
        onRequestDeleteTemplate={g.requestDeleteTemplate}
      />

      <WorkoutHistoryList
        activeSessions={g.activeSessions}
        expandedSessionId={g.expandedSessionId}
        onToggleExpand={(id) => g.setExpandedSessionId(g.expandedSessionId === id ? null : id)}
        onRepeat={g.handleRepeatSession}
        onSaveAsTemplate={g.openSaveFromHistoryEditor}
        onDelete={g.deleteWorkoutSession}
      />

      <WorkoutTemplateEditorModal
        open={g.templateEditorOpen}
        title={g.templateEditorTitle}
        initialValue={g.templateInitialValue}
        onOpenChange={g.setTemplateEditorOpen}
        onSave={g.handleSaveTemplate}
      />

      {g.confirmDialog && (
        <GymConfirmDialog
          open={true}
          title={g.confirmDialog.title}
          description={g.confirmDialog.description}
          cancelLabel={g.confirmDialog.cancelLabel}
          confirmLabel={g.confirmDialog.confirmLabel}
          confirmVariant={g.confirmDialog.confirmVariant}
          onCancel={g.confirmDialog.onCancel}
          onConfirm={g.confirmDialog.onConfirm}
        />
      )}
    </div>
  );
}
