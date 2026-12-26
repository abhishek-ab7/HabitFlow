package tech.habitflow.smscapture

import android.Manifest
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Rect
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.provider.Telephony
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream
import java.util.UUID

/**
 * Local Android-only Expo Module exposing:
 * - readBankSmsInbox(sinceEpochMs)
 * - isNotificationListenerEnabled()
 * - openNotificationListenerSettings()
 * - getPendingCapturedEvents()
 * - clearPendingCapturedEvents()
 * - getPendingSharedPayloads()
 * - clearPendingSharedPayloads()
 * - recognizeTextFromImage(fileUri)
 * - getClipboardText()
 * - Event: onSharedPayload
 */
class HabitFlowSmsCaptureModule : Module() {
  private val shareIntentLock = Any()
  private val pendingSharedLock = Any()
  private val pendingSharedPayloads = ArrayList<Map<String, Any?>>()
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("HabitFlowSmsCapture")

    Events("onSharedPayload")

    OnNewIntent { intent ->
      handleIncomingShareIntent(intent)
    }

    OnActivityEntersForeground {
      appContext.currentActivity?.intent?.let { handleIncomingShareIntent(it) }
    }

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

    AsyncFunction("getPendingSharedPayloads") {
      appContext.currentActivity?.intent?.let { handleIncomingShareIntent(it) }
      synchronized(pendingSharedLock) {
        pendingSharedPayloads.toList()
      }
    }

    AsyncFunction("clearPendingSharedPayloads") {
      synchronized(pendingSharedLock) {
        pendingSharedPayloads.clear()
      }
    }

