'use client';

import React from 'react';
import { Check, Flame, Sparkles, Wallet } from 'lucide-react';
import type { ColorThemeId, DesignStyleId } from '@/lib/themes';
import { getColorThemeById, getDesignStyleById } from '@/lib/themes';

export function LiveThemePreviewStrip(params: {
  designStyle: DesignStyleId;
  colorTheme: ColorThemeId;
  resolvedTheme: string | undefined;
  reducedEffects: boolean;
}) {
  const styleMeta = getDesignStyleById(params.designStyle);
  const themeMeta = getColorThemeById(params.colorTheme);
  const isDark = params.resolvedTheme === 'dark';

  return (
    <div className="surface-subtle p-3.5 sm:p-4 space-y-3 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-primary/15 text-primary">
            <Sparkles className="w-3 h-3" />
            Live Studio Preview
          </span>
          <span className="text-xs font-medium text-muted-foreground truncate">
            {styleMeta.name} · {themeMeta.name} · {isDark ? 'Dark' : 'Light'}
            {params.reducedEffects ? ' · Reduced Effects' : ''}
          </span>
        </div>
      </div>

      {/* Live Mini-Dashboard Preview inheriting active CSS tokens & material */}
      <div className="rounded-xl border border-border/70 bg-background/80 p-3 space-y-2.5">
        {/* Mini Floating Chrome Bar */}
        <div
          data-surface="chrome"
          className="surface-chrome rounded-full border px-3 py-1.5 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="text-[11px] font-semibold text-foreground tracking-tight">HabitFlow</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-full bg-accent text-accent-foreground text-[10px] font-medium">
              Dashboard
            </span>
            <span className="px-2 py-0.5 rounded-full text-muted-foreground text-[10px]">Habits</span>
          </div>
        </div>

        {/* Mini Cards Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          {/* Mini Habits Hero */}
          <div
            data-surface="hero"
            data-domain="habits"
            className="surface-hero sm:col-span-7 p-3 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="domain-plinth w-5 h-5 flex items-center justify-center shrink-0">
                  <Flame className="w-3 h-3" />
                </span>
                <span className="text-xs font-semibold text-foreground truncate">Daily Momentum</span>
              </div>
              <p className="text-[11px] text-muted-foreground truncate">4 of 5 habits complete · 14d streak</p>
            </div>
            <button
              type="button"
              tabIndex={-1}
              data-slot="button"
              data-variant="default"
              className="shrink-0 px-2.5 py-1 bg-primary text-primary-foreground text-[11px] font-semibold inline-flex items-center gap-1 pointer-events-none"
            >
              <Check className="w-3 h-3" />
              Done
            </button>
          </div>

          {/* Mini Finance Metric */}
          <div
            data-surface="metric"
            data-domain="finance"
            className="surface-metric sm:col-span-5 p-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Wallet className="w-3 h-3 text-primary" />
                <span>Safe / Day</span>
              </div>
              <div className="text-sm font-bold font-mono tabular-nums text-foreground">₹1,840</div>
            </div>
            <span className="domain-badge px-2 py-0.5 text-[10px] font-semibold shrink-0">On Pace</span>
          </div>
        </div>
      </div>
    </div>
  );
}
