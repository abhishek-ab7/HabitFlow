'use client';

import Link from 'next/link';
import {
  BarChart3, CheckSquare, CircleCheck, Dumbbell, Keyboard, LayoutDashboard, ListTodo, LogOut, Moon, Settings, Sparkles, Sun, Target, User, Wallet, type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SyncStatusBadge } from '@/components/sync/SyncStatusBadge';
import { HeaderAlertsBell } from '@/components/alerts/UnifiedAlertManager';
import type { UserSettings } from '@/lib/types';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/habits', label: 'Habits', icon: CheckSquare },
  { href: '/tasks', label: 'Tasks', icon: ListTodo },
  { href: '/goals', label: 'Goals', icon: Target },
  { href: '/fitness', label: 'Fitness', icon: Dumbbell },
  { href: '/finance', label: 'Finance', icon: Wallet },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

const HABIT_ONLY_HREFS = new Set(['/dashboard', '/habits', '/analytics', '/settings']);

export function getVisibleNavItems(settings?: UserSettings | null): NavItem[] {
  if (settings?.habitOnlyMode) return NAV_ITEMS.filter(({ href }) => HABIT_ONLY_HREFS.has(href));
  const hiddenBySetting: Record<string, boolean> = {
    '/tasks': settings?.showTasks === false,
    '/goals': settings?.showGoals === false,
    '/fitness': settings?.showFitness === false,
    '/finance': settings?.showFinance === false,
  };
  return NAV_ITEMS.filter(({ href }) => !hiddenBySetting[href]);
}

export function isWorkspaceRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/');
}

export function HeaderBrandLogo({ isAuthenticated }: { isAuthenticated: boolean }) {
  return (
    <Link href={isAuthenticated ? '/dashboard' : '/'} className="flex w-fit items-center gap-2.5 rounded-lg text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <CircleCheck className="size-5" aria-hidden="true" />
      </span>
      <span>Habit<span className="text-primary">Flow</span></span>
    </Link>
  );
}

export function HeaderDesktopNav({ items, pathname, onTap }: { items: NavItem[]; pathname: string; onTap: () => void }) {
  return (
    <nav aria-label="Workspaces" className="col-span-2 row-start-2 hidden min-w-0 flex-wrap items-center gap-1 border-t border-border py-1 md:flex xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:justify-center xl:border-0">
      {items.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={isWorkspaceRoute(pathname, href) ? 'page' : undefined}
          onClick={onTap}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary',
            'tour-nav-' + href.slice(1)
          )}
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function HeaderRightActions(params: {
  isAuthenticated: boolean;
  resolvedTheme?: string;
  showCapture: boolean;
  onSignOut: () => void;
  onSignIn: () => void;
  onToggleTheme: () => void;
}) {
  const dark = params.resolvedTheme === 'dark';
  const accountLabel = params.isAuthenticated ? 'Sign out' : 'Sign in';
  return (
    <div className="col-start-2 row-start-1 flex items-center justify-end gap-1 xl:col-start-3">
      {params.isAuthenticated && <div className="hidden 2xl:block"><SyncStatusBadge /></div>}
      {params.showCapture && (
        <Button variant="outline" size="sm" onClick={() => window.dispatchEvent(new Event('open-quick-capture'))} className="hidden md:inline-flex">
          <Sparkles className="size-4 text-primary" aria-hidden="true" /> Capture
        </Button>
      )}
      <HeaderAlertsBell />
      <Button variant="ghost" size="icon" onClick={() => window.dispatchEvent(new Event('toggle-shortcuts'))} className="hidden xl:inline-flex tour-nav-shortcuts" aria-label="Keyboard shortcuts" title="Keyboard shortcuts">
        <Keyboard aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="icon" onClick={params.onToggleTheme} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
        {dark ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
      </Button>
      <Button variant="ghost" size="icon" onClick={params.isAuthenticated ? params.onSignOut : params.onSignIn} aria-label={accountLabel} title={accountLabel}>
        {params.isAuthenticated ? <LogOut aria-hidden="true" /> : <User aria-hidden="true" />}
      </Button>
    </div>
  );
}
