import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import { AppRegistry, Platform } from 'react-native';
import { openAndroidHabitFlowDb } from '../db';
import {
  BILL_ACTION_MARK_PAID,
  BILL_ACTION_SNOOZE_1D,
  HABIT_ACTION_DONE,
  HABIT_ACTION_SNOOZE_1H,
} from './alert-notifications';
import {
  executeBillMarkPaidAction,
  executeHabitDoneAction,
  executePendingNativeAction,
  executeSnoozeNotificationAction,
  type PendingNativeActionPayload,
} from './notification-actions';
import { getAutomationNativeModule } from './automation-bridge';
import { refreshAllWidgets } from './widget-refresh';

let initialized = false;

async function withHeadlessDb<T>(fn: (db: ReturnType<typeof openAndroidHabitFlowDb>['db'], userId: string) => Promise<T>): Promise<T> {
  const handle = openAndroidHabitFlowDb();
  const owner = await handle.kv.getItem(ACTIVE_USER_KV_KEY);
  return fn(handle.db, owner ?? 'local-user');
}

export async function replayQueuedNativeActions(): Promise<number> {
  if (Platform.OS !== 'android') return 0;
  const mod = getAutomationNativeModule();
  if (!mod) return 0;

  let actions: PendingNativeActionPayload[] = [];
  try {
    actions = JSON.parse(mod.drainPendingNotificationActions() || '[]');
  } catch {
    return 0;
  }
  if (!Array.isArray(actions) || actions.length === 0) return 0;

  let processed = 0;
  await withHeadlessDb(async (db, userId) => {
    for (const action of actions) {
      if (!action?.actionId) continue;
      try {
        await executePendingNativeAction(db, action, userId);
        mod.ackPendingNotificationAction(action.actionId);
        processed += 1;
      } catch {
        // Leave unacked for retry on next wake.
      }
    }
  });

  if (processed > 0) {
    await refreshAllWidgets();
  }
  return processed;
}

export async function handleNotificationResponseAction(
  actionIdentifier: string,
  data: Record<string, unknown>
): Promise<boolean> {
  if (actionIdentifier === HABIT_ACTION_DONE && typeof data.habitId === 'string') {
    await withHeadlessDb((db, userId) => executeHabitDoneAction({ db, userId, habitId: data.habitId as string }));
    await refreshAllWidgets();
    return true;
  }

  if (actionIdentifier === HABIT_ACTION_SNOOZE_1H) {
    await executeSnoozeNotificationAction({
      title: String(data.title ?? 'Habit Reminder'),
      body: String(data.subtitle ?? 'Snoozed 1 hour — tap Done when complete.'),
      kind: 'habit',
      data,
      delayMinutes: 60,
    });
    return true;
  }

  if (actionIdentifier === BILL_ACTION_MARK_PAID) {
    await withHeadlessDb((db, userId) =>
      executeBillMarkPaidAction({
        db, userId,
        alertId: String(data.alertId ?? ''),
        title: String(data.title ?? 'Bill Payment'),
        amount: Number(data.amount ?? 0),
        billId: typeof data.billId === 'string' ? data.billId : undefined,
        emiId: typeof data.emiId === 'string' ? data.emiId : undefined,
        accountId: typeof data.accountId === 'string' ? data.accountId : undefined,
        dueDate: typeof data.dueDate === 'string' ? data.dueDate : undefined,
      })
    );
    await refreshAllWidgets();
    return true;
  }

  if (actionIdentifier === BILL_ACTION_SNOOZE_1D) {
    await executeSnoozeNotificationAction({
      title: String(data.title ?? 'Bill Due Reminder'),
      body: String(data.subtitle ?? 'Snoozed 1 day — tap Mark Paid once settled.'),
      kind: 'bill',
      data,
      delayMinutes: 24 * 60,
    });
    return true;
  }

  return false;
}

export function registerHabitFlowAutomationTasks(): void {
  if (initialized || Platform.OS !== 'android') return;
  initialized = true;

  AppRegistry.registerHeadlessTask('HabitFlowNotificationAction', () => async (taskData: Record<string, unknown>) => {
    const actionId = typeof taskData?.actionId === 'string' ? taskData.actionId : '';
    const kind = taskData?.kind;
    if (!actionId || (kind !== 'UPI_APPROVE' && kind !== 'POMODORO_COMPLETE_HABIT')) {
      await replayQueuedNativeActions();
      return;
    }

    const payload: PendingNativeActionPayload = {
      actionId,
      kind,
      eventId: typeof taskData.eventId === 'string' ? taskData.eventId : undefined,
      amount: typeof taskData.amount === 'number' ? taskData.amount : Number(taskData.amount ?? 0),
      merchant: typeof taskData.merchant === 'string' ? taskData.merchant : undefined,
      type: taskData.type === 'income' ? 'income' : 'expense',
      snippet: typeof taskData.snippet === 'string' ? taskData.snippet : undefined,
      habitId: typeof taskData.habitId === 'string' ? taskData.habitId : undefined,
    };

    await withHeadlessDb((db, userId) => executePendingNativeAction(db, payload, userId));
    getAutomationNativeModule()?.ackPendingNotificationAction(actionId);
    await refreshAllWidgets();
  });

  void import('expo-notifications').then((Notifications) => {
    Notifications.addNotificationResponseReceivedListener((response) => {
      const actionId = response.actionIdentifier;
      const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
      void handleNotificationResponseAction(actionId, data);
    });
  }).catch(() => {});
}
