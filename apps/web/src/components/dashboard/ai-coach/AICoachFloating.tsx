'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { Plus, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/providers/auth-provider';

const AICoachWidget = dynamic(
  () => import('../AICoachWidget').then((m) => ({ default: m.AICoachWidget })),
  { ssr: false }
);

const AskFinancesDrawer = dynamic(
  () => import('@/components/finance/AskFinancesDrawer').then((m) => ({ default: m.AskFinancesDrawer })),
  { ssr: false }
);

export function AICoachFloating() {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const { user } = useAuth();
  const [isExpanded, setIsExpanded] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  const isAppRoute = pathname !== '/' && pathname !== '/login' && !pathname.startsWith('/auth');
  if (!isAppRoute) return null;

  const handleMobileAddEntry = () => {
    if (pathname.startsWith('/finance')) {
      window.dispatchEvent(new CustomEvent('open-finance-add-entry'));
    } else {
      router.push('/finance?add=1');
    }
  };

  return (
    <>
      {!isExpanded && (
        <button
          type="button"
          data-testid="mobile-add-entry-fab"
          onClick={handleMobileAddEntry}
          aria-label="Add Entry"
          className="md:hidden fixed bottom-[76px] right-4 z-40 inline-flex items-center gap-1.5 h-11 px-4 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 font-semibold text-xs active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Add Entry</span>
        </button>
      )}
      <div className="fixed bottom-[76px] left-4 md:left-auto md:bottom-6 md:right-6 z-50 flex flex-col items-start md:items-end gap-2.5">
        {isExpanded ? (
          <div
            data-testid="ai-coach-floating-panel"
            className="relative w-[calc(100vw-2rem)] sm:w-[390px] max-h-[75vh] overflow-y-auto rounded-2xl shadow-2xl border border-border bg-card"
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close AI Coach"
              onClick={() => setIsExpanded(false)}
              className="absolute top-2.5 right-2.5 z-10 h-7 w-7 rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
            <AICoachWidget
              onOpenAskFinances={() => {
                setIsExpanded(false);
                setAskOpen(true);
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            data-testid="ai-coach-floating-pill"
            aria-label="Open AI Coach"
            onClick={() => setIsExpanded(true)}
            className="inline-flex items-center gap-2 h-11 px-3.5 rounded-full border border-primary/35 shadow-lg bg-card md:bg-card/95 md:backdrop-blur-xl text-foreground hover:border-primary/60 hover:bg-primary/10 transition-colors"
          >
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold">AI Coach</span>
          </button>
        )}
      </div>

      {askOpen && (
        <AskFinancesDrawer
          open={askOpen}
          onOpenChange={setAskOpen}
          userId={user?.id ?? null}
        />
      )}
    </>
  );
}
