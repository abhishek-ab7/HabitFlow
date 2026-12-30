import { describe, expect, it } from 'vitest';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import { dailyPriorities, matchesActivity, type Task } from '@habitflow/core';
import { applyActivityRules } from '../activity-rules';

describe('Automatic life logging', () => {
  const date = '2026-12-30';
  it('only checks explicitly linked, scheduled habits once for this owner', async () => {
    const db = createMemoryDatabaseAdapter();
    const habit = { userId: 'one', name: 'Gym', archived: false, autoTrackRule: 'workout_logged',
      targetDaysPerWeek: 7, frequencyType: 'daily' };
    await db.habits.bulkAdd([
      { ...habit, id: 'linked' },
      { ...habit, id: 'manual', autoTrackRule: 'none' },
      { ...habit, id: 'other', userId: 'two' },
      { ...habit, id: 'rest', frequencyType: 'specific_days', scheduledDays: [0] },
      { ...habit, id: 'unchecked' },
      { ...habit, id: 'explicit-rest' },
    ]);
    await db.completions.bulkAdd([
      { id: 'c1', userId: 'one', habitId: 'explicit-rest', date, completed: false, status: 'rest' },
      { id: 'c2', userId: 'one', habitId: 'unchecked', date, completed: false },
    ]);
    await db.workoutSessions.add({ id: 'w1', userId: 'one', date, durationMinutes: 45 });
    await applyActivityRules(db, 'one', date);
    await applyActivityRules(db, 'one', date);
    expect((await db.completions.getAll()).filter(c => c.completed).map(c => c.habitId)).toEqual(['linked']);
  });

  it('does not count pending payments or insufficient steps', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.habits.add({ id: 'expense', userId: 'one', name: 'Spending', autoTrackRule: 'log_expense_today' });
    await db.financeTransactions.add({ id: 'p', userId: 'one', date, type: 'expense', needsReview: true });
    await applyActivityRules(db, 'one', date);
    expect(await db.completions.getAll()).toHaveLength(0);
    await db.financeTransactions.update('p', { needsReview: false });
    await applyActivityRules(db, 'one', date);
    expect(await db.completions.getAll()).toHaveLength(1);
    expect(matchesActivity({ autoTrackRule: 'steps_target', targetValue: 9000 }, { steps: 8999 })).toBe(false);
    expect(matchesActivity({ autoTrackRule: 'sleep_target' }, { sleepHours: 7 })).toBe(true);
  });

  it('honors low energy days and waits for every active supplement', async () => {
    const db = createMemoryDatabaseAdapter();
    const userId = 'one';
    await db.habits.bulkAdd([
      { id: 'a', name: 'Walk', userId, autoTrackRule: 'steps_target' },
      { id: 'b', name: 'Daily supplements', userId, autoTrackRule: 'supplements_taken_today' },
    ]);
    await db.fitnessDailyLogs.add({ id: 'd', userId, date, steps: 4000, lowEnergyMode: true });
    await db.supplementInventory.bulkAdd(['x','y'].map(id => ({ id, userId, isActive: true })));
    await db.supplementLogs.add({ id: 'first', userId, date, supplementId: 'x' });
    await applyActivityRules(db, userId, date);
    expect((await db.completions.getAll()).map(c => c.habitId)).toEqual(['a']);
    await db.supplementLogs.add({ id: 'last', userId, date, supplementId: 'y' });
    await applyActivityRules(db, userId, date);
    expect(await db.completions.getAll()).toHaveLength(2);
  });

  it('respects explicit pins and excludes future backlog', () => {
    const item: Task = { id: 'a', userId: 'one', title: 'A', status: 'todo', priority: 'high',
      created_at: date, updated_at: date, isUrgent: true };
    const tasks = [item, { ...item, id: 'b', due_date: '2027-01-01' },
      { ...item, id: 'c', isUrgent: false, metadata: { isMitForDate: date, mitRank: 1 } }];
    expect(dailyPriorities(tasks, date).map(t => t.id)).toEqual(['c','a']);
  });
});
