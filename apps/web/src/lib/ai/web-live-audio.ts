import type { LiveAudioBridge } from '@habitflow/controllers';

const INPUT_TARGET_SAMPLE_RATE = 16_000;
const OUTPUT_SAMPLE_RATE = 24_000;
const CAPTURE_BUFFER_SIZE = 4096;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function getAudioContextCtor(): typeof AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('Web Audio API is only available in the browser.');
  }
  const ctor =
    window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
  if (!ctor) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  return ctor;
}

function downsampleToInt16Pcm(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number
): Int16Array {
  if (inputSampleRate === targetSampleRate) {
    const pcm = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return pcm;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.round(input.length / ratio));
  const pcm = new Int16Array(outputLength);

  let offsetBuffer = 0;
  for (let i = 0; i < outputLength; i++) {
    const nextOffsetBuffer = Math.min(
      input.length,
      Math.round((i + 1) * ratio)
    );
    let accum = 0;
    let count = 0;
    for (let j = offsetBuffer; j < nextOffsetBuffer; j++) {
      accum += input[j];
      count++;
    }
    const avg = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, avg));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetBuffer = nextOffsetBuffer;
  }

  return pcm;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let part = '';
    for (let j = 0; j < slice.length; j++) {
      part += String.fromCharCode(slice[j]);
    }
    binary += part;
  }
  return btoa(binary);
}

function decodeBase64ToFloat32Pcm(base64Pcm: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64Pcm);
  const byteLength = binary.length - (binary.length % 2);
  const sampleCount = byteLength / 2;
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));

  for (let i = 0; i < sampleCount; i++) {
    const lo = binary.charCodeAt(i * 2);
    const hi = binary.charCodeAt(i * 2 + 1);
    let value = (hi << 8) | lo;
    if (value >= 0x8000) value -= 0x10000;
    float32[i] = value / 0x8000;
  }

  return float32;
}

export function createWebLiveAudioBridge(): LiveAudioBridge {
  let captureGeneration = 0;
  let mediaStream: MediaStream | null = null;
  let captureCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let processorNode: ScriptProcessorNode | null = null;
  let silentGainNode: GainNode | null = null;

  let playbackCtx: AudioContext | null = null;
  let nextStartTime = 0;
  const activeSources = new Set<AudioBufferSourceNode>();

  const ensurePlaybackContext = (): AudioContext => {
    if (!playbackCtx || playbackCtx.state === 'closed') {
      const Ctor = getAudioContextCtor();
      playbackCtx = new Ctor({ sampleRate: OUTPUT_SAMPLE_RATE });
      nextStartTime = 0;
    }
    if (playbackCtx.state === 'suspended') {
      void playbackCtx.resume().catch(() => undefined);
    }
    return playbackCtx;
  };

  const stopCapture = async (): Promise<void> => {
    ++captureGeneration;
    if (processorNode) {
      processorNode.onaudioprocess = null;
      try {
        processorNode.disconnect();
      } catch {
        // Ignore already-disconnected node
      }
      processorNode = null;
    }

    if (sourceNode) {
      try {
        sourceNode.disconnect();
      } catch {
        // Ignore already-disconnected node
      }
      sourceNode = null;
    }

    if (silentGainNode) {
      try {
        silentGainNode.disconnect();
      } catch {
        // Ignore already-disconnected node
      }
      silentGainNode = null;
    }

    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        track.stop();
      }
      mediaStream = null;
    }

    if (captureCtx) {
      const ctxToClose = captureCtx;
      captureCtx = null;
      if (ctxToClose.state !== 'closed') {
        await ctxToClose.close().catch(() => undefined);
      }
    }
  };

  const startCapture = async (
    onChunk: (base64Pcm16k: string) => void
  ): Promise<void> => {
    const stopping = stopCapture();
    const generation = captureGeneration;
    await stopping;
    if (generation !== captureGeneration) return;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error('Microphone capture is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    if (generation !== captureGeneration) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    mediaStream = stream;

    const Ctor = getAudioContextCtor();
    const ctx = new Ctor();
    captureCtx = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => undefined);
    }

    if (generation !== captureGeneration) return;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(CAPTURE_BUFFER_SIZE, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (event: AudioProcessingEvent) => {
      const inputChannel = event.inputBuffer.getChannelData(0);
      if (!inputChannel || inputChannel.length === 0) return;

      const pcm16 = downsampleToInt16Pcm(
        inputChannel,
        ctx.sampleRate,
        INPUT_TARGET_SAMPLE_RATE
      );
      const bytes = new Uint8Array(
        pcm16.buffer,
        pcm16.byteOffset,
        pcm16.byteLength
      );
      onChunk(encodeBytesToBase64(bytes));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    sourceNode = source;
    processorNode = processor;
    silentGainNode = silentGain;
  };

  const playPcmChunk = (base64Pcm24k: string): void => {
    if (!base64Pcm24k) return;
    try {
      const ctx = ensurePlaybackContext();
      const samples = decodeBase64ToFloat32Pcm(base64Pcm24k);
      if (samples.length === 0) return;

      const audioBuffer = ctx.createBuffer(1, samples.length, OUTPUT_SAMPLE_RATE);
      audioBuffer.copyToChannel(samples, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.01, nextStartTime);
      nextStartTime = startAt + audioBuffer.duration;

      activeSources.add(source);
      source.onended = () => {
        activeSources.delete(source);
      };

      source.start(startAt);
    } catch {
      // Ignore malformed chunk or suspended audio context errors
    }
  };

  const flushPlayback = (): void => {
    for (const source of activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped source
      }
    }
    activeSources.clear();
    nextStartTime = 0;
  };

  return {
    startCapture,
    stopCapture,
    playPcmChunk,
    flushPlayback,
  };
}
