import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import React from 'react';
import { Platform } from 'react-native';

export async function refreshAllWidgets(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const [{ requestWidgetUpdate }, { openAndroidHabitFlowDb }, widgetBridge, widgets] =
      await Promise.all([
        import('react-native-android-widget'),
        import('../db'),
        import('./widget-data-bridge'),
        import('../widgets'),
      ]);

    const { db, kv } = openAndroidHabitFlowDb();
    const userId = (await kv.getItem(ACTIVE_USER_KV_KEY)) ?? 'local-user';
    const [habitsSnapshot, safeSpendSnapshot] = await Promise.all([
      widgetBridge.getHabitsWidgetSnapshot({ db, userId }),
      widgetBridge.getSafeSpendWidgetSnapshot({ db, kv, userId }),
    ]);

    await Promise.allSettled([
      requestWidgetUpdate({
        widgetName: 'HabitsWidget',
        renderWidget: () => React.createElement(widgets.HabitsWidget, { snapshot: habitsSnapshot }),
      }),
      requestWidgetUpdate({
        widgetName: 'SafeSpendWidget',
        renderWidget: () =>
          React.createElement(widgets.SafeSpendWidget, { snapshot: safeSpendSnapshot }),
      }),
      requestWidgetUpdate({
        widgetName: 'QuickExpenseWidget',
        renderWidget: () =>
          React.createElement(widgets.QuickExpenseWidget, { snapshot: safeSpendSnapshot }),
      }),
    ]);
  } catch {
    // Non-fatal: widgets refresh on next scheduled interval.
  }
}
