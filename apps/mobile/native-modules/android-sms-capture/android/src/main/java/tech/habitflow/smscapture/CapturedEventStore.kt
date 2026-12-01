package tech.habitflow.smscapture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class CapturedEventRecord(
  val id: String,
  val source: String,
  val sender: String,
  val packageName: String,
  val title: String,
  val body: String,
  val receivedAtMs: Long,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("source", source)
    put("sender", sender)
    put("packageName", packageName)
    put("title", title)
    put("body", body)
    put("receivedAtMs", receivedAtMs)
  }

  fun toMap(): Map<String, Any?> = mapOf(
    "id" to id,
    "source" to source,
    "sender" to sender,
    "packageName" to packageName,
    "title" to title,
    "body" to body,
    "receivedAtMs" to receivedAtMs.toDouble(),
  )

  companion object {
    fun fromJson(obj: JSONObject): CapturedEventRecord = CapturedEventRecord(
      id = obj.optString("id", ""),
      source = obj.optString("source", "sms"),
      sender = obj.optString("sender", ""),
      packageName = obj.optString("packageName", ""),
      title = obj.optString("title", ""),
      body = obj.optString("body", ""),
      receivedAtMs = obj.optLong("receivedAtMs", 0L),
    )
  }
}

/**
 * Thread-safe SharedPreferences JSON ring-buffer storing incoming SMS and UPI
 * notification events even when the React Native JS runtime is not alive.
 */
object CapturedEventStore {
  private const val PREFS_NAME = "habitflow_sms_capture_buffer_v1"
  private const val KEY_EVENTS = "pending_events_json"
  private const val MAX_RING_SIZE = 250

  private val lock = Any()

  fun append(context: Context, event: CapturedEventRecord) {
    synchronized(lock) {
      val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val current = readArrayLocked(prefs.getString(KEY_EVENTS, null))

      // Avoid storing exact duplicate event ids
      val filtered = JSONArray()
      for (i in 0 until current.length()) {
        val item = current.optJSONObject(i) ?: continue
        if (item.optString("id") != event.id) {
          filtered.put(item)
        }
      }
      filtered.put(event.toJson())

      val trimmed = trimToRingSize(filtered)
      prefs.edit().putString(KEY_EVENTS, trimmed.toString()).apply()
    }
  }

  fun getAll(context: Context): List<Map<String, Any?>> {
    synchronized(lock) {
      val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val array = readArrayLocked(prefs.getString(KEY_EVENTS, null))
      val result = ArrayList<Map<String, Any?>>(array.length())
      for (i in 0 until array.length()) {
        val item = array.optJSONObject(i) ?: continue
        result.add(CapturedEventRecord.fromJson(item).toMap())
      }
      return result
    }
  }

  fun clear(context: Context) {
    synchronized(lock) {
      val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().remove(KEY_EVENTS).apply()
    }
  }

  internal fun isLikelyFinancialText(text: String): Boolean {
    val trimmed = text.trim()
    if (trimmed.isEmpty()) return false

    val lower = trimmed.lowercase()
    val hasOtpPhrase = OTP_REGEX.containsMatchIn(lower)
    val hasDebitOrCreditVerb = ACTION_VERB_REGEX.containsMatchIn(lower)
    if (hasOtpPhrase && !hasDebitOrCreditVerb) return false
    if (FAILED_REGEX.containsMatchIn(lower)) return false

    return FINANCIAL_CUE_REGEX.containsMatchIn(trimmed)
  }

  private fun readArrayLocked(raw: String?): JSONArray {
    if (raw.isNullOrBlank()) return JSONArray()
    return try {
      JSONArray(raw)
    } catch (_: Exception) {
      JSONArray()
    }
  }

  private fun trimToRingSize(array: JSONArray): JSONArray {
    if (array.length() <= MAX_RING_SIZE) return array
    val trimmed = JSONArray()
    val startIndex = array.length() - MAX_RING_SIZE
    for (i in startIndex until array.length()) {
      val item = array.optJSONObject(i) ?: continue
      trimmed.put(item)
    }
    return trimmed
  }

  private val OTP_REGEX = Regex("\\b(otp|one\\s*time\\s*password|verification\\s*code|do\\s*not\\s*share)\\b")
  private val ACTION_VERB_REGEX = Regex("\\b(debited|credited|spent|paid)\\b")
  private val FAILED_REGEX = Regex("\\b(failed|declined|unsuccessful|rejected|cancelled|reversed)\\b")
  private val FINANCIAL_CUE_REGEX = Regex(
    "(?:₹|\\b(?:debited|credited|spent|paid|sent|received|withdrawn|deducted|trf|purchase|upi|rs\\.?|inr)\\b)",
    RegexOption.IGNORE_CASE,
  )
}
