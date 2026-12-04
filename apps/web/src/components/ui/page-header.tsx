'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  badgeText?: string;
  badgeIcon?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  variant?: 'plain' | 'surface';
  className?: string;
}

/**
 * Standardized responsive PageHeader across HabitFlow workspaces.
 * Maintains a consistent typographic scale (text-2xl sm:text-3xl font-bold tracking-tight)
 * and clean alignment for 1–3 right-side header controls without noisy icon clutter.
 */
export function PageHeader({
  title,
  description,
  badgeText,
  badgeIcon,
  actions,
  children,
  variant = 'plain',
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        variant === 'surface'
          ? 'relative overflow-hidden surface-hero p-5 sm:p-6 md:p-7'
          : 'w-full border-b border-border pb-4',
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3">
        <div className="min-w-0 space-y-1">
          {(badgeText || badgeIcon) && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
              {badgeIcon}
              {badgeText}
            </div>
          )}
          <h1 className="break-words text-2xl font-semibold leading-tight tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-2xl">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>

      {children && (
        <div
          className={cn(
            'mt-4',
            variant === 'surface' && 'border-t border-border/60 pt-4'
          )}
        >
          {children}
        </div>
      )}
    </header>
  );
}
