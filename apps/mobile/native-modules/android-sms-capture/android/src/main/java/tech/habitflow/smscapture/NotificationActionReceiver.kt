package tech.habitflow.smscapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.HeadlessJsTaskService
import org.json.JSONObject

/**
 * Handles notification action taps (UPI Approve/Ignore and Pomodoro shade controls)
 * without opening the main Activity.
 */
class NotificationActionReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_UPI_APPROVE = "tech.habitflow.action.UPI_APPROVE"
    const val ACTION_UPI_IGNORE = "tech.habitflow.action.UPI_IGNORE"
    const val ACTION_POMODORO_PAUSE_RESUME = "tech.habitflow.action.POMODORO_PAUSE_RESUME"
    const val ACTION_POMODORO_ADD_5M = "tech.habitflow.action.POMODORO_ADD_5M"
    const val ACTION_POMODORO_COMPLETE = "tech.habitflow.action.POMODORO_COMPLETE"

    const val EXTRA_EVENT_ID = "eventId"
    const val EXTRA_NOTIFICATION_ID = "notificationId"
    const val EXTRA_AMOUNT = "amount"
    const val EXTRA_MERCHANT = "merchant"
    const val EXTRA_TX_TYPE = "type"
    const val EXTRA_SNIPPET = "snippet"
  }

  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    val notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, -1)

    when (action) {
      ACTION_UPI_APPROVE -> {
        if (notificationId >= 0) {
          NotificationManagerCompat.from(context).cancel(notificationId)
        }
        val eventId = intent.getStringExtra(EXTRA_EVENT_ID).orEmpty()
        val amount = intent.getDoubleExtra(EXTRA_AMOUNT, 0.0)
        val merchant = intent.getStringExtra(EXTRA_MERCHANT).orEmpty()
        val type = intent.getStringExtra(EXTRA_TX_TYPE) ?: "expense"
        val snippet = intent.getStringExtra(EXTRA_SNIPPET).orEmpty()

        if (eventId.isNotEmpty()) {
          NotificationHelper.markCaptureHandled(context, eventId, "approved")
        }

        val actionId = "upi_approve_$eventId"
        val payload = JSONObject()
          .put("actionId", actionId)
          .put("kind", "UPI_APPROVE")
          .put("eventId", eventId)
          .put("amount", amount)
          .put("merchant", merchant)
          .put("type", type)
          .put("snippet", snippet)
          .put("timestamp", System.currentTimeMillis())

        PendingActionStore.enqueue(context, payload)
        dispatchHeadlessTask(context, actionId, "UPI_APPROVE", eventId, amount, merchant, type, snippet)
      }

      ACTION_UPI_IGNORE -> {
        if (notificationId >= 0) {
          NotificationManagerCompat.from(context).cancel(notificationId)
        }
        val eventId = intent.getStringExtra(EXTRA_EVENT_ID).orEmpty()
        if (eventId.isNotEmpty()) {
          NotificationHelper.markCaptureHandled(context, eventId, "dismissed")
        }
      }

      ACTION_POMODORO_PAUSE_RESUME,
      ACTION_POMODORO_ADD_5M,
      ACTION_POMODORO_COMPLETE -> {
        val serviceIntent = Intent(context, PomodoroForegroundService::class.java).apply {
          this.action = action
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(serviceIntent)
        } else {
          context.startService(serviceIntent)
        }
      }
    }
  }

  private fun dispatchHeadlessTask(
    context: Context,
    actionId: String,
    kind: String,
    eventId: String,
    amount: Double,
    merchant: String,
    type: String,
    snippet: String
  ) {
    try {
      val serviceIntent = Intent(context, HabitFlowHeadlessActionService::class.java).apply {
        putExtra("actionId", actionId)
        putExtra("kind", kind)
        putExtra("eventId", eventId)
        putExtra("amount", amount)
        putExtra("merchant", merchant)
        putExtra("type", type)
        putExtra("snippet", snippet)
      }
      context.startService(serviceIntent)
      HeadlessJsTaskService.acquireWakeLockNow(context)
    } catch (_: Exception) {
      // PendingActionStore retains the action for replay when the app next opens.
    }
  }
}
