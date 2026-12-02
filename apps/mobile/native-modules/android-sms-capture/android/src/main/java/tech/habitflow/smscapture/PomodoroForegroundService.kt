package tech.habitflow.smscapture

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.CountDownTimer
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.facebook.react.HeadlessJsTaskService
import org.json.JSONObject

/**
 * Persistent Android Foreground Service for Pomodoro / Urge-Surf timers.
 * Renders native chronometer countdown with Pause/Resume, +5m, and Complete actions,
 * and triggers linked-habit auto-checkoff on finish.
 */
class PomodoroForegroundService : Service() {
  companion object {
    const val NOTIFICATION_ID = 88_001
    private const val PREFS_NAME = "habitflow_pomodoro_native_state_v1"
    private const val KEY_STATE = "state"

    const val ACTION_START = "tech.habitflow.pomodoro.START"
    const val ACTION_PAUSE = "tech.habitflow.pomodoro.PAUSE"
    const val ACTION_RESUME = "tech.habitflow.pomodoro.RESUME"
    const val ACTION_ADD_5M = "tech.habitflow.pomodoro.ADD_5M"
    const val ACTION_STOP = "tech.habitflow.pomodoro.STOP"

    const val EXTRA_MODE = "mode"
    const val EXTRA_REMAINING_MS = "remainingMs"
    const val EXTRA_LINKED_HABIT_ID = "linkedHabitId"
    const val EXTRA_LINKED_HABIT_TITLE = "linkedHabitTitle"

    fun readStateJson(context: Context): String {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getString(KEY_STATE, "{}") ?: "{}"
    }
  }

  private var mode: String = "focus"
  private var status: String = "idle" // idle | running | paused | completed
  private var remainingMs: Long = 0L
  private var endAtMs: Long = 0L
  private var linkedHabitId: String = ""
  private var linkedHabitTitle: String = ""
  private var countDownTimer: CountDownTimer? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    NotificationHelper.ensureChannels(this)
    val action = intent?.action

    when (action) {
      ACTION_START -> {
        mode = intent.getStringExtra(EXTRA_MODE) ?: "focus"
        remainingMs = intent.getLongExtra(EXTRA_REMAINING_MS, 25 * 60_000L).coerceAtLeast(1_000L)
        linkedHabitId = intent.getStringExtra(EXTRA_LINKED_HABIT_ID).orEmpty()
        linkedHabitTitle = intent.getStringExtra(EXTRA_LINKED_HABIT_TITLE).orEmpty()
        startRunning()
      }

      ACTION_PAUSE -> {
        if (status == "running") {
          remainingMs = (endAtMs - System.currentTimeMillis()).coerceAtLeast(1_000L)
          pauseRunning()
        }
      }

      ACTION_RESUME -> {
        if (status == "paused" && remainingMs > 0L) {
          startRunning()
        }
      }

      NotificationActionReceiver.ACTION_POMODORO_PAUSE_RESUME -> {
        if (status == "running") {
          remainingMs = (endAtMs - System.currentTimeMillis()).coerceAtLeast(1_000L)
          pauseRunning()
        } else if (status == "paused" && remainingMs > 0L) {
          startRunning()
        }
      }

      ACTION_ADD_5M,
      NotificationActionReceiver.ACTION_POMODORO_ADD_5M -> {
        val currentRemaining = if (status == "running") {
          (endAtMs - System.currentTimeMillis()).coerceAtLeast(0L)
        } else {
          remainingMs
        }
        remainingMs = currentRemaining + 5 * 60_000L
        if (status == "running") {
          startRunning()
        } else if (status == "paused") {
          persistState()
          updateForegroundNotification()
        }
      }

      NotificationActionReceiver.ACTION_POMODORO_COMPLETE -> {
        completeSession()
      }

      ACTION_STOP -> {
        cancelTimer()
        status = "idle"
        remainingMs = 0L
        endAtMs = 0L
        persistState()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
      }
    }

