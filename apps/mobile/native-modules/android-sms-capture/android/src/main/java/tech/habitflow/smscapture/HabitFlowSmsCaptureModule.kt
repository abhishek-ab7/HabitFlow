package tech.habitflow.smscapture

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import android.provider.Telephony
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Local Android-only Expo Module exposing:
 * - readBankSmsInbox(sinceEpochMs)
 * - isNotificationListenerEnabled()
 * - openNotificationListenerSettings()
 * - getPendingCapturedEvents()
 * - clearPendingCapturedEvents()
 */
class HabitFlowSmsCaptureModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HabitFlowSmsCapture")

    AsyncFunction("readBankSmsInbox") { sinceEpochMs: Double ->
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      readFinancialSmsFromInbox(context, sinceEpochMs.toLong())
    }

    Function("isNotificationListenerEnabled") {
      val context = appContext.reactContext ?: return@Function false
      checkNotificationListenerEnabled(context)
    }

    Function("openNotificationListenerSettings") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      true
    }

    AsyncFunction("getPendingCapturedEvents") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      CapturedEventStore.getAll(context)
    }

    AsyncFunction("clearPendingCapturedEvents") {
      val context = appContext.reactContext ?: return@AsyncFunction Unit
      CapturedEventStore.clear(context)
    }
  }

  private fun checkNotificationListenerEnabled(context: Context): Boolean {
    val flat = Settings.Secure.getString(
      context.contentResolver,
      "enabled_notification_listeners",
    ) ?: return false

    val targetComponent = ComponentName(context, HabitFlowNotificationListener::class.java)
    val flattened = targetComponent.flattenToString()
    val shortFlattened = targetComponent.flattenToShortString()
    return flat.split(":").any { entry ->
      entry.equals(flattened, ignoreCase = true) ||
        entry.equals(shortFlattened, ignoreCase = true) ||
        entry.contains(HabitFlowNotificationListener::class.java.simpleName)
    }
  }

  private fun readFinancialSmsFromInbox(
    context: Context,
    sinceEpochMs: Long,
  ): List<Map<String, Any?>> {
    val hasPermission = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.READ_SMS,
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasPermission) {
      return emptyList()
    }

    val results = ArrayList<Map<String, Any?>>()
    val projection = arrayOf(
      Telephony.Sms._ID,
      Telephony.Sms.ADDRESS,
      Telephony.Sms.BODY,
      Telephony.Sms.DATE,
    )
    val selection = "${Telephony.Sms.DATE} >= ?"
    val selectionArgs = arrayOf(sinceEpochMs.coerceAtLeast(0L).toString())
    val sortOrder = "${Telephony.Sms.DATE} DESC"

    context.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      projection,
      selection,
      selectionArgs,
      sortOrder,
    )?.use { cursor ->
      val idIdx = cursor.getColumnIndexOrThrow(Telephony.Sms._ID)
      val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
      val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
      val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)

      while (cursor.moveToNext() && results.size < MAX_INBOX_SCAN_RESULTS) {
        val body = cursor.getString(bodyIdx)?.trim().orEmpty()
        if (!CapturedEventStore.isLikelyFinancialText(body)) {
          continue
        }
        val smsId = cursor.getString(idIdx) ?: results.size.toString()
        val sender = cursor.getString(addrIdx)?.trim().orEmpty()
        val receivedAtMs = cursor.getLong(dateIdx)

        results.add(
          CapturedEventRecord(
            id = "inbox_$smsId",
            source = "sms",
            sender = sender,
            packageName = "android.provider.Telephony.SMS",
            title = sender,
            body = body,
            receivedAtMs = receivedAtMs,
          ).toMap()
        )
      }
    }

    return results
  }

  companion object {
    private const val MAX_INBOX_SCAN_RESULTS = 500
  }
}
