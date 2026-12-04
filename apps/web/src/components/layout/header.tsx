'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useTheme } from '@/providers/theme-provider';
import { useAuth } from '@/providers/auth-provider';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { useFeedback } from '@/hooks/use-feedback';
import {
  getVisibleNavItems,
  HeaderBrandLogo,
  HeaderDesktopNav,
  HeaderRightActions,
} from './HeaderParts';

const HIDDEN_HEADER_PATHS = new Set(['/', '/login']);

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const feedback = useFeedback();
  const settings = useGamificationStore((s) => s.settings);

  if (HIDDEN_HEADER_PATHS.has(pathname) || pathname.startsWith('/auth')) return null;

  const visibleNavItems = getVisibleNavItems(settings);

  const handleSignOut = async () => {
    try {
      await fetch('/auth/signout', { method: 'POST', redirect: 'manual' });
      window.location.href = '/login';
    } catch (error) {
      console.error('Logout failed:', error);
      router.push('/login');
    }
  };

  const toggleTheme = () => {
    const nextDark = resolvedTheme !== 'dark';
    feedback.toggle(nextDark);
    setTheme(nextDark ? 'dark' : 'light');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background">
      <a href="#main-content" className="sr-only z-50 rounded-md bg-background px-4 py-2 text-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus-visible:outline-2 focus-visible:outline-ring">Skip to content</a>
      <div className="mx-auto grid min-h-14 w-full max-w-[1600px] grid-cols-[1fr_auto] items-center gap-x-4 px-4 md:px-6 xl:min-h-16 xl:grid-cols-[auto_1fr_auto]">
        <HeaderBrandLogo isAuthenticated={isAuthenticated} />
        <HeaderDesktopNav items={visibleNavItems} pathname={pathname} onTap={() => feedback.tap()} />
        <HeaderRightActions
          isAuthenticated={isAuthenticated}
          resolvedTheme={resolvedTheme}
          showCapture={pathname !== '/dashboard'}
          onSignOut={handleSignOut}
          onSignIn={() => router.push('/login')}
          onToggleTheme={toggleTheme}
        />
      </div>

    </header>
  );
}
