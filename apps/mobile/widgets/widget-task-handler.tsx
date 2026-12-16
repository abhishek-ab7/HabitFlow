import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import React from 'react';
import {
  registerWidgetTaskHandler,
  type WidgetTaskHandlerProps,
} from 'react-native-android-widget';
import { openAndroidHabitFlowDb, type AndroidHabitFlowDbHandle } from '../db';
import {
  getHabitsWidgetSnapshot,
  getSafeSpendWidgetSnapshot,
  handleWidgetHabitToggle,
  handleWidgetQuickExpense,
} from '../services/widget-data-bridge';
import { HabitsWidget } from './HabitsWidget';
import { QuickCaptureWidget } from './QuickCaptureWidget';
import { QuickExpenseWidget } from './QuickExpenseWidget';
import { SafeSpendWidget } from './SafeSpendWidget';

export const HABITS_WIDGET_NAME = 'HabitsWidget';
export const SAFE_SPEND_WIDGET_NAME = 'SafeSpendWidget';
export const QUICK_CAPTURE_WIDGET_NAME = 'QuickCaptureWidget';
export const QUICK_EXPENSE_WIDGET_NAME = 'QuickExpenseWidget';

export const TOGGLE_HABIT_CLICK_ACTION = 'TOGGLE_HABIT';
export const QUICK_EXPENSE_CLICK_ACTION = 'QUICK_EXPENSE';

async function withAndroidWidgetDb<T>(
  fn: (handle: AndroidHabitFlowDbHandle & { userId: string }) => Promise<T>
): Promise<T> {
  const handle = openAndroidHabitFlowDb();
  const userId = (await handle.kv.getItem(ACTIVE_USER_KV_KEY)) ?? 'local-user';
  return fn({ ...handle, userId });
}

async function renderWidgetByName(
  widgetName: string,
  renderWidget: WidgetTaskHandlerProps['renderWidget']
): Promise<void> {
  if (widgetName === QUICK_CAPTURE_WIDGET_NAME) {
    renderWidget(<QuickCaptureWidget />);
    return;
  }

  if (widgetName === HABITS_WIDGET_NAME) {
    const snapshot = await withAndroidWidgetDb(({ db, userId }) =>
      getHabitsWidgetSnapshot({ db, userId })
    );
    renderWidget(<HabitsWidget snapshot={snapshot} />);
    return;
  }

  if (widgetName === SAFE_SPEND_WIDGET_NAME) {
    const snapshot = await withAndroidWidgetDb(({ db, kv, userId }) =>
      getSafeSpendWidgetSnapshot({ db, kv, userId })
    );
    renderWidget(<SafeSpendWidget snapshot={snapshot} />);
    return;
  }

  if (widgetName === QUICK_EXPENSE_WIDGET_NAME) {
    const snapshot = await withAndroidWidgetDb(({ db, kv, userId }) =>
      getSafeSpendWidgetSnapshot({ db, kv, userId })
    );
    renderWidget(<QuickExpenseWidget snapshot={snapshot} />);
  }
}

/**
 * Android headless task handler for `react-native-android-widget`.
 * Handles `WIDGET_ADDED`, `WIDGET_UPDATE`, `WIDGET_RESIZED`, and `WIDGET_CLICK`
 * (`TOGGLE_HABIT` flips today's habit completion directly in SQLite and re-renders).
 */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetInfo, widgetAction, clickAction, clickActionData, renderWidget } = props;

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      if (
        clickAction === QUICK_EXPENSE_CLICK_ACTION &&
        typeof clickActionData?.amount === 'number' &&
        clickActionData.amount > 0
      ) {
        const updatedSnapshot = await withAndroidWidgetDb(({ db, kv, userId }) =>
          handleWidgetQuickExpense({
            db,
            kv,
            userId,
            amount: Number(clickActionData.amount),
            label: typeof clickActionData.label === 'string' ? clickActionData.label : undefined,
          })
        );
        renderWidget(<QuickExpenseWidget snapshot={updatedSnapshot} />);
        return;
      }
      await renderWidgetByName(widgetInfo.widgetName, renderWidget);
      break;
    }

    case 'WIDGET_CLICK': {
      if (
        clickAction === TOGGLE_HABIT_CLICK_ACTION &&
        typeof clickActionData?.habitId === 'string' &&
        clickActionData.habitId.length > 0
      ) {
        const habitId = clickActionData.habitId;
        const updatedSnapshot = await withAndroidWidgetDb(({ db, userId }) =>
          handleWidgetHabitToggle({ db, userId, habitId })
        );
        renderWidget(<HabitsWidget snapshot={updatedSnapshot} />);
        return;
      }
      if (
        clickAction === QUICK_EXPENSE_CLICK_ACTION &&
        typeof clickActionData?.amount === 'number' &&
        clickActionData.amount > 0
      ) {
        const updatedSnapshot = await withAndroidWidgetDb(({ db, kv, userId }) =>
          handleWidgetQuickExpense({
            db,
            kv,
            userId,
            amount: Number(clickActionData.amount),
            label: typeof clickActionData.label === 'string' ? clickActionData.label : undefined,
          })
        );
        renderWidget(<QuickExpenseWidget snapshot={updatedSnapshot} />);
        return;
      }
      await renderWidgetByName(widgetInfo.widgetName, renderWidget);
      break;
    }

    case 'WIDGET_DELETED':
    default:
      break;
  }
}

/**
 * Registers the HabitFlow Android home screen widget headless task handler.
 */
export function registerHabitFlowWidgets(): void {
  registerWidgetTaskHandler(widgetTaskHandler);
}
