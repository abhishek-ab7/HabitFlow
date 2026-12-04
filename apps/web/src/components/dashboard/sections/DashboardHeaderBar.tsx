'use client';

import React from 'react';
import { AudioWaveform, Flame, Shield, Sparkles } from 'lucide-react';
import { MoodCheckIn } from '@/components/dashboard/MoodCheckIn';
import { Button } from '@/components/ui/button';

export type WorkspaceLens = 'all' | 'habits' | 'fitness' | 'finance';

export function DashboardEmptyState(params: {
  onLoadDemo: () => Promise<void>;
  onStartFresh: () => void;
}) {
  const { onLoadDemo, onStartFresh } = params;
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4">
      <h2 className="text-sm font-semibold">Set up your first habit</h2>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => void onLoadDemo()}>Load demo data</Button>
        <Button type="button" size="sm" onClick={onStartFresh}>Start fresh</Button>
      </div>
    </section>
  );
}

export function DashboardHeaderBar({
  greeting, firstName, todayDisplay, currentMaxStreak, streakShield, onOpenCapture, onOpenLiveVoice,
}: {
  greeting: string;
  firstName?: string;
  todayDisplay: string;
  currentMaxStreak: number;
  streakShield: number;
  onOpenCapture: () => void;
  onOpenLiveVoice: () => void;
}) {
  return (
    <header className="tour-hero-section flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Today</h1>
        <p className="mt-1.5 break-words text-sm text-muted-foreground">
          {todayDisplay}<span aria-hidden="true"> · </span>{greeting}{firstName ? `, ${firstName}` : ''}
        </p>
        {(currentMaxStreak > 0 || streakShield > 0) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-muted-foreground">
            {currentMaxStreak > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Flame className="size-4 text-warning" aria-hidden="true" /> {currentMaxStreak}-day streak
              </span>
            )}
            {streakShield > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Shield className="size-4 text-info" aria-hidden="true" /> {streakShield} {streakShield === 1 ? 'shield' : 'shields'}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={onOpenCapture} className="min-h-11">
          <Sparkles aria-hidden="true" /> Quick capture
        </Button>
        <Button type="button" variant="outline" onClick={onOpenLiveVoice} className="min-h-11">
          <AudioWaveform aria-hidden="true" /> Live voice
        </Button>
      </div>
    </header>
  );
}

export function DashboardOverviewControls({ isFinanceEnabled, isFitnessEnabled, workspaceLens, onSelectLens }: {
  isFinanceEnabled: boolean;
  isFitnessEnabled: boolean;
  workspaceLens: WorkspaceLens;
  onSelectLens: (lens: WorkspaceLens) => void;
}) {
  const lenses: { id: WorkspaceLens; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'habits', label: 'Habits' },
    ...(isFitnessEnabled ? [{ id: 'fitness' as const, label: 'Fitness' }] : []),
    ...(isFinanceEnabled ? [{ id: 'finance' as const, label: 'Finance' }] : []),
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {(isFinanceEnabled || isFitnessEnabled) && (
        <div role="group" aria-label="Overview filter" className="flex flex-wrap gap-1">
          {lenses.map(({ id, label }) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={workspaceLens === id ? 'secondary' : 'ghost'}
              aria-pressed={workspaceLens === id}
              onClick={() => onSelectLens(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
      <MoodCheckIn compact />
    </div>
  );
}
