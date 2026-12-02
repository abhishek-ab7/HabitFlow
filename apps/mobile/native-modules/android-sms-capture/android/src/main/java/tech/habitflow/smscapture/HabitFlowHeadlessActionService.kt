package tech.habitflow.smscapture

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Headless JS service invoked by NotificationActionReceiver and PomodoroForegroundService
 * to run SQLite mutations + widget refreshes when the UI is not active.
 */
class HabitFlowHeadlessActionService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    val data = Arguments.fromBundle(extras)
    return HeadlessJsTaskConfig(
      "HabitFlowNotificationAction",
      data,
      15_000,
      true
    )
  }
}
