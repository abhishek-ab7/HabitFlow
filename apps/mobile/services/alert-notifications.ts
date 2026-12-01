import {
  computeUnified3DayAlerts,
  getLocalIsoDate,
  type CreditCardStatement,
  type EmiTracker,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceRecurringBill,
  type FinanceTransaction,
  type Habit,
  type HabitCompletion,
  type KeyValueStorageAdapter,
  type MonthlyCommitment,
  type SupplementInventory,
  type SupplementLog,
  type Task,
  type UnifiedAdvanceAlert,
} from '@habitflow/core';
import type { LocalDatabaseAdapter, StorageRecord } from '@habitflow/storage';

export const BIOMETRIC_LOCK_KV_KEY = 'habitflow_finance_biometric_lock';
export const ALERTS_ENABLED_KV_KEY = 'habitflow_smart_alerts_enabled';
export const FINANCE_ALERTS_CHANNEL_ID = 'finance_alerts';
export const HABITS_SUNDAY_RESET_CHANNEL_ID = 'habits_sunday_reset';

export interface AlertNotificationsAdapter {
  setNotificationChannelAsync: (
    channelId: string,
    channel: { name: string; description?: string; importance: number; vibrationPattern?: number[]; sound?: string | null }
  ) => Promise<unknown>;
  scheduleNotificationAsync: (request: {
    content: { title: string; body: string; sound?: boolean | string; data?: Record<string, unknown> };
    trigger: null | { channelId: string } | { type: unknown; weekday: number; hour: number; minute: number; channelId?: string };
  }) => Promise<string>;
  AndroidImportance?: { HIGH: number; DEFAULT: number };
  SchedulableTriggerInputTypes?: { WEEKLY: unknown };
}

export interface RunAndroidAlertScanParams {
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  userId?: string | null;
  todayIso?: string;
  fitnessEnabled?: boolean;
  notificationsImpl?: AlertNotificationsAdapter | null;
}

export interface RunAndroidAlertScanResult {
  totalAlerts: number;
  notifiedCount: number;
  alerts: UnifiedAdvanceAlert[];
}

let cachedNotifications: AlertNotificationsAdapter | null = null;

async function getDefaultNotifications(): Promise<AlertNotificationsAdapter | null> {
  if (cachedNotifications) return cachedNotifications;
  try {
    cachedNotifications = (await import('expo-notifications')) as unknown as AlertNotificationsAdapter;
    return cachedNotifications;
  } catch {
    return null;
  }
}

function filterActiveRecords<T>(rows: StorageRecord[], userId?: string | null): T[] {
  return rows.filter((row) => {
    if (row.deletedAt) return false;
    if (!userId) return true;
    const owner = (row.userId ?? row.user_id) as string | undefined;
    return !owner || owner === userId;
  }) as unknown as T[];
}

function isHighSignalAlert(alert: UnifiedAdvanceAlert): boolean {
  return (
    alert.severity === 'critical' ||
    alert.kind === 'streak_recovery' ||
    alert.kind === 'envelope_80_pct' ||
    alert.daysUntil <= 1
  );
}

function getChannelForAlert(alert: UnifiedAdvanceAlert): string {
  return alert.kind === 'streak_recovery' ? HABITS_SUNDAY_RESET_CHANNEL_ID : FINANCE_ALERTS_CHANNEL_ID;
}

export async function ensureAlertNotificationChannels(
  notificationsImpl?: AlertNotificationsAdapter | null
): Promise<boolean> {
  const api = notificationsImpl ?? (await getDefaultNotifications());
  if (!api?.setNotificationChannelAsync) return false;
  try {
    await api.setNotificationChannelAsync(FINANCE_ALERTS_CHANNEL_ID, {
      name: 'Finance & Bill Alerts',
      description: 'Bills, Credit Cards due within 3 days, and 80% budget envelope warnings',
      importance: api.AndroidImportance?.HIGH ?? 4,
      vibrationPattern: [0, 250, 200, 250],
      sound: 'default',
    });
    await api.setNotificationChannelAsync(HABITS_SUNDAY_RESET_CHANNEL_ID, {
      name: 'Streak Recovery & Sunday Reset',
      description: 'Streak recovery nudges and Weekly Sunday Reset reminders',
      importance: api.AndroidImportance?.DEFAULT ?? 3,
      sound: 'default',
    });
    return true;
  } catch {
    return false;
  }
}

