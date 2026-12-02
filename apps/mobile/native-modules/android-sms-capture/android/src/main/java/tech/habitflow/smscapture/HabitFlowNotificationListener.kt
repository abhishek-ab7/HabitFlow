package tech.habitflow.smscapture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.UUID

/**
 * Android NotificationListenerService capturing real-time Indian UPI & Bank
 * payment notifications from whitelisted apps into [CapturedEventStore].
 */
class HabitFlowNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val pkg = sbn.packageName ?: return
    if (pkg !in WHITELISTED_PACKAGES) {
      return
    }

    val notification = sbn.notification ?: return
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) {
      return
    }
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) {
      return
    }

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val shortText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.length >= shortText.length && bigText.isNotEmpty()) bigText else shortText

    val combined = listOf(title, body).filter { it.isNotEmpty() }.joinToString(" - ")
    if (!CapturedEventStore.isLikelyFinancialText(combined)) {
      return
    }

    val postedAt = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()
    val record = CapturedEventRecord(
      id = "notif_${postedAt}_${UUID.randomUUID().toString().take(8)}",
      source = "notification",
      sender = PACKAGE_LABELS[pkg] ?: pkg,
      packageName = pkg,
      title = title,
      body = body,
      receivedAtMs = postedAt,
    )
    CapturedEventStore.append(applicationContext, record)
    NotificationHelper.maybePostUpiConfirm(
      applicationContext,
      record.id,
      record.title.orEmpty(),
      record.body
    )
  }

  companion object {
    val WHITELISTED_PACKAGES: Set<String> = setOf(
      "com.google.android.apps.nbu.paisa.user", // Google Pay
      "com.phonepe.app",                        // PhonePe
      "net.one97.paytm",                        // Paytm
      "com.dreamplug.androidapp",               // CRED
      "com.snapwork.hdfc",                      // HDFC Bank
      "com.csam.icici.bank.imobile",            // ICICI iMobile
      "com.sbi.lotusintouch",                   // SBI YONO
      "com.axis.mobile",                        // Axis Mobile
      "com.msf.kbank.mobile",                   // Kotak Mobile Banking
    )

    private val PACKAGE_LABELS: Map<String, String> = mapOf(
      "com.google.android.apps.nbu.paisa.user" to "Google Pay",
      "com.phonepe.app" to "PhonePe",
      "net.one97.paytm" to "Paytm",
      "com.dreamplug.androidapp" to "CRED",
      "com.snapwork.hdfc" to "HDFC Bank",
      "com.csam.icici.bank.imobile" to "ICICI Bank",
      "com.sbi.lotusintouch" to "SBI YONO",
      "com.axis.mobile" to "Axis Bank",
      "com.msf.kbank.mobile" to "Kotak Bank",
    )
  }
}
