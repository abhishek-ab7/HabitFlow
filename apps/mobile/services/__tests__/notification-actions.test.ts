import { describe, expect, it, vi } from 'vitest';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  BILL_REMINDERS_CHANNEL_ID,
  BILL_REMINDER_CATEGORY_ID,
  HABIT_REMINDERS_CHANNEL_ID,
  HABIT_REMINDER_CATEGORY_ID,
  ensureNotificationActionCategories,
  type AlertNotificationsAdapter,
} from '../alert-notifications';
import {
  executeBillMarkPaidAction,
  executeHabitDoneAction,
  executePendingNativeAction,
  executeSnoozeNotificationAction,
  executeUpiApproveAction,
} from '../notification-actions';

describe('notification-actions (Smart Background Automation)', () => {
  it('executeUpiApproveAction logs expense, updates balance, and is idempotent', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.financeAccounts.put({
      id: 'acc-1',
      userId: 'u1',
      name: 'HDFC Savings',
      type: 'bank',
      balance: 5000,
      isDefault: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    await db.financeCategories.put({
      id: 'cat-food',
      userId: 'u1',
      name: 'Food',
      type: 'expense',
      icon: '🍽️',
      color: '#f97316',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const first = await executeUpiApproveAction({
      db,
      userId: 'u1',
      eventId: 'evt-swiggy-1',
      amount: 385,
      merchant: 'Swiggy',
      type: 'expense',
      snippet: 'Paid Rs.385 to Swiggy via UPI',
      todayIso: '2026-12-02',
    });

    expect(first.created).toBe(true);
    const txs = await db.financeTransactions.getAll();
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(385);
    expect(txs[0].title).toBe('Swiggy');

    const acc = await db.financeAccounts.get('acc-1');
    expect(acc?.balance).toBe(4615);

    const second = await executeUpiApproveAction({
      db,
      userId: 'u1',
      eventId: 'evt-swiggy-1',
      amount: 385,
      merchant: 'Swiggy',
      type: 'expense',
      todayIso: '2026-12-02',
    });
    expect(second.created).toBe(false);
    expect(await db.financeTransactions.getAll()).toHaveLength(1);
  });

  it('executeUpiApproveAction increases balance for income alerts', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.financeAccounts.put({
      id: 'acc-1',
      userId: 'u1',
      name: 'Primary',
      type: 'bank',
      balance: 1000,
      isDefault: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const res = await executeUpiApproveAction({
      db,
      userId: 'u1',
      eventId: 'evt-refund-1',
      amount: 250,
      merchant: 'Amazon Refund',
      type: 'income',
      todayIso: '2026-12-02',
    });

    expect(res.created).toBe(true);
    const acc = await db.financeAccounts.get('acc-1');
    expect(acc?.balance).toBe(1250);
  });

  it('executeHabitDoneAction marks habit completed once per day', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.habits.put({
      id: 'h-1',
      userId: 'u1',
      name: 'Deep Work',
      icon: '🎯',
      archived: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const first = await executeHabitDoneAction({ db, userId: 'u1', habitId: 'h-1', todayIso: '2026-12-02' });
    expect(first.updated).toBe(true);
    const second = await executeHabitDoneAction({ db, userId: 'u1', habitId: 'h-1', todayIso: '2026-12-02' });
    expect(second.updated).toBe(false);
    const completions = await db.completions.getAll();
    expect(completions).toHaveLength(1);
    expect(completions[0].completed).toBe(true);
  });

  it('executeBillMarkPaidAction records payment and updates recurring bill', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.financeAccounts.put({
      id: 'acc-1',
      userId: 'u1',
      name: 'Primary',
      type: 'bank',
      balance: 10000,
      isDefault: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });
    await db.financeRecurringBills.put({
      id: 'bill-wifi',
      userId: 'u1',
      title: 'Airtel Fiber',
      amount: 999,
      dueDay: 5,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const first = await executeBillMarkPaidAction({
      db,
      userId: 'u1',
      alertId: 'alert-bill-wifi',
      billId: 'bill-wifi',
      title: 'Airtel Fiber',
      amount: 999,
      todayIso: '2026-12-02',
    });
    expect(first.created).toBe(true);
    expect((await db.financeAccounts.get('acc-1'))?.balance).toBe(9001);
    expect((await db.financeRecurringBills.get('bill-wifi'))?.lastPaidAt).toBeTruthy();

    const second = await executeBillMarkPaidAction({
      db,
      userId: 'u1',
      alertId: 'alert-bill-wifi',
      billId: 'bill-wifi',
      title: 'Airtel Fiber',
      amount: 999,
      todayIso: '2026-12-02',
    });
    expect(second.created).toBe(false);
  });

  it('executeSnoozeNotificationAction schedules 1h habit and 1d bill reminders', async () => {
    const scheduleNotificationAsync = vi.fn().mockResolvedValue('notif-id');
    const mockApi: AlertNotificationsAdapter = {
      setNotificationChannelAsync: vi.fn(),
      scheduleNotificationAsync,
    };

    await executeSnoozeNotificationAction({
      title: 'Meditate',
      body: '10m session',
      kind: 'habit',
      data: { habitId: 'h-1' },
      delayMinutes: 60,
      notificationsImpl: mockApi,
    });
    expect(scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ categoryIdentifier: HABIT_REMINDER_CATEGORY_ID }),
        trigger: expect.objectContaining({ seconds: 3600, channelId: HABIT_REMINDERS_CHANNEL_ID }),
      })
    );

    await executeSnoozeNotificationAction({
      title: 'Rent Due',
      body: 'Due in 2 days',
      kind: 'bill',
      data: { billId: 'b-1' },
      delayMinutes: 24 * 60,
      notificationsImpl: mockApi,
    });
    expect(scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ categoryIdentifier: BILL_REMINDER_CATEGORY_ID }),
        trigger: expect.objectContaining({ seconds: 86400, channelId: BILL_REMINDERS_CHANNEL_ID }),
      })
    );
  });

  it('executePendingNativeAction handles POMODORO_COMPLETE_HABIT and registers categories', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.habits.put({
      id: 'h-focus',
      userId: 'u1',
      name: 'Reading',
      icon: '📖',
      archived: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const ok = await executePendingNativeAction(
      db,
      {
        actionId: 'pomodoro_complete_h-focus_1',
        kind: 'POMODORO_COMPLETE_HABIT',
        habitId: 'h-focus',
      },
      'u1'
    );
    expect(ok).toBe(true);
    expect((await db.completions.getAll())[0].completed).toBe(true);

    const setNotificationCategoryAsync = vi.fn().mockResolvedValue(undefined);
    const registered = await ensureNotificationActionCategories({
      setNotificationChannelAsync: vi.fn(),
      setNotificationCategoryAsync,
      scheduleNotificationAsync: vi.fn(),
    });
    expect(registered).toBe(true);
    expect(setNotificationCategoryAsync).toHaveBeenCalledTimes(2);
  });
  it('commits a retried background payment once against its selected account', async () => {
    const db = createMemoryDatabaseAdapter();
    await db.financeAccounts.bulkAdd([
      { id: 'default', userId: 'u1', balance: 1000, isDefault: true },
      { id: 'selected', userId: 'u1', balance: 500 },
    ]);
    await db.emiTrackers.add({ id: 'emi', userId: 'u1', paidMonths: 1, tenureMonths: 2 });
    const params = { db, userId: 'u1', title: 'Payment', amount: 100, alertId: 'a',
      accountId: 'selected', emiId: 'emi', dueDate: '2026-12-01' };
    const results = await Promise.all([executeBillMarkPaidAction(params), executeBillMarkPaidAction(params)]);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await db.financeTransactions.count()).toBe(1);
    expect((await db.financeAccounts.get('default'))?.balance).toBe(1000);
    expect((await db.financeAccounts.get('selected'))?.balance).toBe(400);
    expect(await db.emiTrackers.get('emi')).toMatchObject({ paidMonths: 2, status: 'completed', lastPaidMonthKey: '2026-12' });
  });

});
