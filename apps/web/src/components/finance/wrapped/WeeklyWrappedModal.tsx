'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  Share2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  addDays,
  buildWeeklyWrappedDeck,
  getAvailableWrappedWeeks,
  getIstIsoDate,
  type WeeklyWrappedDeck,
} from '@habitflow/core';
import {
  WeeklyWrappedNarrationOutputSchema,
  type WeeklyWrappedNarrationOutput,
} from '@habitflow/ai-contracts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useFeedback } from '@/hooks/use-feedback';
import { formatINR, useFinanceStore } from '@/lib/stores/finance-store';
import { useFitnessStore } from '@/lib/stores/fitness';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { useGoalStore } from '@/lib/stores/goal-store';
import { useHabitStore } from '@/lib/stores/habit-store';
import { isFitnessModuleEnabled } from '@/lib/workspace-modules';
import { cn } from '@/lib/utils';
import { useFinancePrivacy } from '../shared/FinancePrivacyContext';

interface WeeklyWrappedModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SLIDE_COUNT = 6;
const SLIDE_LABELS = [
  'Weekly Pulse',
  'Top Drivers',
  'Spend Rhythm',
  'Life OS Pulse',
  'Smart Insights',
  'Share Recap',
] as const;

const WRAPPED_AI_CACHE_PREFIX = 'habitflow:wrapped-ai:';

function maskCurrencyInText(text: string, isPrivate: boolean): string {
  if (!isPrivate) return text;
  return text.replace(/(?:₹|INR)\s?[\d,]+(?:\.\d+)?/gi, '₹••••');
}

function fmtAmount(amount: number, isPrivate: boolean): string {
  return isPrivate ? '₹••••' : formatINR(amount);
}

