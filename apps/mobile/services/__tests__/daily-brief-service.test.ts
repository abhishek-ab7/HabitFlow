import { describe, expect, it } from 'vitest';
import {
  buildEveningBriefSnapshot,
  buildMorningBriefSnapshot,
} from '../daily-brief-service';

describe('daily-brief-service', () => {
  it('buildMorningBriefSnapshot returns 3-day due bills/EMIs and top 3 MITs', () => {
    const snap = buildMorningBriefSnapshot({
      todayIso: '2026-12-02',
      bills: [
        {
          id: 'b1',
          userId: 'u1',
          name: 'Rent',
          amount: 18000,
          cadence: 'monthly',
          dueDayOfMonth: 4,
          categoryId: 'c1',
          autoLog: false,
          isActive: true,
          color: '#10b981',
          icon: 'Receipt',
          createdAt: '',
          updatedAt: '',
        },
        {
          id: 'b2',
          userId: 'u1',
          name: 'WiFi',
          amount: 999,
          cadence: 'monthly',
          dueDayOfMonth: 20,
          categoryId: 'c1',
          autoLog: false,
          isActive: true,
          color: '#10b981',
          icon: 'Receipt',
          createdAt: '',
          updatedAt: '',
        },
      ],
      emis: [],
      tasks: [
        { id: 't1', userId: 'u1', title: 'Low task', priority: 'low', status: 'todo', created_at: '', updated_at: '' },
        { id: 't2', userId: 'u1', title: 'Urgent MIT', priority: 'high', isUrgent: true, isImportant: true, status: 'todo', created_at: '', updated_at: '' },
      ],
    });

    expect(snap.dueBills.map((b) => b.name)).toEqual(['Rent']);
    expect(snap.topMits[0]?.title).toBe('Urgent MIT');
  });

  it('buildEveningBriefSnapshot surfaces needsReview transactions and remaining habits', () => {
    const snap = buildEveningBriefSnapshot({
      todayIso: '2026-12-02',
      transactions: [
        { id: 'tx1', userId: 'u1', title: 'Swiggy', amount: 250, type: 'expense', categoryId: 'c1', accountId: 'a1', date: '2026-12-02', monthKey: '2026-12', tags: [], isRecurring: false, needsReview: true, createdAt: '', updatedAt: '' },
      ],
      habits: [
        { id: 'h1', userId: 'u1', name: 'Read', category: 'learning', frequencyType: 'daily', targetDaysPerWeek: 7, difficulty: 'easy', archived: false, order: 0, createdAt: '', updatedAt: '' },
      ],
      completions: [],
      moods: [],
    });

    expect(snap.pendingReviewTxs).toHaveLength(1);
    expect(snap.remainingHabits).toHaveLength(1);
    expect(snap.hasMoodToday).toBe(false);
  });
});
