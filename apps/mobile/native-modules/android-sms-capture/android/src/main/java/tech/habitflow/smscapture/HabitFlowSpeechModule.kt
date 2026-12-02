package tech.habitflow.smscapture

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Android-only Expo Module wrapping android.speech.SpeechRecognizer for instant
 * on-device / system speech-to-text without requiring an external backend round-trip.
 */
class HabitFlowSpeechModule : Module() {
  private var recognizer: SpeechRecognizer? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("HabitFlowSpeech")

    Events("onSpeechPartial", "onSpeechResult", "onSpeechError")

    Function("isSpeechRecognitionAvailable") {
      val context = appContext.reactContext ?: return@Function false
      SpeechRecognizer.isRecognitionAvailable(context)
    }

    Function("startListening") { locale: String? ->
      val context = appContext.reactContext ?: return@Function false
      val hasMic = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.RECORD_AUDIO,
      ) == PackageManager.PERMISSION_GRANTED
      if (!hasMic) {
        sendEvent("onSpeechError", mapOf("message" to "Microphone permission required"))
        return@Function false
      }

      if (!SpeechRecognizer.isRecognitionAvailable(context)) {
        sendEvent("onSpeechError", mapOf("message" to "Speech recognition unavailable on this device"))
        return@Function false
      }

      mainHandler.post {
        try {
          recognizer?.destroy()
          val sr = SpeechRecognizer.createSpeechRecognizer(context)
          recognizer = sr
          sr.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onEvent(eventType: Int, params: Bundle?) {}

            override fun onError(error: Int) {
              val msg = when (error) {
                SpeechRecognizer.ERROR_AUDIO -> "Audio recording error"
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission denied"
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                  "Speech service network unavailable"
                SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Please speak clearly."
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected."
                else -> "Speech recognition error ($error)"
              }
              sendEvent("onSpeechError", mapOf("code" to error, "message" to msg))
            }

            override fun onResults(results: Bundle?) {
              val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull()?.trim().orEmpty()
              sendEvent("onSpeechResult", mapOf("transcript" to text))
            }

            override fun onPartialResults(partialResults: Bundle?) {
              val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
              val text = matches?.firstOrNull()?.trim().orEmpty()
              if (text.isNotEmpty()) {
                sendEvent("onSpeechPartial", mapOf("transcript" to text))
              }
            }
          })

          val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale?.takeIf { it.isNotBlank() } ?: "en-IN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
          }
          sr.startListening(intent)
        } catch (err: Exception) {
          sendEvent("onSpeechError", mapOf("message" to (err.message ?: "Speech recognizer failed")))
        }
      }
      true
    }

    Function("stopListening") {
      mainHandler.post {
        try {
          recognizer?.stopListening()
        } catch (_: Exception) {
          // Ignore stop errors when idle
        }
      }
      true
    }

    OnDestroy {
      mainHandler.post {
        try {
          recognizer?.destroy()
        } catch (_: Exception) {
          // Ignore cleanup errors
        } finally {
          recognizer = null
        }
      }
    }
  }
}
