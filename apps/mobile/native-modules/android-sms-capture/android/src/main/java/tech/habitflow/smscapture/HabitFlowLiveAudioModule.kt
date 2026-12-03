package tech.habitflow.smscapture

import android.Manifest
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Base64
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Android Expo Module for low-latency duplex PCM audio streaming with Gemini Live:
 * - Captures 16 kHz mono 16-bit PCM with hardware AEC + NS and emits ~100ms base64 chunks.
 * - Plays 24 kHz mono 16-bit PCM on a single-thread executor with instant barge-in flush.
 */
class HabitFlowLiveAudioModule : Module() {
  companion object {
    private const val CAPTURE_SAMPLE_RATE = 16000
    private const val PLAYBACK_SAMPLE_RATE = 24000
    // 100ms of 16kHz mono 16-bit PCM = 16000 * 2 / 10 = 3200 bytes
    private const val CAPTURE_CHUNK_BYTES = 3200
    private const val PLAYBACK_MIN_BUFFER_BYTES = 9600
  }

  private val captureLock = Any()
  private val playbackLock = Any()
  private val isCapturing = AtomicBoolean(false)
  private val playbackGeneration = AtomicLong(0L)

  private var audioRecord: AudioRecord? = null
  private var echoCanceler: AcousticEchoCanceler? = null
  private var noiseSuppressor: NoiseSuppressor? = null
  private var captureThread: Thread? = null

  private var audioTrack: AudioTrack? = null
  private val playbackQueue = LinkedBlockingQueue<Runnable>()
  private val playbackExecutor = ThreadPoolExecutor(
    1,
    1,
    0L,
    TimeUnit.MILLISECONDS,
    playbackQueue,
  ) { runnable ->
    Thread(runnable, "HabitFlowLiveAudioPlayback").apply { isDaemon = true }
  }

  override fun definition() = ModuleDefinition {
    Name("HabitFlowLiveAudio")

    Events("onAudioChunk")

    Function("startCapture") {
      startCaptureInternal()
    }

    Function("stopCapture") {
      stopAllInternal()
      true
    }

    Function("playPcmChunk") { base64: String ->
      if (base64.isEmpty()) return@Function
      val gen = playbackGeneration.get()
      playbackExecutor.execute {
        if (gen != playbackGeneration.get()) return@execute
        try {
          val pcmBytes = Base64.decode(base64, Base64.DEFAULT)
          if (pcmBytes.isEmpty() || gen != playbackGeneration.get()) return@execute
          synchronized(playbackLock) {
            if (gen != playbackGeneration.get()) return@synchronized
            val track = ensureAudioTrackLocked() ?: return@synchronized
            if (track.playState != AudioTrack.PLAYSTATE_PLAYING) {
              track.play()
            }
            track.write(pcmBytes, 0, pcmBytes.size, AudioTrack.WRITE_BLOCKING)
          }
        } catch (_: Exception) {
          // Ignore malformed chunk or transient audio write error
        }
      }
    }

    Function("flushPlayback") {
      flushPlaybackInternal()
    }

    OnDestroy {
      stopAllInternal()
      try {
        playbackExecutor.shutdownNow()
      } catch (_: Exception) {
        // Ignore executor shutdown error
      }
    }
  }

  private fun startCaptureInternal(): Boolean {
    val context = appContext.reactContext ?: return false
    val hasMic = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.RECORD_AUDIO,
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasMic) return false

    stopCaptureOnly()

    val minBuf = AudioRecord.getMinBufferSize(
      CAPTURE_SAMPLE_RATE,
      AudioFormat.CHANNEL_IN_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
    )
    if (minBuf <= 0) return false
    val bufferSize = maxOf(minBuf, CAPTURE_CHUNK_BYTES * 2)

    val recorder = try {
      AudioRecord(
        MediaRecorder.AudioSource.VOICE_COMMUNICATION,
        CAPTURE_SAMPLE_RATE,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        bufferSize,
      )
    } catch (_: SecurityException) {
      return false
    } catch (_: Exception) {
      return false
    }

    if (recorder.state != AudioRecord.STATE_INITIALIZED) {
      recorder.release()
      return false
    }

