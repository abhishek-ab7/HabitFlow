package tech.habitflow.smscapture

import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Expo Module exposing PomodoroForegroundService controls, pending notification action
 * queue draining, and handled UPI capture statuses to JS.
 */
class HabitFlowAutomationModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HabitFlowAutomation")

    Function("startPomodoroService") { mode: String, remainingMs: Double, linkedHabitId: String, linkedHabitTitle: String ->
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, PomodoroForegroundService::class.java).apply {
        action = PomodoroForegroundService.ACTION_START
        putExtra(PomodoroForegroundService.EXTRA_MODE, mode)
        putExtra(PomodoroForegroundService.EXTRA_REMAINING_MS, remainingMs.toLong())
        putExtra(PomodoroForegroundService.EXTRA_LINKED_HABIT_ID, linkedHabitId)
        putExtra(PomodoroForegroundService.EXTRA_LINKED_HABIT_TITLE, linkedHabitTitle)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
      true
    }

    Function("pausePomodoroService") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, PomodoroForegroundService::class.java).apply {
        action = PomodoroForegroundService.ACTION_PAUSE
      }
      context.startService(intent)
      true
    }

    Function("resumePomodoroService") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, PomodoroForegroundService::class.java).apply {
        action = PomodoroForegroundService.ACTION_RESUME
      }
      context.startService(intent)
      true
    }

    Function("addPomodoroMinutes") { minutes: Int ->
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, PomodoroForegroundService::class.java).apply {
        action = PomodoroForegroundService.ACTION_ADD_5M
        putExtra("minutes", minutes)
      }
      context.startService(intent)
      true
    }

    Function("stopPomodoroService") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(context, PomodoroForegroundService::class.java).apply {
        action = PomodoroForegroundService.ACTION_STOP
      }
      context.startService(intent)
      true
    }

    Function("getPomodoroServiceState") {
      val context = appContext.reactContext ?: return@Function "{}"
      PomodoroForegroundService.readStateJson(context)
    }

    Function("drainPendingNotificationActions") {
      val context = appContext.reactContext ?: return@Function "[]"
      PendingActionStore.getAllJson(context)
    }

    Function("ackPendingNotificationAction") { actionId: String ->
      val context = appContext.reactContext ?: return@Function false
      PendingActionStore.removeByActionId(context, actionId)
      true
    }

    Function("setPaymentAutomation") { enabled: Boolean ->
      val context = appContext.reactContext ?: return@Function false
      context.getSharedPreferences("habitflow_capture_mode", android.content.Context.MODE_PRIVATE)
        .edit().putBoolean("automatic", enabled).apply()
      true
    }

    Function("getHandledCaptureIds") {
      val context = appContext.reactContext ?: return@Function "{}"
      NotificationHelper.getHandledCaptureIdsJson(context)
    }
  }
}