    return START_NOT_STICKY
  }

  private fun startRunning() {
    cancelTimer()
    status = "running"
    endAtMs = System.currentTimeMillis() + remainingMs
    persistState()
    updateForegroundNotification()

    countDownTimer = object : CountDownTimer(remainingMs, 1_000L) {
      override fun onTick(millisUntilFinished: Long) {
        remainingMs = millisUntilFinished
      }

      override fun onFinish() {
        completeSession()
      }
    }.start()
  }

  private fun pauseRunning() {
    cancelTimer()
    status = "paused"
    endAtMs = 0L
    persistState()
    updateForegroundNotification()
  }

  private fun completeSession() {
    cancelTimer()
    status = "completed"
    remainingMs = 0L
    endAtMs = 0L
    persistState()

    NotificationHelper.postPomodoroCompleteNotification(this, mode, linkedHabitTitle)

    if (linkedHabitId.isNotEmpty()) {
      val actionId = "pomodoro_complete_${linkedHabitId}_${System.currentTimeMillis() / 60_000L}"
      val payload = JSONObject()
        .put("actionId", actionId)
        .put("kind", "POMODORO_COMPLETE_HABIT")
        .put("habitId", linkedHabitId)
        .put("habitTitle", linkedHabitTitle)
        .put("mode", mode)
        .put("timestamp", System.currentTimeMillis())

      PendingActionStore.enqueue(this, payload)
      try {
        val headlessIntent = Intent(this, HabitFlowHeadlessActionService::class.java).apply {
          putExtra("actionId", actionId)
          putExtra("kind", "POMODORO_COMPLETE_HABIT")
          putExtra("habitId", linkedHabitId)
          putExtra("habitTitle", linkedHabitTitle)
          putExtra("mode", mode)
        }
        startService(headlessIntent)
        HeadlessJsTaskService.acquireWakeLockNow(this)
      } catch (_: Exception) {
      }
    }

    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun updateForegroundNotification() {
    val label = when (mode) {
      "urge" -> "Urge Surf"
      "shortBreak" -> "Short Break"
      "longBreak" -> "Long Break"
      else -> "Focus Timer"
    }
    val title = if (linkedHabitTitle.isNotEmpty()) "$label • $linkedHabitTitle" else label
    val isRunning = status == "running"
    val body = if (isRunning) "Counting down in background" else "Paused (${formatRemaining(remainingMs)} left)"

    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val contentPending = launchIntent?.let {
      PendingIntent.getActivity(this, 88_100, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    val pauseResumePending = PendingIntent.getBroadcast(
      this,
      88_101,
      Intent(this, NotificationActionReceiver::class.java).apply {
        action = NotificationActionReceiver.ACTION_POMODORO_PAUSE_RESUME
      },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val add5mPending = PendingIntent.getBroadcast(
      this,
      88_102,
      Intent(this, NotificationActionReceiver::class.java).apply {
        action = NotificationActionReceiver.ACTION_POMODORO_ADD_5M
      },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val completePending = PendingIntent.getBroadcast(
      this,
      88_103,
      Intent(this, NotificationActionReceiver::class.java).apply {
        action = NotificationActionReceiver.ACTION_POMODORO_COMPLETE
      },
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = NotificationCompat.Builder(this, NotificationHelper.CHANNEL_POMODORO_ONGOING)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .addAction(0, if (isRunning) "Pause" else "Resume", pauseResumePending)
      .addAction(0, "+5m", add5mPending)
      .addAction(0, "Complete", completePending)
      .apply {
        if (contentPending != null) setContentIntent(contentPending)
        if (isRunning && endAtMs > 0L) {
          setWhen(endAtMs)
          setUsesChronometer(true)
          setChronometerCountDown(true)
        }
      }

    val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
    } else {
      0
    }
    ServiceCompat.startForeground(this, NOTIFICATION_ID, builder.build(), fgsType)
  }

  private fun persistState() {
    val json = JSONObject()
      .put("mode", mode)
      .put("status", status)
      .put("remainingMs", remainingMs)
      .put("endAtMs", endAtMs)
      .put("linkedHabitId", linkedHabitId)
      .put("linkedHabitTitle", linkedHabitTitle)
      .put("updatedAtMs", System.currentTimeMillis())
      .toString()
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putString(KEY_STATE, json).apply()
  }

  private fun cancelTimer() {
    countDownTimer?.cancel()
    countDownTimer = null
  }

  private fun formatRemaining(ms: Long): String {
    val totalSeconds = (ms / 1000L).coerceAtLeast(0L)
    val mins = totalSeconds / 60L
    val secs = totalSeconds % 60L
    return String.format("%02d:%02d", mins, secs)
  }

  override fun onDestroy() {
    cancelTimer()
    super.onDestroy()
  }
}
