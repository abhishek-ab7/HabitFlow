'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AudioLines, ChevronRight, LayoutGrid, Plus, ReceiptIndianRupee, X } from 'lucide-react';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { useFeedback } from '@/hooks/use-feedback';
import { cn } from '@/lib/utils';
import { getVisibleNavItems, isWorkspaceRoute, type NavItem } from './HeaderParts';

function isWorkspacePage(pathname: string) {
  return pathname !== '/' && pathname !== '/login' && !pathname.startsWith('/auth');
}

function useSwipeNavigation(pathname: string, items: NavItem[]) {
  const router = useRouter();

  useEffect(() => {
    if (!items.some(({ href }) => href === pathname)) return;

    let start: { id: number; x: number; y: number; time: number } | null = null;
    function onStart(event: TouchEvent) {
      start = null;
      const target = event.target;
      if (
        window.matchMedia('(min-width: 768px)').matches ||
        event.touches.length !== 1 ||
        !(target instanceof HTMLElement) ||
        target.closest('input, textarea, select, button, a, [role="dialog"], [role="slider"], .no-swipe, [data-no-swipe="true"], [class*="overflow-x-auto"], [class*="overflow-y-auto"]')
      ) return;
      const touch = event.touches[0];
      start = { id: touch.identifier, x: touch.clientX, y: touch.clientY, time: Date.now() };
    }

    function onEnd(event: TouchEvent) {
      const origin = start;
      start = null;
      if (!origin) return;
      const touch = Array.from(event.changedTouches).find(({ identifier }) => identifier === origin.id);
      if (!touch) return;
      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;
      if (Date.now() - origin.time >= 500 || Math.abs(dx) <= Math.max(80, Math.abs(dy) * 2)) return;
      const index = items.findIndex(({ href }) => href === pathname);
      const next = items[index + (dx < 0 ? 1 : -1)];
      if (next) router.push(next.href);
    }

    function onCancel() {
      start = null;
    }

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
    };
  }, [items, pathname, router]);
}

const navControl = 'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 text-[0.6875rem] font-medium leading-tight text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring';

function MobileNavLink({ item, pathname, onTap }: { item: NavItem; pathname: string; onTap: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={isWorkspaceRoute(pathname, item.href) ? 'page' : undefined}
      className={cn(navControl, 'aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary', 'tour-mobile-nav-' + item.href.slice(1))}
      onClick={onTap}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

function MobileMoreDrawer({ items, pathname, onTap }: { items: NavItem[]; pathname: string; onTap: () => void }) {
  return (
    <DialogContent showCloseButton={false} className="bottom-0 top-auto flex max-h-[85dvh] w-full max-w-full translate-y-0 flex-col gap-0 overflow-hidden rounded-t-2xl border-border bg-background p-0 pb-safe md:hidden">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <DialogTitle>Workspaces</DialogTitle>
        <DialogDescription className="sr-only">Choose a HabitFlow workspace.</DialogDescription>
        <DialogClose className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" aria-label="Close workspaces">
          <X className="size-5" aria-hidden="true" />
        </DialogClose>
      </div>
      <div className="overflow-y-auto p-2">
        <div className="mb-1 flex flex-wrap gap-2 border-b border-border px-1 pb-2">
          <DialogClose className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-muted px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" onClick={() => window.dispatchEvent(new Event('habitflow-open-live-voice'))}>
            <AudioLines className="size-4 text-primary" aria-hidden="true" /> Live voice
          </DialogClose>
          {items.some(({ href }) => href === '/finance') && (
            <DialogClose className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-muted px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring" onClick={() => window.dispatchEvent(new Event('habitflow-add-expense'))}>
              <ReceiptIndianRupee className="size-4 text-primary" aria-hidden="true" /> Add expense
            </DialogClose>
          )}
        </div>
        {items.map(({ href, label, icon: Icon }) => (
          <DialogClose key={href} asChild>
            <Link
              href={href}
              onClick={onTap}
              aria-current={isWorkspaceRoute(pathname, href) ? 'page' : undefined}
              className="flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
            >
              <Icon className="size-5 shrink-0" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </DialogClose>
        ))}
      </div>
    </DialogContent>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const feedback = useFeedback();
  const settings = useGamificationStore((s) => s.settings);
  const { primary, more } = useMemo(() => {
    const items = getVisibleNavItems(settings);
    const third = items.some((item) => item.href === '/tasks') ? '/tasks' : '/analytics';
    const primary = items.filter(({ href }) => ['/dashboard', '/habits', third].includes(href));
    return { primary, more: items.filter((item) => !primary.includes(item)) };
  }, [settings]);

  useEffect(() => setMounted(true), []);
  useSwipeNavigation(pathname, primary);
  if (!mounted || !isWorkspacePage(pathname)) return null;

  return (
    <Dialog>
      <nav aria-label="Workspaces" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-stretch gap-0.5 border-t border-border bg-background px-1 pt-1 pb-safe md:hidden">
        {primary.slice(0, 2).map((item) => <MobileNavLink key={item.href} item={item} pathname={pathname} onTap={() => feedback.tap()} />)}
        <button
          type="button"
          onClick={() => {
            feedback.toggle(true);
            window.dispatchEvent(new Event('open-quick-capture'));
          }}
          className={cn(navControl, 'font-semibold text-primary')}
        >
          <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
            <Plus className="size-4" aria-hidden="true" />
          </span>
          Capture
        </button>
        {primary.slice(2).map((item) => <MobileNavLink key={item.href} item={item} pathname={pathname} onTap={() => feedback.tap()} />)}
        <DialogTrigger asChild>
          <button
            type="button"
            className={cn(navControl, 'tour-mobile-nav-more', more.some(({ href }) => isWorkspaceRoute(pathname, href)) && 'bg-primary/10 font-semibold text-primary')}
            onClick={() => feedback.tap()}
          >
            <LayoutGrid className="size-5" aria-hidden="true" />
            More
          </button>
        </DialogTrigger>
      </nav>
      <MobileMoreDrawer items={more} pathname={pathname} onTap={() => feedback.tap()} />
    </Dialog>
  );
}
