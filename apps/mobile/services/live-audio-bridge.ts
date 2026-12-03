import type { LiveAudioBridge } from '@habitflow/controllers';

export interface LiveAudioEventSubscription {
  remove(): void;
}

export interface HabitFlowLiveAudioNativeModule {
  startCapture(): boolean;
  stopCapture(): boolean;
  playPcmChunk(base64: string): void;
  flushPlayback(): void;
  addListener?(
    eventName: 'onAudioChunk',
    listener: (payload: { data?: string }) => void
  ): LiveAudioEventSubscription;
}

let cachedModule: HabitFlowLiveAudioNativeModule | null | undefined;

export function getLiveAudioNativeModule(): HabitFlowLiveAudioNativeModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    const expoModulesCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
    };
    if (typeof expoModulesCore?.requireOptionalNativeModule === 'function') {
      cachedModule =
        expoModulesCore.requireOptionalNativeModule<HabitFlowLiveAudioNativeModule>(
          'HabitFlowLiveAudio'
        ) ?? null;
      return cachedModule;
    }
  } catch {
    // Non-native test, web, or Expo Go environment
  }
  cachedModule = null;
  return null;
}

export function isLiveAudioAvailable(
  nativeModule: HabitFlowLiveAudioNativeModule | null | undefined = getLiveAudioNativeModule()
): boolean {
  return Boolean(
    nativeModule &&
      typeof nativeModule.startCapture === 'function' &&
      typeof nativeModule.stopCapture === 'function' &&
      typeof nativeModule.playPcmChunk === 'function' &&
      typeof nativeModule.flushPlayback === 'function'
  );
}

export function createAndroidLiveAudioBridge(
  nativeModule?: HabitFlowLiveAudioNativeModule | null
): LiveAudioBridge {
  const resolveModule = (): HabitFlowLiveAudioNativeModule | null =>
    nativeModule === undefined ? getLiveAudioNativeModule() : nativeModule;

  let subscription: LiveAudioEventSubscription | null = null;

  const clearSubscription = (): void => {
    try {
      subscription?.remove();
    } catch {
      // Ignore cleanup errors
    } finally {
      subscription = null;
    }
  };

  return {
    async startCapture(onChunk: (base64Pcm16k: string) => void): Promise<void> {
      clearSubscription();
      const mod = resolveModule();
      if (!mod) return;

      if (typeof mod.addListener === 'function') {
        subscription = mod.addListener('onAudioChunk', (payload) => {
          if (typeof payload?.data === 'string' && payload.data.length > 0) {
            onChunk(payload.data);
          }
        });
      }

      const started = mod.startCapture();
      if (started === false) {
        clearSubscription();
        throw new Error('Microphone capture failed. Ensure microphone permission is granted.');
      }
    },

    async stopCapture(): Promise<void> {
      clearSubscription();
      const mod = resolveModule();
      if (!mod) return;
      try {
        mod.stopCapture();
      } catch {
        // Ignore stop errors when already idle
      }
    },

    playPcmChunk(base64Pcm24k: string): void {
      if (!base64Pcm24k) return;
      const mod = resolveModule();
      if (!mod) return;
      try {
        mod.playPcmChunk(base64Pcm24k);
      } catch {
        // Ignore transient playback errors
      }
    },

    flushPlayback(): void {
      const mod = resolveModule();
      if (!mod) return;
      try {
        mod.flushPlayback();
      } catch {
        // Ignore transient flush errors
      }
    },
  };
}
