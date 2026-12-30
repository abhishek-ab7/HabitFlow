import { readFinanceSummaryPreferences } from './finance-privacy-preferences';
import {
  computeUnified3DayAlerts,
  formatINR,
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
import type { LocalDatabaseAdapter } from '@habitflow/storage';

export const BIOMETRIC_LOCK_KV_KEY = 'habitflow_finance_biometric_lock';
export const ALERTS_ENABLED_KV_KEY = 'habitflow_smart_alerts_enabled';
export const FINANCE_ALERTS_CHANNEL_ID = 'finance_alerts';
export const HABITS_SUNDAY_RESET_CHANNEL_ID = 'habits_sunday_reset';
export const UPI_CONFIRM_CHANNEL_ID = 'habitflow_upi_confirm';
export const HABIT_REMINDERS_CHANNEL_ID = 'habitflow_habit_reminders';
export const BILL_REMINDERS_CHANNEL_ID = 'habitflow_bill_reminders';
export const POMODORO_ONGOING_CHANNEL_ID = 'habitflow_pomodoro_ongoing';

export const HABIT_REMINDER_CATEGORY_ID = 'HABIT_REMINDER';
export const BILL_REMINDER_CATEGORY_ID = 'BILL_REMINDER';
export const HABIT_ACTION_DONE = 'HABIT_DONE';
export const HABIT_ACTION_SNOOZE_1H = 'HABIT_SNOOZE_1H';
export const BILL_ACTION_MARK_PAID = 'BILL_MARK_PAID';
export const BILL_ACTION_SNOOZE_1D = 'BILL_SNOOZE_1D';

export interface NotificationActionButton {
  identifier: string;
  buttonTitle: string;
  options?: { opensAppToForeground?: boolean; isDestructive?: boolean };
}

export interface AlertNotificationsAdapter {
  setNotificationChannelAsync: (
    channelId: string,
    channel: { name: string; description?: string; importance: number; vibrationPattern?: number[]; sound?: string | null }
  ) => Promise<unknown>;
  setNotificationCategoryAsync?: (
    identifier: string,
    actions: NotificationActionButton[]
  ) => Promise<unknown>;
  scheduleNotificationAsync: (request: {
    content: {
      title: string;
      body: string;
      sound?: boolean | string;
      categoryIdentifier?: string;
      data?: Record<string, unknown>;
    };
    trigger:
      | null
      | { channelId: string }
      | { type: unknown; seconds: number; channelId?: string }
      | { type: unknown; weekday: number; hour: number; minute: number; channelId?: string };
  }) => Promise<string>;
  AndroidImportance?: { HIGH: number; DEFAULT: number; LOW?: number };
  SchedulableTriggerInputTypes?: { WEEKLY: unknown; TIME_INTERVAL?: unknown };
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

export async function getDefaultNotifications(): Promise<AlertNotificationsAdapter | null> {
  if (cachedNotifications) return cachedNotifications;
  try {
    cachedNotifications = (await import('expo-notifications')) as unknown as AlertNotificationsAdapter;
    return cachedNotifications;
  } catch {
    return null;
  }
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
  if (alert.kind === 'streak_recovery') return HABIT_REMINDERS_CHANNEL_ID;
  if (isBillLikeAlert(alert)) return BILL_REMINDERS_CHANNEL_ID;
  return FINANCE_ALERTS_CHANNEL_ID;
}

function isBillLikeAlert(alert: UnifiedAdvanceAlert): boolean {
  return (
    alert.kind === 'bill' ||
    alert.kind === 'emi' ||
    alert.kind === 'credit_card' ||
    alert.kind === 'commitment'
  );
}

function getCategoryForAlert(alert: UnifiedAdvanceAlert): string | undefined {
  if (alert.kind === 'streak_recovery') return HABIT_REMINDER_CATEGORY_ID;
  if (isBillLikeAlert(alert)) return BILL_REMINDER_CATEGORY_ID;
  return undefined;
}

export async function ensureNotificationActionCategories(
  notificationsImpl?: AlertNotificationsAdapter | null
): Promise<boolean> {
  const api = notificationsImpl ?? (await getDefaultNotifications());
  if (!api?.setNotificationCategoryAsync) return false;
  try {
    await api.setNotificationCategoryAsync(HABIT_REMINDER_CATEGORY_ID, [
      { identifier: HABIT_ACTION_DONE, buttonTitle: 'Done', options: { opensAppToForeground: false } },
      { identifier: HABIT_ACTION_SNOOZE_1H, buttonTitle: 'Snooze 1h', options: { opensAppToForeground: false } },
    ]);
    await api.setNotificationCategoryAsync(BILL_REMINDER_CATEGORY_ID, [
      { identifier: BILL_ACTION_MARK_PAID, buttonTitle: 'Mark Paid', options: { opensAppToForeground: false } },
      { identifier: BILL_ACTION_SNOOZE_1D, buttonTitle: 'Snooze 1d', options: { opensAppToForeground: false } },
    ]);
    return true;
  } catch {
    return false;
  }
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
    await api.setNotificationChannelAsync(UPI_CONFIRM_CHANNEL_ID, {
      name: 'UPI & Bank SMS Confirm',
      description: 'Instant confirmation prompts for captured UPI and bank alerts',
      importance: api.AndroidImportance?.HIGH ?? 4,
      sound: 'default',
    });
    await api.setNotificationChannelAsync(HABIT_REMINDERS_CHANNEL_ID, {
      name: 'Habit Reminders',
      description: 'Interactive habit reminders with Done and Snooze actions',
      importance: api.AndroidImportance?.HIGH ?? 4,
      sound: 'default',
    });
    await api.setNotificationChannelAsync(BILL_REMINDERS_CHANNEL_ID, {
      name: 'Bill & EMI Reminders',
      description: 'Upcoming bill and EMI alerts with Mark Paid and Snooze actions',
      importance: api.AndroidImportance?.HIGH ?? 4,
      sound: 'default',
    });
    await api.setNotificationChannelAsync(POMODORO_ONGOING_CHANNEL_ID, {
      name: 'Focus Timer',
      description: 'Persistent focus and urge-surf timer controls',
      importance: api.AndroidImportance?.LOW ?? 2,
      sound: null,
    });
    await ensureNotificationActionCategories(api);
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
  const ownership = { includeUnowned: true };
  const [
    ccRows, accRows, emiRows, comRows, billRows, txRows,
    taskRows, supInvRows, supLogRows, catRows, habitRows, compRows,
  ] = await Promise.all([
    db.getTable<CreditCardStatement>('creditCardStatements').getActive(userId, ownership),
    db.getTable<FinanceAccount>('financeAccounts').getActive(userId, ownership),
    db.getTable<EmiTracker>('emiTrackers').getActive(userId, ownership),
    db.getTable<MonthlyCommitment>('monthlyCommitments').getActive(userId, ownership),
    db.getTable<FinanceRecurringBill>('financeRecurringBills').getActive(userId, ownership),
    db.getTable<FinanceTransaction>('financeTransactions').getActive(userId, ownership),
    db.getTable<Task>('tasks').getActive(userId, ownership),
    fitnessEnabled ? db.getTable<SupplementInventory>('supplementInventory').getActive(userId, ownership) : Promise.resolve([]),
    fitnessEnabled ? db.getTable<SupplementLog>('supplementLogs').getActive(userId, ownership) : Promise.resolve([]),
    db.getTable<FinanceCategory>('financeCategories').getActive(userId, ownership),
    db.getTable<Habit>('habits').getActive(userId, ownership),
    db.getTable<HabitCompletion>('completions').getActive(userId, ownership),
  ]);

  const alerts = computeUnified3DayAlerts({
    todayIso: resolvedToday,
    creditCardStatements: ccRows,
    accounts: accRows,
    emiTrackers: emiRows,
    commitments: comRows,
    recurringBills: billRows,
    transactions: txRows,
    tasks: taskRows,
    supplementInventory: supInvRows,
    supplementLogs: supLogRows,
    categories: catRows,
    habits: habitRows,
    habitCompletions: compRows,
  });

  const api = notificationsImpl ?? (await getDefaultNotifications());
  let notifiedCount = 0;
  const financeLocked = await Promise.resolve(kv.getItem(BIOMETRIC_LOCK_KV_KEY))
    .then((value) => value === 'true', () => true);

  const financeSummaries = await readFinanceSummaryPreferences(kv, userId ?? "local-user");
  if (api?.scheduleNotificationAsync && alerts.length > 0) {
    await ensureAlertNotificationChannels(api);
    for (const alert of alerts) {
      if (!isHighSignalAlert(alert)) continue;
      const dedupeKey = `habitflow_alert_sent_${alert.id}_${resolvedToday}`;
      if (await kv.getItem(dedupeKey)) continue;
      const redact = financeLocked && isBillLikeAlert(alert);
      try {
        await api.scheduleNotificationAsync({
          content: {
            title: redact ? "Finance reminder" : alert.title,
            body: redact
              ? (financeSummaries.reminders && alert.amount !== undefined
                ? 'Upcoming payment ' + formatINR(alert.amount)
                : 'Open HabitFlow to review your upcoming payment.')
              : alert.subtitle,
            sound: true,
            categoryIdentifier: redact ? undefined : getCategoryForAlert(alert),
            data: redact ? { href: "/finance" } : {
              alertId: alert.id,
              kind: alert.kind,
              href: alert.href,
              title: alert.title,
              subtitle: alert.subtitle,
              dueDate: alert.dueDate,
              amount: alert.amount,
            },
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
