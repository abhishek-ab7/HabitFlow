package tech.habitflow.smscapture

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Durable SharedPreferences queue for notification actions when Headless JS
 * is unavailable or still booting. JS drains and acknowledges items idempotently.
 */
object PendingActionStore {
  private const val PREFS_NAME = "habitflow_pending_notif_actions_v1"
  private const val KEY_ACTIONS = "actions"
  private const val MAX_ACTIONS = 50
  private val lock = Any()

  fun enqueue(context: Context, action: JSONObject) {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val existing = parseArray(prefs.getString(KEY_ACTIONS, "[]"))
      val actionId = action.optString("actionId")

      val next = JSONArray()
      var alreadyPresent = false
      for (i in 0 until existing.length()) {
        val item = existing.optJSONObject(i) ?: continue
        if (actionId.isNotEmpty() && item.optString("actionId") == actionId) {
          alreadyPresent = true
        }
        next.put(item)
      }
      if (!alreadyPresent) {
        next.put(action)
      }

      val trimmed = trimToLimit(next)
      prefs.edit().putString(KEY_ACTIONS, trimmed.toString()).apply()
    }
  }

  fun getAllJson(context: Context): String {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getString(KEY_ACTIONS, "[]") ?: "[]"
    }
  }

  fun removeByActionId(context: Context, actionId: String) {
    if (actionId.isEmpty()) return
    synchronized(lock) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val existing = parseArray(prefs.getString(KEY_ACTIONS, "[]"))
      val next = JSONArray()
      for (i in 0 until existing.length()) {
        val item = existing.optJSONObject(i) ?: continue
        if (item.optString("actionId") != actionId) {
          next.put(item)
        }
      }
      prefs.edit().putString(KEY_ACTIONS, next.toString()).apply()
    }
  }

  private fun parseArray(raw: String?): JSONArray {
    return try {
      JSONArray(raw ?: "[]")
    } catch (_: Exception) {
      JSONArray()
    }
  }

  private fun trimToLimit(array: JSONArray): JSONArray {
    if (array.length() <= MAX_ACTIONS) return array
    val trimmed = JSONArray()
    val start = array.length() - MAX_ACTIONS
    for (i in start until array.length()) {
      trimmed.put(array.opt(i))
    }
    return trimmed
  }
}
