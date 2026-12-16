'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface FinanceCardProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function FinanceCard({
  title,
  subtitle,
  action,
  children,
  className,
  bodyClassName,
}: FinanceCardProps) {
  const hasHeader = Boolean(title || subtitle || action);

  return (
    <section
      className={cn(
        'rounded-2xl border border-border/80 bg-card p-5 sm:p-6 flex flex-col',
        className
      )}
    >
      {hasHeader && (
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0 space-y-0.5">
            {title && (
              <h2 className="text-sm font-semibold text-foreground tracking-tight truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-muted-foreground leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={cn('flex-1', bodyClassName)}>{children}</div>
    </section>
  );
}