export async function runAndroidAlertScan({
  db,
  kv,
  userId,
  todayIso,
  fitnessEnabled = true,
  notificationsImpl,
}: RunAndroidAlertScanParams): Promise<RunAndroidAlertScanResult> {
  const resolvedToday = todayIso || getLocalIsoDate();
  const [
    ccRows, accRows, emiRows, comRows, billRows, txRows,
    taskRows, supInvRows, supLogRows, catRows, habitRows, compRows,
  ] = await Promise.all([
    db.creditCardStatements.getAll(),
    db.financeAccounts.getAll(),
    db.emiTrackers.getAll(),
    db.monthlyCommitments.getAll(),
    db.financeRecurringBills.getAll(),
    db.financeTransactions.getAll(),
    db.tasks.getAll(),
    fitnessEnabled ? db.supplementInventory.getAll() : Promise.resolve([]),
    fitnessEnabled ? db.supplementLogs.getAll() : Promise.resolve([]),
    db.financeCategories.getAll(),
    db.habits.getAll(),
    db.completions.getAll(),
  ]);

  const alerts = computeUnified3DayAlerts({
    todayIso: resolvedToday,
    creditCardStatements: filterActiveRecords<CreditCardStatement>(ccRows, userId),
    accounts: filterActiveRecords<FinanceAccount>(accRows, userId),
    emiTrackers: filterActiveRecords<EmiTracker>(emiRows, userId),
    commitments: filterActiveRecords<MonthlyCommitment>(comRows, userId),
    recurringBills: filterActiveRecords<FinanceRecurringBill>(billRows, userId),
    transactions: filterActiveRecords<FinanceTransaction>(txRows, userId),
    tasks: filterActiveRecords<Task>(taskRows, userId),
    supplementInventory: filterActiveRecords<SupplementInventory>(supInvRows, userId),
    supplementLogs: filterActiveRecords<SupplementLog>(supLogRows, userId),
    categories: filterActiveRecords<FinanceCategory>(catRows, userId),
    habits: filterActiveRecords<Habit>(habitRows, userId),
    habitCompletions: filterActiveRecords<HabitCompletion>(compRows, userId),
  });

  const api = notificationsImpl ?? (await getDefaultNotifications());
  let notifiedCount = 0;

  if (api?.scheduleNotificationAsync && alerts.length > 0) {
    await ensureAlertNotificationChannels(api);
    for (const alert of alerts) {
      if (!isHighSignalAlert(alert)) continue;
      const dedupeKey = `habitflow_alert_sent_${alert.id}_${resolvedToday}`;
      if (await kv.getItem(dedupeKey)) continue;
      try {
        await api.scheduleNotificationAsync({
          content: {
            title: alert.title,
            body: alert.subtitle,
            sound: true,
            data: { alertId: alert.id, kind: alert.kind, href: alert.href },
          },
          trigger: { channelId: getChannelForAlert(alert) },
        });
        await kv.setItem(dedupeKey, new Date().toISOString());
        notifiedCount += 1;
      } catch {
        // Ignore individual dispatch failure so remaining alerts still process
      }
    }
  }

  return { totalAlerts: alerts.length, notifiedCount, alerts };
}

export async function scheduleSundayResetReminder(
  notificationsImpl?: AlertNotificationsAdapter | null
): Promise<string | null> {
  const api = notificationsImpl ?? (await getDefaultNotifications());
  if (!api?.scheduleNotificationAsync) return null;
  await ensureAlertNotificationChannels(api);
  try {
    return await api.scheduleNotificationAsync({
      content: {
        title: 'Weekly Sunday Reset',
        body: 'Review your habits, bills, and goals for the week ahead.',
        sound: true,
        data: { kind: 'sunday_reset', href: '/habits' },
      },
      trigger: {
        type: api.SchedulableTriggerInputTypes?.WEEKLY ?? 'weekly',
        weekday: 1,
        hour: 19,
        minute: 0,
        channelId: HABITS_SUNDAY_RESET_CHANNEL_ID,
      },
    });
  } catch {
    return null;
  }
}
