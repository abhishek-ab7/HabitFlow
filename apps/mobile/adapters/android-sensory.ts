import * as Haptics from 'expo-haptics';
import type {
  KeyValueStorageAdapter,
  SensoryAdapter,
  SensoryEventType,
  SensoryPreferences,
} from '@habitflow/core';

const SENSORY_PREFS_KEY = 'habitflow_sensory_prefs';

const DEFAULT_PREFERENCES: SensoryPreferences = {
  soundEnabled: true,
  hapticsEnabled: true,
};

function parsePreferences(raw: string | null): SensoryPreferences | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SensoryPreferences>;
    return {
      soundEnabled:
        typeof parsed.soundEnabled === 'boolean'
          ? parsed.soundEnabled
          : DEFAULT_PREFERENCES.soundEnabled,
      hapticsEnabled:
        typeof parsed.hapticsEnabled === 'boolean'
          ? parsed.hapticsEnabled
          : DEFAULT_PREFERENCES.hapticsEnabled,
    };
  } catch {
    return null;
  }
}

function fireHapticEvent(event: SensoryEventType): Promise<void> {
  switch (event) {
    case 'tap':
      return Haptics.selectionAsync();
    case 'toggle':
      return Haptics.selectionAsync();
    case 'complete':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    case 'uncheck':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    case 'success':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    case 'milestone':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    case 'warning':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    case 'error':
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    case 'coin':
      return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid);
  }
}

export function createAndroidSensory(kv?: KeyValueStorageAdapter): SensoryAdapter {
  let preferences: SensoryPreferences = { ...DEFAULT_PREFERENCES };

  if (kv) {
    try {
      const stored = kv.getItem(SENSORY_PREFS_KEY);
      if (stored && typeof (stored as Promise<string | null>).then === 'function') {
        void (stored as Promise<string | null>)
          .then((raw) => {
            const hydrated = parsePreferences(raw);
            if (hydrated) preferences = hydrated;
          })
          .catch(() => undefined);
      } else {
        const hydrated = parsePreferences(stored as string | null);
        if (hydrated) preferences = hydrated;
      }
    } catch {
      // Fall back to defaults if kv is unavailable
    }
  }

  return {
    trigger(event: SensoryEventType): void {
      if (!preferences.hapticsEnabled) return;
      void fireHapticEvent(event).catch(() => undefined);
    },

    getPreferences(): SensoryPreferences {
      return { ...preferences };
    },

    setPreferences(patch: Partial<SensoryPreferences>): void {
      preferences = {
        soundEnabled:
          typeof patch.soundEnabled === 'boolean'
            ? patch.soundEnabled
            : preferences.soundEnabled,
        hapticsEnabled:
          typeof patch.hapticsEnabled === 'boolean'
            ? patch.hapticsEnabled
            : preferences.hapticsEnabled,
      };

      if (kv) {
        try {
          void Promise.resolve(
            kv.setItem(SENSORY_PREFS_KEY, JSON.stringify(preferences))
          ).catch(() => undefined);
        } catch {
          // Ignore persistence errors
        }
      }
    },
  };
}
