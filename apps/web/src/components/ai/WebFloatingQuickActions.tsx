'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AudioLines, Plus, ReceiptIndianRupee, Sparkles } from 'lucide-react';
import { useFeedback } from '@/hooks/use-feedback';

const GeminiLiveDrawer = dynamic(
  () => import('@/components/ai/GeminiLiveDrawer').then((m) => ({ default: m.GeminiLiveDrawer })),
  { ssr: false }
);
const AddTransactionModal = dynamic(
  () => import('@/components/finance/AddTransactionModal').then((m) => ({ default: m.AddTransactionModal })),
  { ssr: false }
);

/**
 * Icon-only floating bottom-right quick triggers across authenticated Web routes:
 * 1) Cool glowing AudioLines orb for Gemini Live Coach (no text label)
 * 2) Direct Add Expense trigger opening AddTransactionModal immediately.
 */
export function WebFloatingQuickActions(): React.JSX.Element {
  const feedback = useFeedback();
  const [liveOpen, setLiveOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);

  useEffect(() => {
    const openLive = () => setLiveOpen(true);
    const openExpense = () => setExpenseOpen(true);
    window.addEventListener('habitflow-open-live-voice', openLive);
    window.addEventListener('habitflow-add-expense', openExpense);
    return () => {
      window.removeEventListener('habitflow-open-live-voice', openLive);
      window.removeEventListener('habitflow-add-expense', openExpense);
    };
  }, []);

  return (
    <>
      <div className="pointer-events-none fixed bottom-[140px] right-6 z-40 hidden flex-col items-center gap-2.5 lg:flex">
        <button
          type="button"
          onClick={() => {
            feedback.tap();
            setLiveOpen(true);
          }}
          aria-label="Open Live Voice Coach"
          title="Live Voice Coach"
          className="pointer-events-auto relative h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 border-2 border-background/80 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
        >
          <span className="h-9 w-9 rounded-full border border-white/30 flex items-center justify-center">
            <AudioLines className="h-5 w-5" />
          </span>
          <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-card border border-primary flex items-center justify-center">
            <Sparkles className="h-2.5 w-2.5 text-primary" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            feedback.tap();
            setExpenseOpen(true);
          }}
          aria-label="Add Expense"
          title="Add Expense"
          className="pointer-events-auto relative h-11 w-11 rounded-full bg-card text-primary shadow-md border border-border flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
        >
          <ReceiptIndianRupee className="h-5 w-5" />
          <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-primary text-primary-foreground border border-card flex items-center justify-center">
            <Plus className="h-2.5 w-2.5 stroke-[3]" />
          </span>
        </button>
      </div>

      {liveOpen && <GeminiLiveDrawer open={liveOpen} onOpenChange={setLiveOpen} />}
      {expenseOpen && (
        <AddTransactionModal
          open={expenseOpen}
          onOpenChange={setExpenseOpen}
        />
      )}
    </>
  );
}
