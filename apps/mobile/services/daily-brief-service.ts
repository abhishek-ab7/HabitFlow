import {
  getIstIsoDate,
  recurringBillDueDate,
  type EmiTracker,
  type FinanceRecurringBill,
  type FinanceTransaction,
  type Habit,
  type HabitCompletion,
  type MoodLog,
  type Task,
} from '@habitflow/core';
import { ensureAlertNotificationChannels, FINANCE_ALERTS_CHANNEL_ID } from './alert-notifications';

export const DAILY_BRIEF_KV_KEY = 'habitflow_daily_brief_enabled';

export interface MorningBriefSnapshot {
  todayIso: string;
  dueBills: FinanceRecurringBill[];
  dueEmis: EmiTracker[];
  topMits: Task[];
}

export interface EveningBriefSnapshot {
  todayIso: string;
  pendingReviewTxs: FinanceTransaction[];
  remainingHabits: Habit[];
  hasMoodToday: boolean;
}

function daysUntilDayOfMonth(dueDay: number, refIso: string): number {
  const day = Number.parseInt(refIso.slice(8, 10), 10) || 1;
  if (dueDay >= day) return dueDay - day;
  const [y, m] = refIso.split('-').map(Number);
  const daysInMonth = new Date(y || 2026, m || 1, 0).getDate();
  return daysInMonth - day + dueDay;
}

export function buildMorningBriefSnapshot(params: {
  todayIso?: string;
  bills: FinanceRecurringBill[];
  emis: EmiTracker[];
  tasks: Task[];
}): MorningBriefSnapshot {
  const todayIso = params.todayIso ?? getIstIsoDate();
  const monthKey = todayIso.slice(0, 7);

  const end = new Date(todayIso + 'T00:00:00Z');
  end.setUTCDate(end.getUTCDate() + 3);
  const cutoff = end.toISOString().slice(0, 10);
  const dueBills = params.bills.flatMap((bill) => {
    const thisMonth = recurringBillDueDate(bill, monthKey);
    const following = cutoff.startsWith(monthKey) ? undefined : recurringBillDueDate(bill, cutoff.slice(0, 7));
    const dueDate = [thisMonth, following].find((date) => date && date >= todayIso && date <= cutoff);
    return dueDate ? [{ ...bill, nextDueDate: dueDate }] : [];
  });

  const dueEmis = params.emis
    .filter((e) => e.status === 'active' && !e.deletedAt && e.lastPaidMonthKey !== monthKey)
    .filter((e) => daysUntilDayOfMonth(e.billingDayOfMonth, todayIso) <= 3);

  const priorityRank: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const topMits = params.tasks
    .filter((t) => !t.parentTaskId && t.status !== 'done' && t.status !== 'archived')
    .sort((a, b) => {
      const aScore = (a.isUrgent ? 0 : 2) + (a.isImportant ? 0 : 1);
      const bScore = (b.isUrgent ? 0 : 2) + (b.isImportant ? 0 : 1);
      if (aScore !== bScore) return aScore - bScore;
      const pDiff = (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
      if (pDiff !== 0) return pDiff;
      return (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31');
    })
    .slice(0, 3);

  return { todayIso, dueBills, dueEmis, topMits };
}

export function buildEveningBriefSnapshot(params: {
  todayIso?: string;
  transactions: FinanceTransaction[];
  habits: Habit[];
  completions: HabitCompletion[];
  moods: MoodLog[];
}): EveningBriefSnapshot {
  const todayIso = params.todayIso ?? getIstIsoDate();
  const pendingReviewTxs = params.transactions.filter((t) => !t.deletedAt && t.needsReview);
  const doneHabitIds = new Set(
    params.completions
      .filter((c) => c.date === todayIso && (c.completed || c.status === 'rest'))
      .map((c) => c.habitId)
  );
  const remainingHabits = params.habits.filter((h) => !h.archived && !doneHabitIds.has(h.id));
  const hasMoodToday = params.moods.some((m) => m.date === todayIso);
  return { todayIso, pendingReviewTxs, remainingHabits, hasMoodToday };
}

export async function scheduleDailyBriefNotifications(): Promise<void> {
  try {
    const Notifications = await import('expo-notifications');
    await ensureAlertNotificationChannels();
    await Notifications.scheduleNotificationAsync({
      identifier: 'habitflow-morning-brief',
      content: {
        title: '☀️ Morning Plan Brief',
        body: 'Check today’s Safe-to-Spend, upcoming bills & Top 3 MITs.',
        data: { url: 'habitflow://daily-brief?mode=morning' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 8,
        minute: 0,
        channelId: FINANCE_ALERTS_CHANNEL_ID,
      },
    });
    await Notifications.scheduleNotificationAsync({
      identifier: 'habitflow-evening-brief',
      content: {
        title: '🌙 Evening 30-Sec Wrap-Up',
        body: 'Approve pending UPI/SMS expenses and finish remaining habits.',
        data: { url: 'habitflow://daily-brief?mode=evening' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 21,
        minute: 30,
        channelId: FINANCE_ALERTS_CHANNEL_ID,
      },
    });
  } catch {
    // Notification permissions or Expo Go runtime unavailable
  }
}
