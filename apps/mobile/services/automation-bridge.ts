export interface HabitFlowAutomationNativeModule {
  startPomodoroService(
    mode: string,
    remainingMs: number,
    linkedHabitId: string,
    linkedHabitTitle: string
  ): boolean;
  pausePomodoroService(): boolean;
  resumePomodoroService(): boolean;
  addPomodoroMinutes(minutes: number): boolean;
  stopPomodoroService(): boolean;
  getPomodoroServiceState(): string;
  drainPendingNotificationActions(): string;
  ackPendingNotificationAction(actionId: string): boolean;
  getHandledCaptureIds(): string;
  setPaymentAutomation?(enabled: boolean): boolean;
}

export interface NativePomodoroState {
  mode?: string;
  status?: 'idle' | 'running' | 'paused' | 'completed';
  remainingMs?: number;
  endAtMs?: number;
  linkedHabitId?: string;
  linkedHabitTitle?: string;
  updatedAtMs?: number;
}

let cachedModule: HabitFlowAutomationNativeModule | null | undefined;

export function getAutomationNativeModule(): HabitFlowAutomationNativeModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    const expoModulesCore = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
    };
    if (typeof expoModulesCore?.requireOptionalNativeModule === 'function') {
      cachedModule =
        expoModulesCore.requireOptionalNativeModule<HabitFlowAutomationNativeModule>(
          'HabitFlowAutomation'
        ) ?? null;
      return cachedModule;
    }
  } catch {
    // Non-native test or web environment
  }
  cachedModule = null;
  return null;
}

export function readNativePomodoroState(): NativePomodoroState | null {
  const mod = getAutomationNativeModule();
  if (!mod) return null;
  try {
    const parsed = JSON.parse(mod.getPomodoroServiceState() || '{}') as NativePomodoroState;
    return parsed && parsed.status ? parsed : null;
  } catch {
    return null;
  }
}

export function getHandledCaptureStatusMap(): Record<string, string> {
  const mod = getAutomationNativeModule();
  if (!mod) return {};
  try {
    const parsed = JSON.parse(mod.getHandledCaptureIds() || '{}') as Record<string, string>;
    return parsed ?? {};
  } catch {
    return {};
  }
}
