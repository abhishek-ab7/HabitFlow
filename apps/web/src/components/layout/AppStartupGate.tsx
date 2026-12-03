'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/auth-provider';

const WebFloatingQuickActions = dynamic(
  () =>
    import('@/components/ai/WebFloatingQuickActions').then((m) => ({
      default: m.WebFloatingQuickActions,
    })),
  { ssr: false }
);

export function AppStartupGate({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  // Redirect authenticated users from '/' to '/dashboard' immediately on client-side
  useEffect(() => {
    const canRedirect = !isLoading && isAuthenticated;
    if (canRedirect && pathname === '/') {
      router.replace('/dashboard');
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  const showFloatingActions =
    isAuthenticated &&
    pathname !== '/' &&
    !pathname.startsWith('/login') &&
    !pathname.startsWith('/auth');

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      {children}
      {showFloatingActions && <WebFloatingQuickActions />}
    </div>
  );
}
