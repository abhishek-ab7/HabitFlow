import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStorageAdapter } from '@habitflow/core';
import { createMemoryDatabaseAdapter } from '@habitflow/storage';
import {
  ALERTS_ENABLED_KV_KEY,
  BIOMETRIC_LOCK_KV_KEY,
  BILL_REMINDERS_CHANNEL_ID,
  BILL_REMINDER_CATEGORY_ID,
  FINANCE_ALERTS_CHANNEL_ID,
  HABITS_SUNDAY_RESET_CHANNEL_ID,
  ensureAlertNotificationChannels,
  runAndroidAlertScan,
  scheduleSundayResetReminder,
  type AlertNotificationsAdapter,
} from '../alert-notifications';

function createMemoryKv(): KeyValueStorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function createMockNotifications(): {
  adapter: AlertNotificationsAdapter;
  setChannel: ReturnType<typeof vi.fn>;
  schedule: ReturnType<typeof vi.fn>;
} {
  let seq = 0;
  const setChannel = vi.fn(async () => undefined);
  const schedule = vi.fn(async () => `alert-notif-${++seq}`);
  const adapter: AlertNotificationsAdapter = {
    setNotificationChannelAsync: setChannel,
    scheduleNotificationAsync: schedule,
    AndroidImportance: { HIGH: 4, DEFAULT: 3 },
    SchedulableTriggerInputTypes: { WEEKLY: 'weekly' },
  };
  return { adapter, setChannel, schedule };
}

describe('alert-notifications service (Android)', () => {
  it('exports canonical KV keys and creates finance_alerts & habits_sunday_reset channels', async () => {
    expect(BIOMETRIC_LOCK_KV_KEY).toBe('habitflow_finance_biometric_lock');
    expect(ALERTS_ENABLED_KV_KEY).toBe('habitflow_smart_alerts_enabled');

    const { adapter, setChannel } = createMockNotifications();
    const ok = await ensureAlertNotificationChannels(adapter);

    expect(ok).toBe(true);
    expect(setChannel).toHaveBeenCalledTimes(6);
    expect(setChannel).toHaveBeenCalledWith(
      FINANCE_ALERTS_CHANNEL_ID,
      expect.objectContaining({ importance: 4, sound: 'default' })
    );
    expect(setChannel).toHaveBeenCalledWith(
      HABITS_SUNDAY_RESET_CHANNEL_ID,
      expect.objectContaining({ importance: 3, sound: 'default' })
    );
  });

  it('dispatches notifications for due credit card statement & recurring bill and deduplicates same-day scans', async () => {
    const db = createMemoryDatabaseAdapter();
    const kv = createMemoryKv();
    const { adapter, schedule } = createMockNotifications();
    const todayIso = '2026-04-10';

    await db.financeAccounts.put({
      id: 'acc-cc-1',
      userId: 'user-1',
      name: 'HDFC Millennia',
      type: 'credit_card',
      balance: -18500,
      creditLimit: 100000,
      archived: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-04-01T00:00:00.000Z',
    });

    await db.creditCardStatements.put({
      id: 'stmt-1',
      userId: 'user-1',
      accountId: 'acc-cc-1',
      cycleKey: '2026-04',
      statementDate: '2026-03-25',
      dueDate: '2026-04-11',
      totalDue: 18500,
      remainingDue: 18500,
      status: 'unpaid',
      createdAt: '2026-03-25T00:00:00.000Z',
      updatedAt: '2026-03-25T00:00:00.000Z',
    });

    // Bill due today (daysUntil = 0 -> critical -> notified)
    await db.financeRecurringBills.put({
      id: 'bill-today',
      userId: 'user-1',
      name: 'Fiber Broadband',
      amount: 999,
      cadence: 'monthly',
      dueDayOfMonth: 10,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    // Bill due in 3 days (daysUntil = 3, severity = info -> returned in alerts, not high-signal)
    await db.financeRecurringBills.put({
      id: 'bill-3d',
      userId: 'user-1',
      name: 'Cloud Storage',
      amount: 199,
      cadence: 'monthly',
      dueDayOfMonth: 13,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    const firstScan = await runAndroidAlertScan({
      db,
      kv,
      userId: 'user-1',
      todayIso,
      fitnessEnabled: false,
      notificationsImpl: adapter,
    });

    expect(firstScan.totalAlerts).toBe(3);
    expect(firstScan.notifiedCount).toBe(2);
    expect(schedule).toHaveBeenCalledTimes(2);
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          title: expect.stringContaining('HDFC Millennia'),
          categoryIdentifier: BILL_REMINDER_CATEGORY_ID,
        }),
        trigger: { channelId: BILL_REMINDERS_CHANNEL_ID },
      })
    );
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          title: expect.stringContaining('Fiber Broadband'),
          categoryIdentifier: BILL_REMINDER_CATEGORY_ID,
        }),
        trigger: { channelId: BILL_REMINDERS_CHANNEL_ID },
      })
    );

    // Second scan on the same day must dispatch 0 duplicate notifications
    const secondScan = await runAndroidAlertScan({
      db,
      kv,
      userId: 'user-1',
      todayIso,
      fitnessEnabled: false,
      notificationsImpl: adapter,
    });

    expect(secondScan.totalAlerts).toBe(3);
    expect(secondScan.notifiedCount).toBe(0);
    expect(schedule).toHaveBeenCalledTimes(2);
  });

  it('schedules weekly Sunday 19:00 reminder on habits_sunday_reset channel', async () => {
    const { adapter, schedule } = createMockNotifications();
    const id = await scheduleSundayResetReminder(adapter);

    expect(id).toBe('alert-notif-1');
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({
          title: 'Weekly Sunday Reset',
        }),
        trigger: {
          type: 'weekly',
          weekday: 1,
          hour: 19,
          minute: 0,
          channelId: HABITS_SUNDAY_RESET_CHANNEL_ID,
        },
      })
    );
  });
});
