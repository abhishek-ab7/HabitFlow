/**
 * Safe TypeScript wrapper around the Android-only `HabitFlowSmsCapture` Expo Module.
 * Falls back gracefully to no-ops in Expo Go, Jest, Vitest, and non-Android environments.
 */

export type CaptureEventSource = 'sms' | 'notification' | 'share' | 'manual';

export interface RawCapturedEvent {
  id: string;
  source: CaptureEventSource;
  sender?: string;
  packageName?: string;
  title?: string;
  body: string;
  receivedAtMs: number;
}

export interface SharedPayload {
  id: string;
  kind: 'text' | 'images';
  text?: string;
  title?: string;
  imageUris: string[];
  receivedAtMs: number;
}

export interface OcrBoundingBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface OcrLine {
  text: string;
  boundingBox?: OcrBoundingBox;
}

export interface OcrTextBlock {
  text: string;
  boundingBox?: OcrBoundingBox;
  lines?: OcrLine[];
}

export interface OcrRecognitionResult {
  fullText: string;
  blocks?: OcrTextBlock[];
  lines?: OcrLine[];
  fileName?: string;
  sourceImageIndex?: number;
}

interface NativeEventSubscription {
  remove(): void;
}

export interface HabitFlowSmsCaptureNativeModule {
  readBankSmsInbox(sinceEpochMs: number): Promise<RawCapturedEvent[]>;
  isNotificationListenerEnabled(): boolean;
  openNotificationListenerSettings(): boolean;
  getPendingCapturedEvents(): Promise<RawCapturedEvent[]>;
  clearPendingCapturedEvents(): Promise<void>;
  getPendingSharedPayloads(): Promise<SharedPayload[]>;
  clearPendingSharedPayloads(): Promise<void>;
  recognizeTextFromImage(fileUri: string): Promise<OcrRecognitionResult | null>;
  getClipboardText(): Promise<string>;
  addListener?(
    eventName: 'onSharedPayload',
    listener: (payload: SharedPayload) => void
  ): NativeEventSubscription;
}

let cachedNativeModule: HabitFlowSmsCaptureNativeModule | null | undefined;

function getNativeModule(): HabitFlowSmsCaptureNativeModule | null {
  if (cachedNativeModule !== undefined) {
    return cachedNativeModule;
  }

  try {
    const expoModulesCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
    };
    if (typeof expoModulesCore?.requireOptionalNativeModule === 'function') {
      cachedNativeModule =
        expoModulesCore.requireOptionalNativeModule<HabitFlowSmsCaptureNativeModule>(
          'HabitFlowSmsCapture'
        ) ?? null;
      return cachedNativeModule;
    }
  } catch {
    // Running in Vitest/Node/Jest/Expo Go without native Expo module runtime
  }

  cachedNativeModule = null;
  return null;
}

function normalizeSharedPayload(raw: unknown): SharedPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  const imageUris = Array.isArray(rec.imageUris)
    ? rec.imageUris.filter((u): u is string => typeof u === 'string' && u.length > 0)
    : [];
  const text = typeof rec.text === 'string' && rec.text.trim() ? rec.text : undefined;
  const title = typeof rec.title === 'string' && rec.title.trim() ? rec.title : undefined;
  const kind: 'text' | 'images' =
    rec.kind === 'images' || imageUris.length > 0 ? 'images' : 'text';

  if (kind === 'images' && imageUris.length === 0) return null;
  if (kind === 'text' && !text) return null;

  return {
    id: typeof rec.id === 'string' && rec.id ? rec.id : `share_${Date.now()}`,
    kind,
    text,
    title,
    imageUris,
    receivedAtMs:
      typeof rec.receivedAtMs === 'number' && Number.isFinite(rec.receivedAtMs)
        ? rec.receivedAtMs
        : Date.now(),
  };
}

export function isNativeSmsCaptureAvailable(): boolean {
  return getNativeModule() !== null;
}

