package tech.habitflow.smscapture

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.text.NumberFormat
import java.util.Locale

object NotificationHelper {
  const val CHANNEL_UPI_CONFIRM = "habitflow_upi_confirm"
  const val CHANNEL_HABIT_REMINDERS = "habitflow_habit_reminders"
  const val CHANNEL_BILL_REMINDERS = "habitflow_bill_reminders"
  const val CHANNEL_POMODORO_ONGOING = "habitflow_pomodoro_ongoing"

  private const val DEDUP_PREFS = "habitflow_upi_dedup_v1"
  private const val HANDLED_PREFS = "habitflow_upi_handled_v1"
  private const val DEDUP_WINDOW_MS = 120_000L

  fun maybePostUpiConfirm(
    context: Context,
    eventId: String,
    title: String,
    body: String
  ) {
    // The automatic path uses the private Daily Brief queue instead of a second approval.
    if (context.getSharedPreferences("habitflow_capture_mode", Context.MODE_PRIVATE)
        .getBoolean("automatic", false)) return
    val parsed = FinancialAlertParser.parse(title, body) ?: return
    val prefs = context.getSharedPreferences(DEDUP_PREFS, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val lastSeen = prefs.getLong(parsed.dedupKey, 0L)
    if (lastSeen > 0L && now - lastSeen < DEDUP_WINDOW_MS) {
      return
    }
    prefs.edit().putLong(parsed.dedupKey, now).apply()
    val resolvedId = if (eventId.isNotEmpty()) eventId else "upi_$now"
    postUpiConfirmNotification(context, resolvedId, parsed, body.ifEmpty { title })
  }

  fun markCaptureHandled(context: Context, eventId: String, status: String) {
    if (eventId.isEmpty()) return
    context.getSharedPreferences(HANDLED_PREFS, Context.MODE_PRIVATE)
      .edit()
      .putString(eventId, status)
      .apply()
  }

  fun getHandledCaptureIdsJson(context: Context): String {
    val all = context.getSharedPreferences(HANDLED_PREFS, Context.MODE_PRIVATE).all
    val json = org.json.JSONObject()
    for ((key, value) in all) {
      if (value is String) json.put(key, value)
    }
    return json.toString()
  }

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val channels = listOf(
      NotificationChannel(
        CHANNEL_UPI_CONFIRM,
        "UPI & Bank SMS Confirm",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Instant confirmation prompts for captured UPI and bank alerts"
      },
      NotificationChannel(
        CHANNEL_HABIT_REMINDERS,
        "Habit Reminders",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Interactive habit reminders with Done and Snooze actions"
      },
      NotificationChannel(
        CHANNEL_BILL_REMINDERS,
        "Bill & EMI Reminders",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Upcoming bill and EMI alerts with Mark Paid and Snooze actions"
      },
      NotificationChannel(
        CHANNEL_POMODORO_ONGOING,
        "Focus Timer",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Persistent focus and urge-surf timer controls"
        setSound(null, null)
        enableVibration(false)
      }
    )

    channels.forEach { manager.createNotificationChannel(it) }
  }

  fun canPostNotifications(context: Context): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return false
    }
    return NotificationManagerCompat.from(context).areNotificationsEnabled()
  }

  fun postUpiConfirmNotification(
    context: Context,
    eventId: String,
    parsed: ParsedFinancialAlert,
    rawSnippet: String
  ) {
    ensureChannels(context)
    if (!canPostNotifications(context)) return

    val notificationId = (eventId.hashCode() and 0x7fffffff).coerceAtLeast(10_000)
    val formattedAmount = formatInr(parsed.amount)
    val title = if (parsed.type == "income") {
      "Log $formattedAmount from ${parsed.merchant}?"
    } else {
      "Log $formattedAmount at ${parsed.merchant}?"
    }

    val approveIntent = Intent(context, NotificationActionReceiver::class.java).apply {
      action = NotificationActionReceiver.ACTION_UPI_APPROVE
      putExtra(NotificationActionReceiver.EXTRA_EVENT_ID, eventId)
      putExtra(NotificationActionReceiver.EXTRA_NOTIFICATION_ID, notificationId)
      putExtra(NotificationActionReceiver.EXTRA_AMOUNT, parsed.amount)
      putExtra(NotificationActionReceiver.EXTRA_MERCHANT, parsed.merchant)
      putExtra(NotificationActionReceiver.EXTRA_TX_TYPE, parsed.type)
      putExtra(NotificationActionReceiver.EXTRA_SNIPPET, rawSnippet.take(180))
    }
    val approvePending = PendingIntent.getBroadcast(
      context,
      notificationId * 10 + 1,
      approveIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val editUri = Uri.Builder()
      .scheme("habitflow")
      .authority("capture")
      .appendQueryParameter("quickCapture", "1")
      .appendQueryParameter("eventId", eventId)
      .appendQueryParameter("amount", parsed.amount.toString())
      .appendQueryParameter("merchant", parsed.merchant)
      .appendQueryParameter("type", parsed.type)
      .build()
    val editIntent = Intent(Intent.ACTION_VIEW, editUri).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val editPending = PendingIntent.getActivity(
      context,
      notificationId * 10 + 2,
      editIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val ignoreIntent = Intent(context, NotificationActionReceiver::class.java).apply {
      action = NotificationActionReceiver.ACTION_UPI_IGNORE
      putExtra(NotificationActionReceiver.EXTRA_EVENT_ID, eventId)
      putExtra(NotificationActionReceiver.EXTRA_NOTIFICATION_ID, notificationId)
    }
    val ignorePending = PendingIntent.getBroadcast(
      context,
      notificationId * 10 + 3,
      ignoreIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val smallIcon = context.applicationInfo.icon
    val builder = NotificationCompat.Builder(context, CHANNEL_UPI_CONFIRM)
      .setSmallIcon(smallIcon)
      .setContentTitle(title)
      .setContentText(rawSnippet.take(120))
      .setStyle(NotificationCompat.BigTextStyle().bigText(rawSnippet.take(220)))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(editPending)
      .addAction(0, "Approve", approvePending)
      .addAction(0, "Edit", editPending)
      .addAction(0, "Ignore", ignorePending)

    try {
      NotificationManagerCompat.from(context).notify(notificationId, builder.build())
    } catch (_: SecurityException) {
    }
  }

  fun postPomodoroCompleteNotification(
    context: Context,
    mode: String,
    linkedHabitTitle: String
  ) {
    ensureChannels(context)
    if (!canPostNotifications(context)) return

    val label = when (mode) {
      "urge" -> "Urge Surf Complete"
      "shortBreak", "longBreak" -> "Break Complete"
      else -> "Focus Session Complete"
    }
    val body = if (linkedHabitTitle.isNotEmpty()) {
      "Checked off \"$linkedHabitTitle\" automatically."
    } else {
      "Great job staying focused!"
    }

    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val contentPending = launchIntent?.let {
      PendingIntent.getActivity(
        context,
        88_002,
        it,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    }

    val builder = NotificationCompat.Builder(context, CHANNEL_HABIT_REMINDERS)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(label)
      .setContentText(body)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .apply {
        if (contentPending != null) setContentIntent(contentPending)
      }

    try {
      NotificationManagerCompat.from(context).notify(88_002, builder.build())
    } catch (_: SecurityException) {
    }
  }

  private fun formatInr(amount: Double): String {
    val format = NumberFormat.getNumberInstance(Locale("en", "IN"))
    format.maximumFractionDigits = if (amount % 1.0 == 0.0) 0 else 2
    return "₹${format.format(amount)}"
  }
}
