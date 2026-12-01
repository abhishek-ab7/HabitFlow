import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState, type AppStateStatus } from 'react-native';
import type { NetworkLifecycleAdapter } from '@habitflow/core';

const DEFAULT_FOREGROUND_COOLDOWN_MS = 60_000;

export interface AndroidLifecycleOptions {
  foregroundCooldownMs?: number;
}

function isStateOnline(state: NetInfoState): boolean {
  if (state.isConnected === false) return false;
  if (state.isInternetReachable === false) return false;
  return state.isConnected === true;
}

export function createAndroidLifecycle(
  options?: AndroidLifecycleOptions
): NetworkLifecycleAdapter {
  const foregroundCooldownMs =
    options?.foregroundCooldownMs ?? DEFAULT_FOREGROUND_COOLDOWN_MS;

  let online = true;
  let lastAppState: AppStateStatus = AppState.currentState;
  let lastForegroundEmitAt = 0;

  const onlineListeners = new Set<() => void>();
  const offlineListeners = new Set<() => void>();
  const foregroundListeners = new Set<() => void>();
  const backgroundListeners = new Set<() => void>();

  let netInfoUnsubscribe: (() => void) | null = null;
  let appStateSubscription: { remove: () => void } | null = null;

  function ensureNetInfoSubscription(): void {
    if (netInfoUnsubscribe) return;
    netInfoUnsubscribe = NetInfo.addEventListener((state) => {
      const nextOnline = isStateOnline(state);
      if (nextOnline === online) return;
      online = nextOnline;
      const target = online ? onlineListeners : offlineListeners;
      for (const listener of target) {
        listener();
      }
    });

    void NetInfo.fetch()
      .then((state) => {
        online = isStateOnline(state);
      })
      .catch(() => undefined);
  }

  function cleanupNetInfoIfUnused(): void {
    if (onlineListeners.size === 0 && offlineListeners.size === 0 && netInfoUnsubscribe) {
      netInfoUnsubscribe();
      netInfoUnsubscribe = null;
    }
  }

  function ensureAppStateSubscription(): void {
    if (appStateSubscription) return;
    lastAppState = AppState.currentState;
    appStateSubscription = AppState.addEventListener('change', (nextState) => {
      const wasActive = lastAppState === 'active';
      const isActive = nextState === 'active';
      lastAppState = nextState;

      if (!wasActive && isActive) {
        const now = Date.now();
        if (now - lastForegroundEmitAt >= foregroundCooldownMs) {
          lastForegroundEmitAt = now;
          for (const listener of foregroundListeners) {
            listener();
          }
        }
      } else if (wasActive && !isActive) {
        for (const listener of backgroundListeners) {
          listener();
        }
      }
    });
  }

  function cleanupAppStateIfUnused(): void {
    if (
      foregroundListeners.size === 0 &&
      backgroundListeners.size === 0 &&
      appStateSubscription
    ) {
      appStateSubscription.remove();
      appStateSubscription = null;
    }
  }

  return {
    isOnline(): boolean {
      return online;
    },

    onOnline(callback: () => void): () => void {
      onlineListeners.add(callback);
      ensureNetInfoSubscription();
      return () => {
        onlineListeners.delete(callback);
        cleanupNetInfoIfUnused();
      };
    },

    onOffline(callback: () => void): () => void {
      offlineListeners.add(callback);
      ensureNetInfoSubscription();
      return () => {
        offlineListeners.delete(callback);
        cleanupNetInfoIfUnused();
      };
    },

    onForeground(callback: () => void): () => void {
      foregroundListeners.add(callback);
      ensureAppStateSubscription();
      return () => {
        foregroundListeners.delete(callback);
        cleanupAppStateIfUnused();
      };
    },

    onBackground(callback: () => void): () => void {
      backgroundListeners.add(callback);
      ensureAppStateSubscription();
      return () => {
        backgroundListeners.delete(callback);
        cleanupAppStateIfUnused();
      };
    },
  };
}
