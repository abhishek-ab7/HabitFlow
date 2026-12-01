import { describe, expect, it } from 'vitest';
import type { CaptureAction } from '@habitflow/ai-contracts';
import {
  CAPTURE_QUICK_CHIPS,
  appendTranscriptToText,
  formatInrAmount,
  formatRecordingDuration,
  getActionDomainLabel,
  getActionSubtitle,
  getActionTitle,
  getCaptureSourceLabel,
  summarizeCaptureDrafts,
} from '../capture-helpers';

describe('capture-helpers', () => {
  it('formats INR amounts with Indian grouping and handles negatives/non-finite', () => {
    expect(formatInrAmount(250)).toBe('₹250');
    expect(formatInrAmount(125000)).toBe('₹1,25,000');
    expect(formatInrAmount(-450)).toBe('-₹450');
    expect(formatInrAmount(Number.NaN)).toBe('₹0');
  });

  it('maps capture source to UI badge labels', () => {
    expect(getCaptureSourceLabel('gemini')).toBe('AI Graph');
    expect(getCaptureSourceLabel('deterministic')).toBe('Offline Local Parser');
    expect(getCaptureSourceLabel(null)).toBe('Offline Local Parser');
  });

  it('exposes Hinglish/English quick example chips', () => {
    const prompts = CAPTURE_QUICK_CHIPS.map((c) => c.prompt);
    expect(prompts).toContain('Paid 250 Zomato UPI');
    expect(prompts).toContain('Drank 500ml water');
    expect(prompts).toContain('Finish PR review tomorrow');
  });

  it('formats titles, domain labels, and subtitles across all capture action kinds', () => {
    const actions: CaptureAction[] = [
      {
        id: 'exp-1',
        kind: 'expense',
        enabled: true,
        title: 'Zomato Dinner',
        amount: 250,
        txType: 'expense',
        accountName: 'UPI',
        categorySlug: 'food',
        categoryName: 'Food',
        date: '2026-12-01',
        isJunkFood: true,
      },
      {
        id: 'meal-1',
        kind: 'meal',
        enabled: true,
        name: 'Whey Protein Shake',
        calories: 140,
        proteinG: 30,
        carbsG: 3,
        fatG: 1,
        mealType: 'snack',
        isJunk: false,
        date: '2026-12-01',
      },
      {
        id: 'bio-1',
        kind: 'bio',
        enabled: true,
        date: '2026-12-01',
        waterDeltaMl: 500,
        stepsExact: 8500,
      },
      {
        id: 'work-1',
        kind: 'workout',
        enabled: true,
        title: 'Upper Body Strength',
        workoutType: 'strength',
        durationMinutes: 45,
        estimatedCaloriesBurned: 310,
        exercises: [],
        date: '2026-12-01',
      },
      {
        id: 'supp-1',
        kind: 'supplement',
        enabled: true,
        supplementName: 'Creatine',
        servings: 1,
        date: '2026-12-01',
      },
      {
        id: 'task-1',
        kind: 'task',
        enabled: true,
        title: 'Finish PR review',
        priority: 'high',
        dueDate: '2026-12-02',
        isUrgent: true,
      },
    ];

    expect(getActionDomainLabel(actions[0].kind)).toBe('Expense');
    expect(getActionTitle(actions[0])).toBe('Zomato Dinner');
    expect(getActionSubtitle(actions[0])).toBe('₹250 · UPI · Food · Junk food');

    expect(getActionTitle(actions[1])).toBe('Whey Protein Shake');
    expect(getActionSubtitle(actions[1])).toBe('140 kcal · 30g protein · snack');

    expect(getActionTitle(actions[2])).toBe('Daily Bio Update');
    expect(getActionSubtitle(actions[2])).toBe('+500ml water · 8,500 steps');

    expect(getActionTitle(actions[3])).toBe('Upper Body Strength');
    expect(getActionSubtitle(actions[3])).toBe('45 min · ~310 kcal · strength');

    expect(getActionTitle(actions[4])).toBe('Creatine');
    expect(getActionSubtitle(actions[4])).toBe('1 serving');

    expect(getActionTitle(actions[5])).toBe('Finish PR review');
    expect(getActionSubtitle(actions[5])).toBe('HIGH priority · Due 2026-12-02 · Urgent');
  });

  it('summarizes enabled drafts and totals only enabled expenses', () => {
    const actions: CaptureAction[] = [
      {
        id: 'exp-1',
        kind: 'expense',
        enabled: true,
        title: 'Coffee',
        amount: 180,
        txType: 'expense',
        accountName: 'UPI',
        categorySlug: 'food',
        categoryName: 'Food',
        date: '2026-12-01',
        isJunkFood: false,
      },
      {
        id: 'exp-2',
        kind: 'expense',
        enabled: false,
        title: 'Ignored Expense',
        amount: 999,
        txType: 'expense',
        accountName: 'UPI',
        categorySlug: 'shopping',
        categoryName: 'Shopping',
        date: '2026-12-01',
        isJunkFood: false,
      },
      {
        id: 'task-1',
        kind: 'task',
        enabled: true,
        title: 'Pay electricity bill',
        priority: 'medium',
      },
    ];

    const summary = summarizeCaptureDrafts(actions);
    expect(summary.totalCount).toBe(3);
    expect(summary.enabledCount).toBe(2);
    expect(summary.totalExpenseInr).toBe(180);
    expect(summary.domainCounts.expense).toBe(1);
    expect(summary.domainCounts.task).toBe(1);
    expect(summary.summaryLine).toBe('Ready to commit: 1 expense, 1 task');

    const emptySummary = summarizeCaptureDrafts([{ ...actions[0], enabled: false }]);
    expect(emptySummary.enabledCount).toBe(0);
    expect(emptySummary.summaryLine).toBe('No items selected to commit');
  });

  it('appends transcripts cleanly and formats recording durations', () => {
    expect(appendTranscriptToText('', 'Paid 250 Zomato')).toBe('Paid 250 Zomato');
    expect(appendTranscriptToText('Paid 250 Zomato', 'drank 500ml water')).toBe(
      'Paid 250 Zomato drank 500ml water'
    );
    expect(appendTranscriptToText('Existing', '   ')).toBe('Existing');

    expect(formatRecordingDuration(0)).toBe('0:00');
    expect(formatRecordingDuration(9400)).toBe('0:09');
    expect(formatRecordingDuration(65000)).toBe('1:05');
  });
});
