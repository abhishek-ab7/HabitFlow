export interface SpeechEventSubscription {
  remove(): void;
}

interface NativeSpeechModule {
  isSpeechRecognitionAvailable(): boolean;
  startListening(locale: string): boolean;
  stopListening(): boolean;
  addListener?(
    eventName: 'onSpeechPartial' | 'onSpeechResult' | 'onSpeechError',
    listener: (payload: { transcript?: string; message?: string; code?: number }) => void
  ): SpeechEventSubscription;
}

let cachedSpeechModule: NativeSpeechModule | null | undefined;

export function getNativeSpeechModule(): NativeSpeechModule | null {
  if (cachedSpeechModule !== undefined) {
    return cachedSpeechModule;
  }
  try {
    const expoModulesCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
    };
    if (typeof expoModulesCore?.requireOptionalNativeModule === 'function') {
      cachedSpeechModule =
        expoModulesCore.requireOptionalNativeModule<NativeSpeechModule>('HabitFlowSpeech') ?? null;
      return cachedSpeechModule;
    }
  } catch {
    // Unavailable outside Android native build
  }
  cachedSpeechModule = null;
  return null;
}

export function isAndroidSpeechAvailable(): boolean {
  const mod = getNativeSpeechModule();
  if (!mod) return false;
  try {
    return Boolean(mod.isSpeechRecognitionAvailable());
  } catch {
    return false;
  }
}
