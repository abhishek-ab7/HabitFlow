import type { Habit, HabitCompletion, Task } from './types';
import { getHabitWeekProgress } from './calculations/date-and-schedule';

export function isHabitPending(habit: Habit, rows: HabitCompletion[], date: string) {
  return !habit.archived && !getHabitWeekProgress(habit, rows, new Date(date + 'T12:00:00')).isSettledToday;
}

export interface VerifiedActivity {
  workout?: boolean;
  spent?: boolean;
  steps?: number;
  stepsTarget?: number;
  sleepHours?: number | null;
  supplements?: boolean;
}

export function matchesActivity(habit: Pick<Habit, 'autoTrackRule' | 'targetValue' | 'polarity'>, data: VerifiedActivity) {
  if (habit.polarity === 'quit') return false;
  const target = Number(habit.targetValue);
  switch (habit.autoTrackRule) {
    case 'workout_logged': return data.workout === true;
    case 'log_expense_today': return data.spent === true;
    case 'steps_target': return (data.steps ?? 0) >= (target > 0 ? target : data.stepsTarget || 8000);
    case 'sleep_target': return (data.sleepHours ?? 0) >= (target > 0 ? target : 7);
    case 'supplements_taken_today': return data.supplements === true;
    default: return false;
  }
}

type FocusTask = Pick<Task, 'status' | 'priority' | 'due_date' | 'metadata' | 'parentTaskId' | 'isImportant' | 'isUrgent'>;
export function dailyPriorities<T extends FocusTask>(tasks: T[], date: string): T[] {
  const pinned = (t: T) => t.metadata?.isMitForDate === date;
  const rank = (t: T) => pinned(t) ? Number(t.metadata?.mitRank || 3) : 99;
  const urgency = (t: T) => (t.isUrgent ? 0 : 2) + (t.isImportant ? 0 : 1);
  const priority = { high: 0, medium: 1, low: 2 };
  return tasks.filter(t => !t.parentTaskId && t.status !== 'done' && t.status !== 'archived'
    && (pinned(t) || !t.due_date || t.due_date.slice(0, 10) <= date))
    .sort((a,b) => rank(a) - rank(b) || urgency(a) - urgency(b) ||
      (priority[a.priority] ?? 2) - (priority[b.priority] ?? 2) ||
      (a.due_date || '9999').localeCompare(b.due_date || '9999')).slice(0, 3);
}
