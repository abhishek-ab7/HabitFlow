import {
  getIstIsoDate,
  type Category,
  type Habit,
  type HabitAnchorBlock,
  type HabitCompletion,
} from '@habitflow/core';

export interface MonthDayCell {
  dateStr: string;
  dayNum: number;
  weekdayShort: string;
  isToday: boolean;
  isFuture: boolean;
}

export type GridCellStatus = 'completed' | 'rest' | 'frozen' | 'empty';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Builds an ordered list of day cells for a given year and 0-indexed month (0 = Jan .. 11 = Dec).
 * Uses UTC arithmetic to avoid local timezone drift across midnight boundaries.
 */
export function buildMonthDays(
  year: number,
  month: number,
  todayIso: string = getIstIsoDate()
): MonthDayCell[] {
  const cleanToday = todayIso.slice(0, 10);
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthStr = pad2(month + 1);
  const days: MonthDayCell[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const utcDate = new Date(Date.UTC(year, month, day));
    const dateStr = `${year}-${monthStr}-${pad2(day)}`;
    days.push({
      dateStr,
      dayNum: day,
      weekdayShort: WEEKDAY_SHORT[utcDate.getUTCDay()],
      isToday: dateStr === cleanToday,
      isFuture: dateStr > cleanToday,
    });
  }

  return days;
}

/**
 * Computes the horizontal ScrollView x-offset that centers Today's column within the viewport.
 * Returns 0 when Today is not in the rendered month or when all columns fit without scrolling.
 */
export function computeTodayScrollOffset(
  days: MonthDayCell[],
  cellWidth: number,
  viewportWidth: number
): number {
  if (days.length === 0 || cellWidth <= 0 || viewportWidth <= 0) {
    return 0;
  }

  const todayIndex = days.findIndex((d) => d.isToday);
  if (todayIndex < 0) {
    return 0;
  }

  const totalWidth = days.length * cellWidth;
  const maxOffset = Math.max(0, totalWidth - viewportWidth);
  if (maxOffset === 0) {
    return 0;
  }

  const centeredOffset = todayIndex * cellWidth - (viewportWidth - cellWidth) / 2;
  return Math.round(Math.max(0, Math.min(maxOffset, centeredOffset)));
}

/**
 * Filters active (non-archived) habits by optional category and anchor block.
 */
export function filterHabitsByCategoryAndAnchor(
  habits: Habit[],
  category: Category | 'all',
  anchorBlock: HabitAnchorBlock | 'all'
): Habit[] {
  return habits.filter((habit) => {
    if (habit.archived) return false;
    if (category !== 'all' && habit.category !== category) return false;
    if (anchorBlock !== 'all' && habit.anchorBlock !== anchorBlock) return false;
    return true;
  });
}

export function formatMonthTitle(year: number, month: number): string {
  const safeMonth = ((month % 12) + 12) % 12;
  return `${MONTH_NAMES[safeMonth]} ${year}`;
}

export function resolveGridCellStatus(completion?: HabitCompletion): GridCellStatus {
  if (!completion) return 'empty';
  if (completion.status === 'rest') return 'rest';
  if (completion.status === 'frozen') return 'frozen';
  if (completion.completed || completion.status === 'completed') return 'completed';
  return 'empty';
}
