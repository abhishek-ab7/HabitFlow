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

export interface HabitFlowSmsCaptureNativeModule {
  readBankSmsInbox(sinceEpochMs: number): Promise<RawCapturedEvent[]>;
  isNotificationListenerEnabled(): boolean;
  openNotificationListenerSettings(): boolean;
  getPendingCapturedEvents(): Promise<RawCapturedEvent[]>;
  clearPendingCapturedEvents(): Promise<void>;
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
