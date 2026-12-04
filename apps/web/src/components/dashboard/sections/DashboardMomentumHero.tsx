'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export interface NextUpHabitItem {
  id: string;
  name: string;
  weekDone: number;
  weekTarget: number;
  restRemaining: number;
}

interface MomentumProps {
  todayScore: { score: number; todayCompleted: number; todayTotal: number; completedTasks: number; totalTasks: number };
  restingOrQuotaMetCount: number;
  isTasksEnabled: boolean;
  monthlyPct: number;
  monthlyTrend: 'up' | 'down' | 'stable';
  isGoalsEnabled: boolean;
  activeGoalsCount: number;
  upcomingDeadlinesCount: number;
  bestStreak: number;
  nextUpHabits: NextUpHabitItem[];
  onCompleteHabit: (item: NextUpHabitItem) => Promise<void>;
  onRestHabit: (item: NextUpHabitItem) => Promise<void>;
}

function TodayProgress({
  todayScore, restingOrQuotaMetCount, isTasksEnabled, monthlyPct, monthlyTrend,
  isGoalsEnabled, activeGoalsCount, upcomingDeadlinesCount, bestStreak,
}: Omit<MomentumProps, 'nextUpHabits' | 'onCompleteHabit' | 'onRestHabit'>) {
  return (
    <div className="border-t border-border pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
      <h3 className="text-sm font-semibold">Daily progress</h3>
      <Progress
        aria-label="Daily progress score"
        className="mt-3 bg-muted"
        indicatorClassName="motion-reduce:transition-none"
        value={todayScore.score}
        max={100}
      />
      <dl className="mt-3 grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5 text-sm tabular-nums">
        <dt className="text-muted-foreground">Habits complete</dt>
        <dd>{todayScore.todayCompleted}/{todayScore.todayTotal}</dd>
        {isTasksEnabled && (
          <>
            <dt className="text-muted-foreground">Tasks complete</dt>
            <dd>{todayScore.completedTasks}/{todayScore.totalTasks}</dd>
          </>
        )}
        <dt className="text-muted-foreground">This month</dt>
        <dd>{monthlyPct}%{monthlyTrend !== 'stable' && <span className="sr-only">, {monthlyTrend === 'up' ? 'trending up' : 'trending down'}</span>}</dd>
        {isGoalsEnabled && (
          <>
            <dt className="text-muted-foreground">Active goals</dt>
            <dd>{activeGoalsCount}{upcomingDeadlinesCount > 0 ? ` (${upcomingDeadlinesCount} due)` : ''}</dd>
          </>
        )}
        {bestStreak > 0 && <>
          <dt className="text-muted-foreground">Best streak</dt>
          <dd>{bestStreak} days</dd>
        </>}
        {restingOrQuotaMetCount > 0 && <>
          <dt className="text-muted-foreground">Rest or quota met</dt>
          <dd>{restingOrQuotaMetCount}</dd>
        </>}
      </dl>
    </div>
  );
}

export function DashboardMomentumHero({ nextUpHabits, onCompleteHabit, onRestHabit, ...progress }: MomentumProps) {
  const [pending, setPending] = useState<string | null>(null);

  async function applyHabitAction(item: NextUpHabitItem, action: (item: NextUpHabitItem) => Promise<void>) {
    if (pending) return;
    setPending(item.id);
    try {
      await action(item);
    } finally {
      setPending(null);
    }
  }

  return (
    <section aria-label="Today's habits and progress" className="surface-card tour-momentum-card grid gap-4 p-4 sm:p-5 md:grid-cols-[minmax(0,2fr)_minmax(12rem,1fr)] md:gap-5">
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-lg font-semibold tracking-tight">Today&apos;s habits</h2>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/habits">All habits <ArrowRight aria-hidden="true" /></Link>
          </Button>
        </div>
        {nextUpHabits.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {nextUpHabits.map((item) => (
              <li key={item.id} className="flex min-w-0 items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium">{item.name}</p>
                  <p className="text-sm tabular-nums text-muted-foreground">{item.weekDone}/{item.weekTarget} this week</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {item.restRemaining > 0 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Rest day for ${item.name}`}
                      disabled={pending !== null}
                      onClick={() => void applyHabitAction(item, onRestHabit)}
                    >
                      <Moon aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label={`Complete ${item.name}`}
                    disabled={pending !== null}
                    onClick={() => void applyHabitAction(item, onCompleteHabit)}
                  >
                    <Check aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-border py-3 text-sm text-muted-foreground">
            {progress.todayScore.todayTotal > 0 ? 'You’ve handled all your scheduled habits for today.' : 'No habits are scheduled for today.'}
          </p>
        )}
      </div>
      <TodayProgress {...progress} />
    </section>
  );
}