function readCachedNarration(fingerprint: string): WeeklyWrappedNarrationOutput | null {
  try {
    const raw = window.localStorage.getItem(`${WRAPPED_AI_CACHE_PREFIX}${fingerprint}`);
    if (!raw) return null;
    const parsed = WeeklyWrappedNarrationOutputSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeCachedNarration(fingerprint: string, data: WeeklyWrappedNarrationOutput): void {
  try {
    window.localStorage.setItem(`${WRAPPED_AI_CACHE_PREFIX}${fingerprint}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota failures
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function renderWrappedShareCanvas(
  canvas: HTMLCanvasElement,
  params: {
    deck: WeeklyWrappedDeck;
    aiNarration: WeeklyWrappedNarrationOutput | null;
    isPrivate: boolean;
  }
): void {
  const { deck, aiNarration, isPrivate } = params;
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.5, '#0f1d2e');
  grad.addColorStop(1, '#0b2b26');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Subtle decorative glow orbs
  ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
  ctx.beginPath();
  ctx.arc(920, 180, 260, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(99, 102, 241, 0.14)';
  ctx.beginPath();
  ctx.arc(160, 1180, 240, 0, Math.PI * 2);
  ctx.fill();

  // Header
  ctx.fillStyle = '#34d399';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText('HABITFLOW WEEKLY WRAPPED', 84, 110);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(deck.periodLabel, 84, 162);

  // Persona badge pill
  const badge = aiNarration?.badgeTitle || deck.slide5.personaBadge;
  drawRoundedRectPath(ctx, 84, 206, 460, 68, 34);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(badge.slice(0, 28), 116, 250);

  // Main hero metric
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 30px system-ui, -apple-system, sans-serif';
  ctx.fillText('TOTAL WEEKLY SPEND', 84, 360);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 96px system-ui, -apple-system, sans-serif';
  ctx.fillText(fmtAmount(deck.slide6.headlineMetricValue, isPrivate), 84, 468);

  // 3-stat card grid
  const stats = [
    { label: 'NO-SPEND DAYS', value: `${deck.slide3.noSpendDaysCount} / 7` },
    { label: 'TOP CATEGORY', value: deck.slide6.topCategoryName.slice(0, 14) },
    { label: 'SAVINGS RATE', value: `${deck.slide6.savingsRatePct}%` },
  ];

  stats.forEach((stat, idx) => {
    const x = 84 + idx * 312;
    const y = 550;
    drawRoundedRectPath(ctx, x, y, 288, 196, 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 21px system-ui, -apple-system, sans-serif';
    ctx.fillText(stat.label, x + 28, y + 58);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(stat.value, x + 28, y + 128);
  });

  // Life OS strip
  drawRoundedRectPath(ctx, 84, 786, 912, 160, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('LIFE OS PULSE', 116, 836);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  const habitText =
    deck.slide4.habitCompletionRatePct !== null
      ? `Habits ${deck.slide4.habitCompletionRatePct}%`
      : 'Habits —';
  ctx.fillText(
    `Invested ${fmtAmount(deck.slide4.sipInvestedInr, isPrivate)}  ·  Workouts ${deck.slide4.workoutCount}  ·  ${habitText}`,
    116,
    898
  );

  // Takeaway box
  const rawTakeaway =
    aiNarration?.aiTakeaway ||
    deck.slide5.insights[0] ||
    'Consistent tracking builds financial clarity every week.';
  const safeTakeaway = maskCurrencyInText(rawTakeaway, isPrivate);
  drawRoundedRectPath(ctx, 84, 986, 912, 224, 24);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.1)';
  ctx.fill();
  ctx.fillStyle = '#d1fae5';
  ctx.font = '500 28px system-ui, -apple-system, sans-serif';
  const lines = wrapCanvasText(ctx, safeTakeaway, 840).slice(0, 4);
  lines.forEach((l, i) => {
    ctx.fillText(l, 120, 1054 + i * 42);
  });

  // Footer
  ctx.fillStyle = '#64748b';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('Generated offline-first by HabitFlow', 84, 1284);
  if (isPrivate) {
    ctx.fillStyle = '#34d399';
    ctx.fillText('Privacy Mode Active', 760, 1284);
  }
}

function Slide1View({
  deck,
  isPrivate,
  aiHeadline,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiHeadline?: string;
}) {
  const { slide1 } = deck;
  const isDown = slide1.direction === 'down';
  const isUp = slide1.direction === 'up';

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          01 · Week vs Last Week
        </span>
        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {aiHeadline
            ? maskCurrencyInText(aiHeadline, isPrivate)
            : slide1.txCount === 0
              ? 'A quiet financial week'
              : `You spent ${fmtAmount(slide1.totalSpent, isPrivate)} this week`}
        </h3>
      </div>

      <div className="rounded-2xl border border-border/80 bg-card/80 p-5 space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-muted-foreground">Personal Spend ({deck.periodLabel})</span>
          <span className="text-xs text-muted-foreground tabular-nums">{slide1.txCount} entries</span>
        </div>
        <div className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground tabular-nums">
          {fmtAmount(slide1.totalSpent, isPrivate)}
        </div>

        {slide1.deltaPct !== null ? (
          <div
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold',
              isDown
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : isUp
                  ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                  : 'bg-muted text-muted-foreground'
            )}
          >
            {isDown ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
            <span>
              {isDown ? `${Math.abs(slide1.deltaPct)}% lower` : isUp ? `${slide1.deltaPct}% higher` : 'Same'} vs last week (
              {fmtAmount(slide1.prevWeekSpent, isPrivate)})
            </span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No spend recorded in the prior week for comparison.</p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-border/70 bg-card/60 p-3">
          <span className="text-[11px] text-muted-foreground block">Income</span>
          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {fmtAmount(slide1.totalIncome, isPrivate)}
          </span>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/60 p-3">
          <span className="text-[11px] text-muted-foreground block">Invested</span>
          <span className="text-sm font-bold text-violet-600 dark:text-violet-400 tabular-nums">
            {fmtAmount(slide1.totalInvested, isPrivate)}
          </span>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/60 p-3">
          <span className="text-[11px] text-muted-foreground block">Savings Rate</span>
          <span className="text-sm font-bold text-foreground tabular-nums">{slide1.savingsRatePct}%</span>
        </div>
      </div>
    </div>
  );
}

function Slide2View({
  deck,
  isPrivate,
  aiHeadline,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiHeadline?: string;
}) {
  const { slide2 } = deck;

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
          02 · Top Category &amp; Merchant
        </span>
        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {aiHeadline
            ? maskCurrencyInText(aiHeadline, isPrivate)
            : slide2.topCategory
              ? `${slide2.topCategory.name} took ${slide2.topCategory.sharePct}% of spend`
              : 'No category outflow this week'}
        </h3>
      </div>

      {slide2.topMerchant && (
        <div className="rounded-2xl border border-border/80 bg-card/80 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground block">
              Most Visited / Top Merchant
            </span>
            <p className="text-base font-bold text-foreground truncate">{slide2.topMerchant.name}</p>
            <p className="text-xs text-muted-foreground">
              {slide2.topMerchant.txCount} transaction{slide2.topMerchant.txCount === 1 ? '' : 's'}
            </p>
          </div>
          <span className="text-lg font-bold text-foreground tabular-nums shrink-0">
            {fmtAmount(slide2.topMerchant.amount, isPrivate)}
          </span>
        </div>
      )}

      <div className="space-y-2.5">
        {slide2.topCategories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
            No personal expenses recorded in this window.
          </div>
        ) : (
          slide2.topCategories.map((cat) => (
            <div key={cat.name} className="rounded-xl border border-border/70 bg-card/60 p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="font-semibold text-foreground truncate">{cat.name}</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {fmtAmount(cat.amount, isPrivate)}{' '}
                  <span className="text-muted-foreground font-normal">({cat.sharePct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  style={{ width: `${cat.sharePct}%`, backgroundColor: cat.color }}
                  className="h-full rounded-full"
                />
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function Slide3View({
  deck,
  isPrivate,
  aiHeadline,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiHeadline?: string;
}) {
  const { slide3 } = deck;
  const maxBar = Math.max(1, ...slide3.dailySpendBars.map((b) => b.amount));

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          03 · Spend Rhythm &amp; No-Spend Days
        </span>
        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {aiHeadline
            ? maskCurrencyInText(aiHeadline, isPrivate)
            : `${slide3.noSpendDaysCount} zero-spend ${slide3.noSpendDaysCount === 1 ? 'day' : 'days'} stacked`}
        </h3>
      </div>

      <div className="rounded-2xl border border-border/80 bg-card/80 p-4 space-y-3">
        <div className="grid grid-cols-7 gap-2 items-end h-32 pt-2">
          {slide3.dailySpendBars.map((bar) => {
            const heightPct = bar.amount > 0 ? Math.max(14, Math.round((bar.amount / maxBar) * 100)) : 8;
            return (
              <div key={bar.date} className="flex flex-col items-center justify-end gap-1.5 h-full">
                <div className="w-full flex items-end justify-center flex-1">
                  <div
                    style={{ height: `${heightPct}%` }}
                    title={`${bar.dayShort}: ${fmtAmount(bar.amount, isPrivate)}`}
                    className={cn(
                      'w-full max-w-[28px] rounded-t-lg transition-all',
                      bar.isPeak
                        ? 'bg-rose-500'
                        : bar.isNoSpend
                          ? 'bg-emerald-500/40 border border-emerald-500/40'
                          : 'bg-primary/75'
                    )}
                  />
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">{bar.dayShort}</span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-border/60">
          <span className="text-muted-foreground">
            Avg/day:{' '}
            <strong className="text-foreground tabular-nums">{fmtAmount(slide3.avgDailySpend, isPrivate)}</strong>
          </span>
          {slide3.peakSpendDay ? (
            <span className="text-muted-foreground">
              Peak: <strong className="text-foreground">{slide3.peakSpendDay.dayLabel.split(' ')[0]}</strong> (
              <strong className="text-rose-600 dark:text-rose-400 tabular-nums">
                {fmtAmount(slide3.peakSpendDay.amount, isPrivate)}
              </strong>
              )
            </span>
          ) : (
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">Zero spend all week</span>
          )}
        </div>
      </div>
    </div>
  );
}

function Slide4View({
  deck,
  isPrivate,
  aiHeadline,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiHeadline?: string;
}) {
  const { slide4 } = deck;

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
          04 · Life OS Pulse
        </span>
        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
          {aiHeadline
            ? maskCurrencyInText(aiHeadline, isPrivate)
            : slide4.dominantTheme === 'sip_momentum'
              ? 'Wealth compounding in motion'
              : slide4.dominantTheme === 'junk_alert'
                ? 'Junk spend showed up this week'
                : slide4.dominantTheme === 'habit_streak'
                  ? 'Strong habits & training consistency'
                  : 'Money, fitness & habits in sync'}
        </h3>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border/80 bg-card/80 p-3.5 space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-rose-500" />
            Junk Spend
          </span>
          <p className="text-lg font-bold text-foreground tabular-nums">
            {fmtAmount(slide4.junkSpendInr, isPrivate)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {slide4.junkCount} order{slide4.junkCount === 1 ? '' : 's'}
            {slide4.junkCalories > 0 ? ` · ${slide4.junkCalories} kcal` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card/80 p-3.5 space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-violet-500" />
            SIP &amp; Invested
          </span>
          <p className="text-lg font-bold text-violet-600 dark:text-violet-400 tabular-nums">
            {fmtAmount(slide4.sipInvestedInr, isPrivate)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {slide4.sipCount} investment{slide4.sipCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card/80 p-3.5 space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5 text-cyan-500" />
            Workouts
          </span>
          <p className="text-lg font-bold text-foreground tabular-nums">{slide4.workoutCount}</p>
          <p className="text-[11px] text-muted-foreground">sessions logged</p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card/80 p-3.5 space-y-1">
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            Habits &amp; Goals
          </span>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {slide4.habitCompletionRatePct !== null ? `${slide4.habitCompletionRatePct}%` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {slide4.activeSavingsGoalsCount} active savings goal{slide4.activeSavingsGoalsCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>
    </div>
  );
}

function Slide5View({
  deck,
  isPrivate,
  aiNarration,
  isAiLoading,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiNarration: WeeklyWrappedNarrationOutput | null;
  isAiLoading: boolean;
}) {
  const { slide5 } = deck;
  const badge = maskCurrencyInText(aiNarration?.badgeTitle || slide5.personaBadge, isPrivate);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          05 · Smart Insights &amp; Persona
        </span>
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">{badge}</h3>
          {aiNarration && (
            <span className="px-2 py-0.5 rounded-full bg-primary/12 text-primary text-[10px] font-semibold inline-flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              AI Narrated
            </span>
          )}
          {isAiLoading && !aiNarration && (
            <span className="text-[11px] text-muted-foreground animate-pulse">Polishing AI summary...</span>
          )}
        </div>
      </div>

      {aiNarration?.aiTakeaway && (
        <div className="rounded-xl border border-primary/25 bg-primary/8 p-3.5 text-xs sm:text-sm text-foreground leading-relaxed animate-in fade-in duration-300">
          {maskCurrencyInText(aiNarration.aiTakeaway, isPrivate)}
        </div>
      )}

      <ul className="space-y-2">
        {slide5.insights.map((insight, idx) => (
          <li
            key={idx}
            className="rounded-xl border border-border/70 bg-card/70 px-3.5 py-2.5 text-xs sm:text-sm text-foreground leading-snug"
          >
            {maskCurrencyInText(insight, isPrivate)}
          </li>
        ))}
      </ul>

      {slide5.watchout && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Watchout: {maskCurrencyInText(slide5.watchout, isPrivate)}
        </div>
      )}
    </div>
  );
}

function Slide6View({
  deck,
  isPrivate,
  aiNarration,
  onDownloadPng,
  onShareCard,
  onCopySummary,
}: {
  deck: WeeklyWrappedDeck;
  isPrivate: boolean;
  aiNarration: WeeklyWrappedNarrationOutput | null;
  onDownloadPng: () => void;
  onShareCard: () => void;
  onCopySummary: () => void;
}) {
  const badge = aiNarration?.badgeTitle || deck.slide5.personaBadge;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
          06 · Shareable Recap Card
        </span>
        <h3 className="text-xl font-bold tracking-tight text-foreground">Share your week</h3>
      </div>

      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
              HabitFlow Weekly Wrapped
            </p>
            <p className="text-xs text-slate-300">{deck.periodLabel}</p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold">
            {badge}
          </span>
        </div>

        <div>
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Weekly Spend</p>
          <p className="text-3xl font-extrabold tabular-nums">
            {fmtAmount(deck.slide6.headlineMetricValue, isPrivate)}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
            <span className="text-[10px] text-slate-400 block">No-Spend</span>
            <span className="font-bold">{deck.slide3.noSpendDaysCount}/7 days</span>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
            <span className="text-[10px] text-slate-400 block">Top Category</span>
            <span className="font-bold truncate block">{deck.slide6.topCategoryName}</span>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
            <span className="text-[10px] text-slate-400 block">Savings Rate</span>
            <span className="font-bold">{deck.slide6.savingsRatePct}%</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Button type="button" size="sm" onClick={onDownloadPng} className="h-10 rounded-xl gap-1.5 text-xs">
          <Download className="w-3.5 h-3.5" />
          <span>Download PNG</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onShareCard}
          className="h-10 rounded-xl gap-1.5 text-xs"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onCopySummary}
          className="h-10 rounded-xl gap-1.5 text-xs"
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy Text</span>
        </Button>
      </div>
    </div>
  );
}

export function WeeklyWrappedModal({ open, onOpenChange }: WeeklyWrappedModalProps) {
  const transactions = useFinanceStore((s) => s.transactions);
  const categories = useFinanceStore((s) => s.categories);
  const accounts = useFinanceStore((s) => s.accounts);
  const sipPlans = useFinanceStore((s) => s.sipPlans);
  const budgets = useFinanceStore((s) => s.budgets);
  const currentUserId = useFinanceStore((s) => s.currentUserId);

  const habits = useHabitStore((s) => s.habits);
  const habitCompletions = useHabitStore((s) => s.completions);
  const mealLogs = useFitnessStore((s) => s.mealLogs);
  const workoutSessions = useFitnessStore((s) => s.workoutSessions);
  const goals = useGoalStore((s) => s.goals);
  const settings = useGamificationStore((s) => s.settings);

  const { isPrivate: globalPrivate } = useFinancePrivacy();
  const [localPrivate, setLocalPrivate] = useState(globalPrivate);
  const [slideIndex, setSlideIndex] = useState(0);
  const [selectedWeekStart, setSelectedWeekStart] = useState<string>('');
  const [aiNarration, setAiNarration] = useState<WeeklyWrappedNarrationOutput | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const wasOpenRef = useRef(false);
  const feedback = useFeedback();

  const todayIso = useMemo(() => getIstIsoDate(), []);
  const weekOptions = useMemo(
    () => getAvailableWrappedWeeks(transactions, todayIso, 8),
    [transactions, todayIso]
  );

  // Sync local privacy & reset slide only on false -> true open transition
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open || wasOpen) return;
    setLocalPrivate(globalPrivate);
    setSlideIndex(0);
  }, [open, globalPrivate]);

  // Default week selection only when empty
  useEffect(() => {
    if (!open || selectedWeekStart || !weekOptions[0]) return;
    setSelectedWeekStart(weekOptions[0].weekStartIso);
  }, [open, selectedWeekStart, weekOptions]);

  // Lazy-load habits & fitness stores for Slide 4 Life OS Pulse
  useEffect(() => {
    if (!open) return;
    const habitState = useHabitStore.getState();
    const start56d = addDays(todayIso, -56);

    if (habitState.habits.length === 0) {
      Promise.resolve(habitState.loadHabits?.()).catch(() => {});
    }
    if (!habitState.loadedRange || habitState.loadedRange.start > start56d) {
      Promise.resolve(habitState.loadCompletions?.(start56d, todayIso)).catch(() => {});
    }

    if (isFitnessModuleEnabled(settings)) {
      const fitState = useFitnessStore.getState();
      if (!fitState.hasLoaded) {
        Promise.resolve(fitState.loadFitnessData?.(currentUserId || undefined, false)).catch(() => {});
      }
    }
  }, [open, settings, currentUserId, todayIso]);

  const activeWeek = useMemo(
    () => weekOptions.find((w) => w.weekStartIso === selectedWeekStart) ?? weekOptions[0],
    [weekOptions, selectedWeekStart]
  );

  const deck = useMemo(() => {
    const startIso = activeWeek?.weekStartIso ?? todayIso;
    const endIso = activeWeek?.weekEndIso ?? todayIso;
    return buildWeeklyWrappedDeck({
      weekStartIso: startIso,
      weekEndIso: endIso,
      transactions,
      categories,
      accounts,
      sipPlans,
      budgets,
      habits,
      habitCompletions,
      mealLogs,
      workoutSessions,
      goals,
      todayIso,
    });
  }, [
    activeWeek,
    todayIso,
    transactions,
    categories,
    accounts,
    sipPlans,
    budgets,
    habits,
    habitCompletions,
    mealLogs,
    workoutSessions,
    goals,
  ]);

  // Progressive localStorage-cached AI narration
  useEffect(() => {
    if (!open) return;

    const cached = readCachedNarration(deck.txFingerprint);
    if (cached) {
      setAiNarration(cached);
      setIsAiLoading(false);
      return;
    }

    setAiNarration(null);
    if (!deck.hasData) {
      setIsAiLoading(false);
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsAiLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsAiLoading(true);

    fetch('/api/ai/weekly-wrapped', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        ...deck.anonymizedNarrationPayload,
        txFingerprint: deck.txFingerprint,
      }),
    })
      .then(async (res) => {
        if (!res.ok) return;
        const json = await res.json();
        const parsed = WeeklyWrappedNarrationOutputSchema.safeParse(json);
        if (parsed.success && !controller.signal.aborted) {
          writeCachedNarration(deck.txFingerprint, parsed.data);
          setAiNarration(parsed.data);
        }
      })
      .catch(() => {
        // Offline / 503 graceful fallback: keep instant local stats
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsAiLoading(false);
      });

    return () => controller.abort();
  }, [open, deck]);

  const goPrev = useCallback(() => {
    setSlideIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((prev) => Math.min(SLIDE_COUNT - 1, prev + 1));
  }, []);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        return;
      }
      if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onOpenChange, goNext, goPrev]);

  const effectivePrivate = localPrivate;
  const safeShareSummary = useMemo(
    () => maskCurrencyInText(deck.slide6.shareSummaryText, effectivePrivate),
    [deck.slide6.shareSummaryText, effectivePrivate]
  );

  const createPngBlob = useCallback(async (): Promise<Blob | null> => {
    const canvas = document.createElement('canvas');
    renderWrappedShareCanvas(canvas, { deck, aiNarration, isPrivate: effectivePrivate });
    if (typeof canvas.toBlob === 'function') {
      return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
    }
    return null;
  }, [deck, aiNarration, effectivePrivate]);

  const handleDownloadPng = async () => {
    feedback.tap();
    const canvas = document.createElement('canvas');
    renderWrappedShareCanvas(canvas, { deck, aiNarration, isPrivate: effectivePrivate });

    const blob =
      typeof canvas.toBlob === 'function'
        ? await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
        : null;

    const url = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `habitflow-wrapped-${deck.weekStartIso}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (blob) URL.revokeObjectURL(url);
    toast.success('Downloaded Weekly Wrapped PNG');
  };

  const handleShareCard = async () => {
    feedback.tap();
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      await handleCopySummary();
      return;
    }

    try {
      const blob = await createPngBlob();
      if (blob && typeof File !== 'undefined') {
        const file = new File([blob], `habitflow-wrapped-${deck.weekStartIso}.png`, {
          type: 'image/png',
        });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `HabitFlow Weekly Wrapped (${deck.periodLabel})`,
            text: safeShareSummary,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({
        title: `HabitFlow Weekly Wrapped (${deck.periodLabel})`,
        text: safeShareSummary,
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        await handleCopySummary();
      }
    }
  };

  const handleCopySummary = async () => {
    feedback.tap();
    try {
      await navigator.clipboard.writeText(safeShareSummary);
      toast.success('Copied Weekly Wrapped summary');
    } catch {
      toast.error('Clipboard access unavailable');
    }
  };

  const aiHeadlines = aiNarration?.slideHeadlines ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="p-0 gap-0 overflow-hidden max-w-full sm:max-w-[520px] w-full fixed bottom-0 top-auto left-1/2 -translate-x-1/2 translate-y-0 sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col border-border bg-background"
      >
        <div className="px-5 pt-4 pb-3 border-b border-border/70 space-y-3 shrink-0">
          {/* Segmented 6-slide story bars */}
          <div className="grid grid-cols-6 gap-1.5" role="tablist" aria-label="Weekly Wrapped slides">
            {SLIDE_LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={slideIndex === idx}
                aria-label={`Slide ${idx + 1}: ${label}`}
                onClick={() => setSlideIndex(idx)}
                className="py-1 group"
              >
                <span
                  className={cn(
                    'block h-1.5 rounded-full transition-colors',
                    idx <= slideIndex ? 'bg-primary' : 'bg-muted group-hover:bg-muted-foreground/40'
                  )}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold text-foreground truncate">
                Weekly Wrapped · {deck.periodLabel}
              </DialogTitle>
              <p className="text-[11px] text-muted-foreground">
                Slide {slideIndex + 1} of {SLIDE_COUNT} · {SLIDE_LABELS[slideIndex]}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <select
                aria-label="Select week"
                value={activeWeek?.weekStartIso ?? ''}
                onChange={(e) => setSelectedWeekStart(e.target.value)}
                className="h-8 px-2 text-xs rounded-lg border border-border bg-background text-foreground"
              >
                {weekOptions.map((opt) => (
                  <option key={opt.weekStartIso} value={opt.weekStartIso}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-pressed={effectivePrivate}
                aria-label={effectivePrivate ? 'Show amounts' : 'Mask amounts'}
                title={effectivePrivate ? 'Show amounts' : 'Mask amounts'}
                onClick={() => setLocalPrivate((v) => !v)}
                className="h-8 w-8 rounded-lg"
              >
                {effectivePrivate ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close Weekly Wrapped"
                onClick={() => onOpenChange(false)}
                className="h-8 w-8 rounded-lg"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Slide Body with touch swipe */}
        <div
          className="px-5 py-5 flex-1 overflow-y-auto min-h-[340px]"
          onTouchStart={(e) => {
            touchStartX.current = e.changedTouches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return;
            const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
            touchStartX.current = null;
            if (delta < -40) goNext();
            else if (delta > 40) goPrev();
          }}
        >
          {slideIndex === 0 && (
            <Slide1View deck={deck} isPrivate={effectivePrivate} aiHeadline={aiHeadlines[0]} />
          )}
          {slideIndex === 1 && (
            <Slide2View deck={deck} isPrivate={effectivePrivate} aiHeadline={aiHeadlines[1]} />
          )}
          {slideIndex === 2 && (
            <Slide3View deck={deck} isPrivate={effectivePrivate} aiHeadline={aiHeadlines[2]} />
          )}
          {slideIndex === 3 && (
            <Slide4View deck={deck} isPrivate={effectivePrivate} aiHeadline={aiHeadlines[3]} />
          )}
          {slideIndex === 4 && (
            <Slide5View
              deck={deck}
              isPrivate={effectivePrivate}
              aiNarration={aiNarration}
              isAiLoading={isAiLoading}
            />
          )}
          {slideIndex === 5 && (
            <Slide6View
              deck={deck}
              isPrivate={effectivePrivate}
              aiNarration={aiNarration}
              onDownloadPng={handleDownloadPng}
              onShareCard={handleShareCard}
              onCopySummary={handleCopySummary}
            />
          )}
        </div>

        {/* Bottom Prev/Next Navigation */}
        <div className="px-5 py-3 border-t border-border/70 bg-card/50 flex items-center justify-between gap-3 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={goPrev}
            disabled={slideIndex === 0}
            className="h-9 px-3 rounded-xl gap-1 text-xs"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </Button>

          <span className="text-[11px] text-muted-foreground hidden sm:inline">
            Use ← / → keys or tap bars
          </span>

          {slideIndex < SLIDE_COUNT - 1 ? (
            <Button
              type="button"
              size="sm"
              onClick={goNext}
              className="h-9 px-4 rounded-xl gap-1 text-xs"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 px-4 rounded-xl text-xs"
            >
              Done
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