    AsyncFunction("getClipboardText") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve("")
        return@AsyncFunction
      }
      mainHandler.post {
        try {
          val clipboard =
            context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
          val clip = clipboard?.primaryClip
          if (clip == null || clip.itemCount <= 0) {
            promise.resolve("")
            return@post
          }
          val text = clip.getItemAt(0)?.coerceToText(context)?.toString()?.trim().orEmpty()
          promise.resolve(text)
        } catch (_: Exception) {
          promise.resolve("")
        }
      }
    }

    AsyncFunction("recognizeTextFromImage") { fileUri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null || fileUri.isBlank()) {
        promise.resolve(null)
        return@AsyncFunction
      }

      try {
        val parsedUri = if (fileUri.startsWith("/")) {
          Uri.fromFile(File(fileUri))
        } else {
          Uri.parse(fileUri)
        }
        val image = InputImage.fromFilePath(context, parsedUri)
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

        recognizer
          .process(image)
          .addOnSuccessListener { visionText ->
            val blocks = ArrayList<Map<String, Any?>>()
            val allLines = ArrayList<Map<String, Any?>>()

            for (block in visionText.textBlocks) {
              val blockLines = ArrayList<Map<String, Any?>>()
              for (line in block.lines) {
                val lineMap = HashMap<String, Any?>()
                lineMap["text"] = line.text
                rectToMap(line.boundingBox)?.let { lineMap["boundingBox"] = it }
                blockLines.add(lineMap)
                allLines.add(lineMap)
              }

              val blockMap = HashMap<String, Any?>()
              blockMap["text"] = block.text
              rectToMap(block.boundingBox)?.let { blockMap["boundingBox"] = it }
              blockMap["lines"] = blockLines
              blocks.add(blockMap)
            }

            promise.resolve(
              mapOf(
                "fullText" to visionText.text,
                "blocks" to blocks,
                "lines" to allLines,
              )
            )
          }
          .addOnFailureListener {
            promise.resolve(null)
          }
          .addOnCompleteListener {
            try {
              recognizer.close()
            } catch (_: Exception) {
              // Ignore ML Kit close errors
            }
          }
      } catch (_: Exception) {
        promise.resolve(null)
      }
    }
  }

  private fun rectToMap(rect: Rect?): Map<String, Int>? {
    if (rect == null) return null
    return mapOf(
      "left" to rect.left,
      "top" to rect.top,
      "width" to rect.width(),
      "height" to rect.height(),
    )
  }

  private fun handleIncomingShareIntent(intent: Intent?) {
    if (intent == null) return

    var payload: Map<String, Any?>? = null

    synchronized(shareIntentLock) {
      val action = intent.action ?: return
      if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return

      val context =
        appContext.reactContext ?: appContext.currentActivity?.applicationContext ?: return
      val mimeType = intent.type.orEmpty().lowercase()

      if (action == Intent.ACTION_SEND) {
        val singleImageUri = if (mimeType.startsWith("image/")) {
          IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
        } else {
          null
        }

        if (singleImageUri != null) {
          val copied = copySharedImageUris(context, listOf(singleImageUri))
          if (copied.isNotEmpty()) {
            payload = buildSharedPayload(
              kind = "images",
              text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim(),
              title = extractShareTitle(intent),
              imageUris = copied,
            )
          }
        } else if (mimeType.startsWith("text/") || mimeType.isEmpty()) {
          val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
          if (!sharedText.isNullOrEmpty()) {
            payload = buildSharedPayload(
              kind = "text",
              text = sharedText,
              title = extractShareTitle(intent),
              imageUris = emptyList(),
            )
          }
        }
      } else if (action == Intent.ACTION_SEND_MULTIPLE && mimeType.startsWith("image/")) {
        val rawUris =
          IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
            ?: arrayListOf()
        val limited = rawUris.filterNotNull().take(MAX_SHARED_IMAGES)
        if (limited.isNotEmpty()) {
          val copied = copySharedImageUris(context, limited)
          if (copied.isNotEmpty()) {
            payload = buildSharedPayload(
              kind = "images",
              text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim(),
              title = extractShareTitle(intent),
              imageUris = copied,
            )
          }
        }
      }

      clearConsumedShareIntent(intent)
    }

    val readyPayload = payload
    if (readyPayload != null) {
      synchronized(pendingSharedLock) {
        pendingSharedPayloads.add(readyPayload)
        while (pendingSharedPayloads.size > MAX_PENDING_SHARED_PAYLOADS) {
          pendingSharedPayloads.removeAt(0)
        }
      }
      try {
        sendEvent("onSharedPayload", readyPayload)
      } catch (_: Exception) {
        // JS runtime may not be mounted yet; payload stays queued in pendingSharedPayloads
      }
    }
  }

  private fun extractShareTitle(intent: Intent): String? {
    return intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() }
      ?: intent.getStringExtra(Intent.EXTRA_TITLE)?.trim()?.takeIf { it.isNotEmpty() }
  }

  private fun buildSharedPayload(
    kind: String,
    text: String?,
    title: String?,
    imageUris: List<String>,
  ): Map<String, Any?> {
    return mapOf(
      "id" to UUID.randomUUID().toString(),
      "kind" to kind,
      "text" to text,
      "title" to title,
      "imageUris" to imageUris,
      "receivedAtMs" to System.currentTimeMillis().toDouble(),
    )
  }

  private fun clearConsumedShareIntent(intent: Intent) {
    intent.action = Intent.ACTION_MAIN
    intent.removeExtra(Intent.EXTRA_STREAM)
    intent.removeExtra(Intent.EXTRA_TEXT)
    intent.removeExtra(Intent.EXTRA_SUBJECT)
    intent.removeExtra(Intent.EXTRA_TITLE)
    intent.clipData = null
  }

  private fun copySharedImageUris(context: Context, uris: List<Uri>): List<String> {
    val cacheRoot = File(context.cacheDir, SHARED_RECEIPTS_DIR)
    if (!cacheRoot.exists()) {
      cacheRoot.mkdirs()
    }
    pruneSharedReceiptsDir(cacheRoot)

    val copied = ArrayList<String>(uris.size)
    for (uri in uris.take(MAX_SHARED_IMAGES)) {
      try {
        val destFile = File(cacheRoot, "${UUID.randomUUID()}.jpg")
        context.contentResolver.openInputStream(uri)?.use { input ->
          FileOutputStream(destFile).use { output ->
            input.copyTo(output)
          }
        }
        if (destFile.exists() && destFile.length() > 0L) {
          copied.add(Uri.fromFile(destFile).toString())
        } else if (destFile.exists()) {
          destFile.delete()
        }
      } catch (_: Exception) {
        // Per-URI isolation: one unreadable URI does not abort the rest of the batch
      }
    }

    pruneSharedReceiptsDir(cacheRoot)
    return copied
  }

  private fun pruneSharedReceiptsDir(dir: File) {
    val files = dir.listFiles()?.toList().orEmpty()
    if (files.isEmpty()) return

    val cutoffMs = System.currentTimeMillis() - SHARED_CACHE_MAX_AGE_MS
    val surviving = ArrayList<File>(files.size)

    for (file in files) {
      if (!file.isFile || file.lastModified() < cutoffMs) {
        try {
          file.delete()
        } catch (_: Exception) {
          // Ignore delete errors
        }
      } else {
        surviving.add(file)
      }
    }

    if (surviving.size > MAX_CACHED_RECEIPT_FILES) {
      val sortedOldestFirst = surviving.sortedBy { it.lastModified() }
      val excess = sortedOldestFirst.size - MAX_CACHED_RECEIPT_FILES
      for (i in 0 until excess) {
        try {
          sortedOldestFirst[i].delete()
        } catch (_: Exception) {
          // Ignore delete errors
        }
      }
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
    private const val MAX_SHARED_IMAGES = 5
    private const val MAX_CACHED_RECEIPT_FILES = 20
    private const val MAX_PENDING_SHARED_PAYLOADS = 20
    private const val SHARED_RECEIPTS_DIR = "shared_receipts"
    private const val SHARED_CACHE_MAX_AGE_MS = 24L * 60L * 60L * 1000L
  }
}