export async function readBankSmsInbox(sinceEpochMs: number): Promise<RawCapturedEvent[]> {
  const mod = getNativeModule();
  if (!mod) return [];
  try {
    const items = await mod.readBankSmsInbox(sinceEpochMs);
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function isNotificationListenerEnabled(): boolean {
  const mod = getNativeModule();
  if (!mod) return false;
  try {
    return Boolean(mod.isNotificationListenerEnabled());
  } catch {
    return false;
  }
}

export function openNotificationListenerSettings(): boolean {
  const mod = getNativeModule();
  if (!mod) return false;
  try {
    return Boolean(mod.openNotificationListenerSettings());
  } catch {
    return false;
  }
}

export async function getPendingCapturedEvents(): Promise<RawCapturedEvent[]> {
  const mod = getNativeModule();
  if (!mod) return [];
  try {
    const items = await mod.getPendingCapturedEvents();
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export async function clearPendingCapturedEvents(): Promise<void> {
  const mod = getNativeModule();
  if (!mod) return;
  try {
    await mod.clearPendingCapturedEvents();
  } catch {
    // No-op when native buffer unavailable
  }
}

export async function getPendingSharedPayloads(): Promise<SharedPayload[]> {
  const mod = getNativeModule();
  if (!mod || typeof mod.getPendingSharedPayloads !== 'function') return [];
  try {
    const items = await mod.getPendingSharedPayloads();
    if (!Array.isArray(items)) return [];
    return items
      .map(normalizeSharedPayload)
      .filter((item): item is SharedPayload => item !== null);
  } catch {
    return [];
  }
}

export async function clearPendingSharedPayloads(): Promise<void> {
  const mod = getNativeModule();
  if (!mod || typeof mod.clearPendingSharedPayloads !== 'function') return;
  try {
    await mod.clearPendingSharedPayloads();
  } catch {
    // No-op when native runtime unavailable
  }
}

export function subscribeToSharedPayloads(
  listener: (payload: SharedPayload) => void
): () => void {
  const mod = getNativeModule();
  if (!mod) return () => {};

  try {
    if (typeof mod.addListener === 'function') {
      const sub = mod.addListener('onSharedPayload', (rawPayload) => {
        const normalized = normalizeSharedPayload(rawPayload);
        if (normalized) listener(normalized);
      });
      return () => {
        try {
          sub.remove();
        } catch {
          // Ignore cleanup errors
        }
      };
    }

    const expoModulesCore = require('expo-modules-core') as {
      EventEmitter?: new (nativeModule: unknown) => {
        addListener: (
          eventName: string,
          cb: (payload: unknown) => void
        ) => NativeEventSubscription;
      };
    };
    if (typeof expoModulesCore?.EventEmitter === 'function') {
      const emitter = new expoModulesCore.EventEmitter(mod);
      const sub = emitter.addListener('onSharedPayload', (rawPayload) => {
        const normalized = normalizeSharedPayload(rawPayload);
        if (normalized) listener(normalized);
      });
      return () => {
        try {
          sub.remove();
        } catch {
          // Ignore cleanup errors
        }
      };
    }
  } catch {
    // Unavailable outside native runtime
  }

  return () => {};
}

export async function recognizeTextFromImage(
  fileUri: string
): Promise<OcrRecognitionResult | null> {
  const mod = getNativeModule();
  if (!mod || typeof mod.recognizeTextFromImage !== 'function' || !fileUri.trim()) {
    return null;
  }
  try {
    const res = await mod.recognizeTextFromImage(fileUri);
    if (!res || typeof res !== 'object' || typeof res.fullText !== 'string') {
      return null;
    }
    return res;
  } catch {
    return null;
  }
}

export async function getClipboardText(): Promise<string> {
  const mod = getNativeModule();
  if (!mod || typeof mod.getClipboardText !== 'function') return '';
  try {
    const text = await mod.getClipboardText();
    return typeof text === 'string' ? text : '';
  } catch {
    return '';
  }
}
