package tech.habitflow.smscapture

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import java.util.UUID

/**
 * Android BroadcastReceiver for incoming bank & UPI SMS alerts.
 * Filters obvious non-financial / OTP messages and buffers candidates into
 * [CapturedEventStore] so live messages are never lost when JS is dead.
 */
class HabitFlowSmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) {
      return
    }

    val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
    if (messages.isNullOrEmpty()) {
      return
    }

    // Reassemble multi-part SMS segments grouped by originating address
    val grouped = LinkedHashMap<String, StringBuilder>()
    var latestTimestamp = System.currentTimeMillis()

    for (sms in messages) {
      val sender = sms.displayOriginatingAddress ?: sms.originatingAddress ?: "SMS"
      val bodyPart = sms.messageBody ?: continue
      val builder = grouped.getOrPut(sender) { StringBuilder() }
      builder.append(bodyPart)
      if (sms.timestampMillis > 0L) {
        latestTimestamp = sms.timestampMillis
      }
    }

    for ((sender, bodyBuilder) in grouped) {
      val body = bodyBuilder.toString().trim()
      if (!CapturedEventStore.isLikelyFinancialText(body)) {
        continue
      }

      val record = CapturedEventRecord(
        id = "sms_${latestTimestamp}_${UUID.randomUUID().toString().take(8)}",
        source = "sms",
        sender = sender,
        packageName = "android.provider.Telephony.SMS",
        title = sender,
        body = body,
        receivedAtMs = latestTimestamp,
      )
      CapturedEventStore.append(context, record)
      NotificationHelper.maybePostUpiConfirm(
        context,
        record.id,
        record.title.orEmpty(),
        record.body
      )
    }
  }
}
