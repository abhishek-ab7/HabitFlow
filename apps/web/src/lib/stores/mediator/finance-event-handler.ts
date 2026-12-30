import { isHabitPending } from '@habitflow/core';
import { useHabitStore } from '../habit-store';
import type { FinanceCategory, FinanceTransaction, Habit } from '../../types';
import type { MediatorAction } from './habit-dispatch';

export interface FinanceMediatorEvent {
  type: 'EXPENSE_LOGGED' | 'NO_SPEND_DAY' | 'EMI_PAID' | 'COMMITMENT_SETTLED' | 'SIP_COMPLETED';
  date: string;
  amount?: number;
  transaction?: FinanceTransaction;
  category?: FinanceCategory;
  skipAutoDietBridge?: boolean;
}

type DispatchFn = (action: MediatorAction) => Promise<void>;

const FINANCE_RULE_EVENT_MAP: Record<string, FinanceMediatorEvent['type']> = {
  log_expense_today: 'EXPENSE_LOGGED',
  under_daily_safe_spend: 'EXPENSE_LOGGED',
  sip_completed_month: 'SIP_COMPLETED',
  no_spend_day: 'NO_SPEND_DAY',
};

function matchesFinanceHabit(habit: Habit, eventType: FinanceMediatorEvent['type']): boolean {
  const rule = habit.autoTrackRule;
  if (habit.polarity === 'quit' && rule !== 'no_spend_day') return false;
  if (rule) return FINANCE_RULE_EVENT_MAP[rule] === eventType;

  return false;
}

export async function handleFinanceEventImpl(
  event: FinanceMediatorEvent,
  deps: {
    dispatch: DispatchFn;
    evaluateNoSpend: (date?: string) => Promise<void>;
    evaluateZeroJunk: (date?: string) => Promise<void>;
  }
): Promise<void> {
  if (event.transaction?.needsReview) return;
  await deps.evaluateNoSpend(event.date);
  await deps.evaluateZeroJunk(event.date);

  const habitStore = useHabitStore.getState();
  const activeHabits = habitStore.habits.filter((h) => !h.archived);

  for (const habit of activeHabits) {
    if (!matchesFinanceHabit(habit, event.type)) continue;

    if (!isHabitPending(habit, habitStore.completions, event.date) ||
      habitStore.completions.some(c => c.habitId === habit.id && c.date === event.date && !c.completed)) continue;

    await deps.dispatch({
      type: 'HABIT_COMPLETED',
      payload: {
        habitId: habit.id,
        date: event.date,
        difficulty: habit.difficulty || 'easy',
        category: 'finance',
      },
    });
  }
}
