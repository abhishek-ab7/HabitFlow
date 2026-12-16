'use client';

import React, { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { formatINR } from '@/lib/stores/finance-store';
import type { MonthlyFinanceSummary, NetWorthSummary } from '@/lib/types';
import type { DailyBalancePoint } from '../shared/balance-sparkline';
import { FinanceAmount, useFinancePrivacy } from '../shared/FinancePrivacyContext';

interface NetWorthHistoryPoint {
  monthKey: string;
  label: string;
  netWorth: number;
}

interface BalanceHeroCardProps {
  netWorth: NetWorthSummary;
  summary: MonthlyFinanceSummary;
  liquidSeries: DailyBalancePoint[];
  netWorthHistory: NetWorthHistoryPoint[];
}

export function BalanceHeroCard({
  netWorth,
  summary,
  liquidSeries,
  netWorthHistory,
}: BalanceHeroCardProps) {
  const [mode, setMode] = useState<'liquid' | 'net_worth'>('liquid');
  const { isPrivate } = useFinancePrivacy();
  const gradientId = useId();

  const isLiquid = mode === 'liquid';
  const heroValue = isLiquid ? netWorth.liquidAssets : netWorth.netWorth;
  const chartData = isLiquid
    ? liquidSeries.map((pt) => ({ label: pt.label, value: pt.balance }))
    : netWorthHistory.map((pt) => ({ label: pt.label, value: pt.netWorth }));

  return (
    <section data-surface="hero" data-domain="finance" className="surface-hero domain-ledger flex-1 p-5 sm:p-6 flex flex-col justify-between gap-4">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-muted-foreground">
            {isLiquid ? 'Liquid Cash Balance' : 'Total Net Worth'}
          </span>

          <div
            role="group"
            aria-label="Balance view mode"
            className="inline-flex items-center rounded-lg bg-muted/70 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={isLiquid}
              onClick={() => setMode('liquid')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                isLiquid
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Liquid Cash
            </button>
            <button
              type="button"
              aria-pressed={!isLiquid}
              onClick={() => setMode('net_worth')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                !isLiquid
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Net Worth
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <FinanceAmount
            value={heroValue}
            className={`text-3xl sm:text-4xl font-semibold tracking-tight ${
              heroValue < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'
            }`}
          />

          <div className="flex items-center gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <FinanceAmount value={summary.totalIncome} />
              <span className="text-muted-foreground font-normal ml-0.5">in</span>
            </span>
            <span className="inline-flex items-center gap-0.5 text-muted-foreground">
              <ArrowDownRight className="w-3.5 h-3.5 text-rose-500/80" />
              <FinanceAmount value={summary.totalSpent} className="text-foreground" />
              <span className="font-normal ml-0.5">out</span>
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          {isLiquid
            ? 'Last 30 days across bank, UPI, cash & wallet accounts'
            : `6-month trend · Assets ${isPrivate ? '₹••••' : formatINR(netWorth.totalAssets)} − Liabilities ${isPrivate ? '₹••••' : formatINR(netWorth.totalLiabilities)}`}
        </p>
      </div>

      <div className="h-32 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={128}>
          <AreaChart data={chartData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={48}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <Tooltip
              cursor={{ stroke: 'var(--border)', strokeWidth: 1 }}
              formatter={(val: unknown) => [
                isPrivate ? '₹••••' : formatINR(Number(val) || 0),
                isLiquid ? 'Balance' : 'Net Worth',
              ]}
              labelStyle={{ color: 'var(--muted-foreground)', fontSize: '11px', marginBottom: '2px' }}
              contentStyle={{
                borderRadius: '10px',
                border: '1px solid var(--border)',
                backgroundColor: 'var(--popover)',
                color: 'var(--popover-foreground)',
                fontSize: '12px',
                boxShadow: '0 4px 14px rgba(0,0,0,0.08)',
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
