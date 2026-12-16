'use client';

import React from 'react';
import type { DomainKey } from '@/lib/themes';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  badgeText?: string;
  badgeIcon?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  variant?: 'plain' | 'surface';
  domain?: DomainKey;
  className?: string;
}

/**
 * Standardized responsive PageHeader across HabitFlow workspaces.
 * Supports Domain Signatures (`data-domain`) and adaptive Hero surface treatment.
 */
export function PageHeader({
  title,
  description,
  badgeText,
  badgeIcon,
  actions,
  children,
  variant = 'plain',
  domain,
  className,
}: PageHeaderProps) {
  return (
    <header
      data-domain={domain}
      data-surface={variant === 'surface' ? 'hero' : undefined}
      className={cn(
        variant === 'surface'
          ? 'relative overflow-hidden surface-hero p-5 sm:p-6 md:p-7'
          : 'w-full',
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          {(badgeText || badgeIcon) && (
            <div
              className={cn(
                'inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider',
                domain ? 'domain-badge px-2.5 py-0.5' : 'text-primary'
              )}
            >
              {badgeIcon}
              {badgeText}
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground leading-tight truncate">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-2xl">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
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