    synchronized(captureLock) {
      audioRecord = recorder
      val sessionId = recorder.audioSessionId
      if (AcousticEchoCanceler.isAvailable()) {
        echoCanceler = try {
          AcousticEchoCanceler.create(sessionId)?.apply { enabled = true }
        } catch (_: Exception) {
          null
        }
      }
      if (NoiseSuppressor.isAvailable()) {
        noiseSuppressor = try {
          NoiseSuppressor.create(sessionId)?.apply { enabled = true }
        } catch (_: Exception) {
          null
        }
      }

      isCapturing.set(true)
      try {
        recorder.startRecording()
      } catch (_: Exception) {
        isCapturing.set(false)
        releaseCaptureResourcesLocked()
        return false
      }

      val thread = Thread({
        val buffer = ByteArray(CAPTURE_CHUNK_BYTES)
        while (isCapturing.get()) {
          val bytesRead = try {
            recorder.read(buffer, 0, buffer.size)
          } catch (_: Exception) {
            -1
          }
          if (bytesRead > 0 && isCapturing.get()) {
            val encoded = Base64.encodeToString(buffer, 0, bytesRead, Base64.NO_WRAP)
            try {
              sendEvent("onAudioChunk", mapOf("data" to encoded))
            } catch (_: Exception) {
              // Ignore event dispatch failure if JS bridge is tearing down
            }
          } else if (bytesRead < 0) {
            break
          }
        }
      }, "HabitFlowLiveAudioCapture")
      thread.isDaemon = true
      captureThread = thread
      thread.start()
    }

    return true
  }

  private fun stopCaptureOnly() {
    isCapturing.set(false)
    val threadToJoin: Thread?
    synchronized(captureLock) {
      threadToJoin = captureThread
      captureThread = null
      try {
        audioRecord?.stop()
      } catch (_: Exception) {
        // Ignore stop errors when idle
      }
    }
    try {
      threadToJoin?.join(250)
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
    }
    synchronized(captureLock) {
      releaseCaptureResourcesLocked()
    }
  }

  private fun releaseCaptureResourcesLocked() {
    try {
      echoCanceler?.release()
    } catch (_: Exception) {
      // Ignore
    } finally {
      echoCanceler = null
    }
    try {
      noiseSuppressor?.release()
    } catch (_: Exception) {
      // Ignore
    } finally {
      noiseSuppressor = null
    }
    try {
      audioRecord?.release()
    } catch (_: Exception) {
      // Ignore
    } finally {
      audioRecord = null
    }
  }

  private fun ensureAudioTrackLocked(): AudioTrack? {
    val existing = audioTrack
    if (existing != null && existing.state == AudioTrack.STATE_INITIALIZED) {
      return existing
    }

    val minBuf = AudioTrack.getMinBufferSize(
      PLAYBACK_SAMPLE_RATE,
      AudioFormat.CHANNEL_OUT_MONO,
      AudioFormat.ENCODING_PCM_16BIT,
    )
    if (minBuf <= 0) return null
    val bufferSize = maxOf(minBuf, PLAYBACK_MIN_BUFFER_BYTES)

    val attrs = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
      .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
      .build()

    val format = AudioFormat.Builder()
      .setSampleRate(PLAYBACK_SAMPLE_RATE)
      .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
      .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
      .build()

    val created = try {
      AudioTrack.Builder()
        .setAudioAttributes(attrs)
        .setAudioFormat(format)
        .setBufferSizeInBytes(bufferSize)
        .setTransferMode(AudioTrack.MODE_STREAM)
        .build()
    } catch (_: Exception) {
      return null
    }

    if (created.state != AudioTrack.STATE_INITIALIZED) {
      created.release()
      return null
    }

    audioTrack = created
    created.play()
    return created
  }

  private fun flushPlaybackInternal() {
    playbackGeneration.incrementAndGet()
    playbackQueue.clear()
    synchronized(playbackLock) {
      val track = audioTrack ?: return
      if (track.state != AudioTrack.STATE_INITIALIZED) return
      try {
        track.pause()
        track.flush()
        track.play()
      } catch (_: Exception) {
        // Ignore flush errors
      }
    }
  }

  private fun stopAllInternal() {
    stopCaptureOnly()
    playbackGeneration.incrementAndGet()
    playbackQueue.clear()
    synchronized(playbackLock) {
      val track = audioTrack
      audioTrack = null
      if (track != null) {
        try {
          track.pause()
          track.flush()
          track.stop()
        } catch (_: Exception) {
          // Ignore stop errors
        } finally {
          try {
            track.release()
          } catch (_: Exception) {
            // Ignore release errors
          }
        }
      }
    }
  }
}
