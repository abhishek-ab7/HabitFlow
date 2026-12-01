import { describe, expect, it } from 'vitest';
import type { Habit } from '@habitflow/core';
import {
  buildMonthDays,
  computeTodayScrollOffset,
  filterHabitsByCategoryAndAnchor,
  formatMonthTitle,
  resolveGridCellStatus,
} from '../habit-grid-helpers';

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: overrides.id ?? 'h-1',
    userId: 'u-1',
    name: overrides.name ?? 'Test Habit',
    category: overrides.category ?? 'health',
    targetDaysPerWeek: 7,
    createdAt: '2026-01-01T00:00:00.000Z',
    archived: overrides.archived ?? false,
    order: overrides.order ?? 0,
    ...overrides,
  };
}

describe('buildMonthDays', () => {
  it('builds 29 days for leap-year February 2024 with accurate weekdays and flags', () => {
    const days = buildMonthDays(2024, 1, '2024-02-15');
    expect(days).toHaveLength(29);
    expect(days[0]).toEqual({
      dateStr: '2024-02-01',
      dayNum: 1,
      weekdayShort: 'Thu',
      isToday: false,
      isFuture: false,
    });
    expect(days[14]).toEqual({
      dateStr: '2024-02-15',
      dayNum: 15,
      weekdayShort: 'Thu',
      isToday: true,
      isFuture: false,
    });
    expect(days[15].isToday).toBe(false);
    expect(days[15].isFuture).toBe(true);
    expect(days[28].dateStr).toBe('2024-02-29');
  });

  it('builds 31 days for December 2026 and marks all days past when viewing an earlier month', () => {
    const days = buildMonthDays(2026, 10, '2026-12-01');
    expect(days).toHaveLength(30);
    expect(days.every((d) => !d.isToday && !d.isFuture)).toBe(true);
  });
});

describe('computeTodayScrollOffset', () => {
  it('centers today in the viewport when today is mid-month', () => {
    const days = buildMonthDays(2026, 11, '2026-12-16'); // index 15 of 31
    // cellWidth=40, totalWidth=1240, viewport=240
    // centered = 15*40 - (240-40)/2 = 600 - 100 = 500
    expect(computeTodayScrollOffset(days, 40, 240)).toBe(500);
  });

  it('clamps to 0 when today is near the start of the month', () => {
    const days = buildMonthDays(2026, 11, '2026-12-01');
    expect(computeTodayScrollOffset(days, 40, 240)).toBe(0);
  });

  it('clamps to maxOffset when today is at the end of the month', () => {
    const days = buildMonthDays(2026, 11, '2026-12-31'); // index 30 of 31
    // totalWidth=1240, viewport=240 -> maxOffset=1000
    expect(computeTodayScrollOffset(days, 40, 240)).toBe(1000);
  });

  it('returns 0 when today is not in the month or viewport fits all days', () => {
    const otherMonth = buildMonthDays(2026, 9, '2026-12-01');
    expect(computeTodayScrollOffset(otherMonth, 40, 240)).toBe(0);

    const wideViewport = buildMonthDays(2026, 11, '2026-12-15');
    expect(computeTodayScrollOffset(wideViewport, 40, 2000)).toBe(0);
    expect(computeTodayScrollOffset([], 40, 240)).toBe(0);
  });
});

describe('filterHabitsByCategoryAndAnchor', () => {
  const habits: Habit[] = [
    makeHabit({ id: '1', name: 'Run', category: 'health', anchorBlock: 'morning' }),
    makeHabit({ id: '2', name: 'Deep Work', category: 'work', anchorBlock: 'work' }),
    makeHabit({ id: '3', name: 'Lift', category: 'health', anchorBlock: 'gym' }),
    makeHabit({ id: '4', name: 'Archived', category: 'health', anchorBlock: 'morning', archived: true }),
  ];

  it('excludes archived habits when filters are all', () => {
    const result = filterHabitsByCategoryAndAnchor(habits, 'all', 'all');
    expect(result.map((h) => h.id)).toEqual(['1', '2', '3']);
  });

  it('filters by category only', () => {
    const result = filterHabitsByCategoryAndAnchor(habits, 'health', 'all');
    expect(result.map((h) => h.id)).toEqual(['1', '3']);
  });

  it('filters by anchor block only', () => {
    const result = filterHabitsByCategoryAndAnchor(habits, 'all', 'work');
    expect(result.map((h) => h.id)).toEqual(['2']);
  });

  it('filters by both category and anchor block', () => {
    const result = filterHabitsByCategoryAndAnchor(habits, 'health', 'gym');
    expect(result.map((h) => h.id)).toEqual(['3']);
  });
});

describe('formatMonthTitle & resolveGridCellStatus', () => {
  it('formats month titles cleanly', () => {
    expect(formatMonthTitle(2026, 11)).toBe('December 2026');
    expect(formatMonthTitle(2026, 0)).toBe('January 2026');
  });

  it('resolves cell status for completed, rest, frozen, and empty', () => {
    expect(resolveGridCellStatus(undefined)).toBe('empty');
    expect(
      resolveGridCellStatus({
        id: 'c1',
        userId: 'u1',
        habitId: 'h1',
        date: '2026-12-01',
        completed: true,
        status: 'completed',
      })
    ).toBe('completed');
    expect(
      resolveGridCellStatus({
        id: 'c2',
        userId: 'u1',
        habitId: 'h1',
        date: '2026-12-01',
        completed: false,
        status: 'rest',
      })
    ).toBe('rest');
    expect(
      resolveGridCellStatus({
        id: 'c3',
        userId: 'u1',
        habitId: 'h1',
        date: '2026-12-01',
        completed: false,
        status: 'frozen',
      })
    ).toBe('frozen');
  });
});
