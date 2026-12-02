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

    const handle = openAndroidHabitFlowDb();
    try {
      const [habitsSnapshot, safeSpendSnapshot] = await Promise.all([
        widgetBridge.getHabitsWidgetSnapshot({ db: handle.db }),
        widgetBridge.getSafeSpendWidgetSnapshot({ db: handle.db, kv: handle.kv }),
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
    } finally {
      handle.close();
    }
  } catch {
    // Non-fatal: widgets refresh on next scheduled interval.
  }
}
