/**
 * Shared Dependency-Injection (DI) adapter interfaces for HabitFlow.
 *
 * Implemented separately by:
 * - apps/web (localStorage, Sonner, next/navigation, WebAudio/Vibrate, cookie fetch, browser APIs)
 * - apps/mobile (expo-sqlite/kv-store, native toast, expo-router, expo-haptics/audio, Bearer JWT fetch, Expo native APIs)
 *
 * Zero platform runtime dependencies are permitted in this file.
 */

// 1. Key-Value Storage Adapter
export interface KeyValueStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

// 2. Notifier / Toast Adapter
export interface NotifierOptions {
  description?: string;
  durationMs?: number;
  id?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface NotifierAdapter {
  success(message: string, options?: NotifierOptions): void;
  error(message: string, options?: NotifierOptions): void;
  warning(message: string, options?: NotifierOptions): void;
  info(message: string, options?: NotifierOptions): void;
  dismiss?(id?: string): void;
}

// 3. Navigation Adapter
export interface NavAdapter {
  push(path: string): void;
  replace(path: string): void;
  back(): void;
}

// 4. Sensory (Haptics + Sound) Adapter
export type SensoryEventType =
  | 'tap'
  | 'toggle'
  | 'complete'
  | 'uncheck'
  | 'success'
  | 'milestone'
  | 'warning'
  | 'error'
  | 'coin';

export interface SensoryPreferences {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

export interface SensoryAdapter {
  trigger(event: SensoryEventType): void;
  getPreferences(): SensoryPreferences;
  setPreferences(prefs: Partial<SensoryPreferences>): void;
}

// 5. Authenticated API Client Adapter
export interface ApiRequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface ApiClientAdapter {
  postJson<TResponse = unknown, TBody = unknown>(
    path: string,
    body: TBody,
    options?: ApiRequestOptions
  ): Promise<TResponse>;
  getJson?<TResponse = unknown>(
    path: string,
    options?: ApiRequestOptions
  ): Promise<TResponse>;
  postFormData?<TResponse = unknown>(
    path: string,
    formData: FormData,
    options?: ApiRequestOptions
  ): Promise<TResponse>;
}

// 6. Platform Capabilities Adapter
export interface PickedBase64Image {
  base64: string;
  mimeType: string;
  fileName?: string;
}

export interface PlatformCapabilitiesAdapter {
  shareText(payload: { title?: string; text: string; url?: string }): Promise<boolean>;
  readClipboard(): Promise<string | null>;
  writeClipboard?(text: string): Promise<boolean>;
  pickImagesAsBase64(options?: { maxCount?: number }): Promise<PickedBase64Image[]>;
  exportJsonFile(fileName: string, jsonContent: string): Promise<void>;
  isOnline(): boolean;
  onForegroundResume(callback: () => void): () => void;
}

// 7. Network & App Lifecycle Adapter (used by Sync Engine)
export interface NetworkLifecycleAdapter {
  isOnline(): boolean;
  onOnline(callback: () => void): () => void;
  onOffline?(callback: () => void): () => void;
  onForeground(callback: () => void): () => void;
  onBackground?(callback: () => void): () => void;
}
