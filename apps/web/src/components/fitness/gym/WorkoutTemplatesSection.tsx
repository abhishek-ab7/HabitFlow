'use client';

import React from 'react';
import { AlertTriangle, Copy, Edit3, LayoutTemplate, Play, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { WorkoutTemplate, WorkoutTemplateConflictRecord } from '@/lib/types';

export function WorkoutTemplateConflictsBanner({
  conflicts,
  dismissedIds,
  onDismiss,
  onSaveAsCopy,
  onRequestDiscard,
  onRequestDeleteUpdated,
}: {
  conflicts: WorkoutTemplateConflictRecord[];
  dismissedIds: Set<string>;
  onDismiss: (templateId: string) => void;
  onSaveAsCopy: (templateId: string) => void;
  onRequestDiscard: (conflict: WorkoutTemplateConflictRecord) => void;
  onRequestDeleteUpdated: (conflict: WorkoutTemplateConflictRecord) => void;
}) {
  const visible = conflicts.filter((c) => !dismissedIds.has(c.templateId));
  if (visible.length === 0) return null;

  return (
    <div className="space-y-2.5" role="region" aria-label="Template sync conflicts">
      {visible.map((conflict) => {
        const isDeleteConflict = conflict.kind === 'delete_conflict';
        const isRemoteDeleted = conflict.kind === 'remote_deleted';
        const description = isDeleteConflict
          ? `"${conflict.serverSnapshot?.name || conflict.localSnapshot.name}" was edited on another device while you deleted it offline. The updated routine was kept.`
          : isRemoteDeleted
            ? `"${conflict.localSnapshot.name}" was deleted on another device while you edited it offline.`
            : `"${conflict.localSnapshot.name}" changed on another device while you edited it offline. The first synced version was kept, and your edits are preserved here.`;

        return (
          <div
            key={conflict.id}
            role="alert"
            className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-foreground">
                    Template sync conflict
                  </p>
                  <p className="text-xs text-muted-foreground">{description}</p>
                </div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                onClick={() => onDismiss(conflict.templateId)}
                aria-label="Dismiss conflict prompt for now"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isDeleteConflict ? (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onRequestDiscard(conflict)}
                  >
                    Keep updated routine
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={() => onRequestDeleteUpdated(conflict)}
                    className="gap-1.5"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete routine
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onSaveAsCopy(conflict.templateId)}
                    className="gap-1.5"
                  >
                    <Copy className="h-3.5 w-3.5" /> Save as copy
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onRequestDiscard(conflict)}
                  >
                    Discard changes
                  </Button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WorkoutTemplatesSection({
  templates,
  onCreateNew,
  onStartTemplate,
  onEditTemplate,
  onRequestDeleteTemplate,
}: {
  templates: WorkoutTemplate[];
  onCreateNew: () => void;
  onStartTemplate: (template: WorkoutTemplate) => void;
  onEditTemplate: (template: WorkoutTemplate) => void;
  onRequestDeleteTemplate: (template: WorkoutTemplate) => void;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-primary" />
            Workout Templates ({templates.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            Saved routines sync across Android and web and work offline once synced
          </p>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onCreateNew} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> New Template
        </Button>
      </div>

      {templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 py-6 px-4 text-center">
          <p className="text-xs font-medium text-foreground">No workout templates yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Create Push, Pull, or Legs routines or save any completed workout from history below.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {templates.map((tpl) => {
            const totalSets = tpl.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
            return (
              <div
                key={tpl.id}
                className="rounded-xl border border-border bg-background p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground truncate">{tpl.name}</span>
                    <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                      {tpl.workoutType.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {tpl.exercises.length} exercises · {totalSets} sets
                  </p>
                  {tpl.notes && (
                    <p className="text-[11px] text-muted-foreground line-clamp-1">{tpl.notes}</p>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onStartTemplate(tpl)}
                    className="h-7 text-xs gap-1"
                    aria-label={`Start ${tpl.name}`}
                  >
                    <Play className="h-3 w-3" /> Start
                  </Button>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => onEditTemplate(tpl)}
                      aria-label={`Edit ${tpl.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => onRequestDeleteTemplate(tpl)}
                      aria-label={`Delete ${tpl.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
