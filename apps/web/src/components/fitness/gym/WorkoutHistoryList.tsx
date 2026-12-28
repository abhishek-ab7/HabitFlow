'use client';

import { useState } from 'react';
import { BookmarkPlus, ChevronDown, ChevronUp, Dumbbell, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  buildSessionSubtitle,
  computeSessionVolume,
  isSessionEligibleForHistoryActions,
} from '@/lib/fitness/gym-workout-helpers';
import type { WorkoutSession } from '@/lib/types';

const PAGE_SIZE = 20;

function WorkoutSessionRow({
  session,
  isExpanded,
  onToggleExpand,
  onRepeat,
  onSaveAsTemplate,
  onDelete,
}: {
  session: WorkoutSession;
  isExpanded: boolean;
  onToggleExpand: (id: string) => void;
  onRepeat: (session: WorkoutSession) => void;
  onSaveAsTemplate: (session: WorkoutSession) => void;
  onDelete: (id: string) => void;
}) {
  const vol = computeSessionVolume(session);
  const eligible = isSessionEligibleForHistoryActions(session);

  return (
    <div className="py-3 first:pt-0 last:pb-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onToggleExpand(session.id)}
          className="flex-1 text-left flex items-center justify-between gap-2 min-w-0"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-foreground truncate">{session.title}</p>
              <Badge variant="outline" className="text-[10px] capitalize">
                {session.workoutType.replace('_', ' ')}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">{buildSessionSubtitle(session, vol)}</p>
          </div>
          {session.exercises.length > 0 &&
            (isExpanded ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
            ))}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {eligible && (
            <>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => onRepeat(session)}
                aria-label={`Repeat ${session.title}`}
              >
                <RotateCcw className="h-3 w-3" /> Repeat
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs gap-1"
                onClick={() => onSaveAsTemplate(session)}
                aria-label={`Save ${session.title} as template`}
              >
                <BookmarkPlus className="h-3 w-3" /> Save as Template
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive shrink-0 h-7 w-7 p-0"
            onClick={() => onDelete(session.id)}
            aria-label={`Delete ${session.title}`}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {isExpanded && session.exercises.length > 0 && (
        <div className="rounded-xl bg-muted/30 p-3 space-y-2 text-xs">
          {session.exercises.map((ex, i) => (
            <div key={`${ex.name}-${i}`} className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-foreground">{ex.name}</span>
              <span className="font-mono text-muted-foreground">
                {ex.sets
                  .map((st) =>
                    st.weightKg > 0
                      ? `${st.weightKg}kg×${st.reps}${st.isWarmup ? '(W)' : ''}`
                      : `0kg×${st.reps}${st.isWarmup ? '(W)' : ''}`
                  )
                  .join(' · ')}
              </span>
            </div>
          ))}
          {session.notes && (
            <p className="text-muted-foreground pt-1 border-t border-border/50">Notes: {session.notes}</p>
          )}
        </div>
      )}
    </div>
  );
}

export function WorkoutHistoryList({
  activeSessions,
  expandedSessionId,
  onToggleExpand,
  onRepeat,
  onSaveAsTemplate,
  onDelete,
}: {
  activeSessions: WorkoutSession[];
  expandedSessionId: string | null;
  onToggleExpand: (id: string) => void;
  onRepeat: (session: WorkoutSession) => void;
  onSaveAsTemplate: (session: WorkoutSession) => void;
  onDelete: (id: string) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const visibleSessions = activeSessions.slice(0, visibleCount);
  const remaining = Math.max(0, activeSessions.length - visibleSessions.length);

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-foreground">
          Recent Workout History ({activeSessions.length})
        </h3>
        <p className="text-xs text-muted-foreground">
          Tap a session to inspect sets, repeat in one click, or save as a reusable template
        </p>
      </div>

      {activeSessions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 py-10 px-4 text-center">
          <Dumbbell className="h-7 w-7 text-muted-foreground mx-auto mb-2 opacity-60" />
          <p className="text-sm font-medium text-foreground">No workouts logged yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Pick a split preset above or use 10s Capture: &quot;push workout 45m&quot;
          </p>
        </div>
      ) : (
        <>
          <div className="divide-y divide-border/60">
            {visibleSessions.map((session) => (
              <WorkoutSessionRow
                key={session.id}
                session={session}
                isExpanded={expandedSessionId === session.id}
                onToggleExpand={onToggleExpand}
                onRepeat={onRepeat}
                onSaveAsTemplate={onSaveAsTemplate}
                onDelete={onDelete}
              />
            ))}
          </div>

          {remaining > 0 && (
            <div className="pt-2 flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                Show more ({remaining} older)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
