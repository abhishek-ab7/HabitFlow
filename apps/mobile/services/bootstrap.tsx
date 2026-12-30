import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import * as Crypto from 'expo-crypto';
import { applyActivityRules } from './activity-rules';
import { disableOtherOwner, getCaptureSettings, runCapture } from './life-automation';
import { scheduleHealthConnectAutoPush } from './health-connect';
import { ACTIVE_USER_KV_KEY } from '@habitflow/storage';
import { setUuidGenerator } from '@habitflow/core';
import {
  PlatformProvider,
  configureControllersRuntime,
  resetControllersRuntime,
  hydrateVaultStores,
  resetVaultStores,
  useFitnessStore,
  useSyncStatusStore,
  type PlatformContextValue,
  type SyncTriggerDomain,
} from '@habitflow/controllers';
import {
  createSyncEngine,
  type SyncEngineInstance,
  type SyncStatus,
} from '@habitflow/sync-engine';
import { openAndroidHabitFlowDb } from '../db';
import {
  createAndroidApiClient,
  createAndroidCapabilities,
  createAndroidLifecycle,
  createAndroidNav,
  createAndroidNotifier,
  createAndroidSensory,
  getMobileSupabaseClient,
  signOutAndroid,
} from '../adapters';

export interface MobileAppContextValue {
  isReady: boolean;
  userId: string | null;
  userEmail: string | null;
  isOfflineDemo: boolean;
  enterOfflineDemo: () => void;
  triggerSync: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAllLocalData: () => Promise<void>;
}

const MobileAppContext = createContext<MobileAppContextValue | null>(null);

function applySyncStatus(status: SyncStatus, pendingCount: number): void {
  const store = useSyncStatusStore.getState();
  store.setPendingCount(pendingCount);

  switch (status.type) {
    case 'syncing':
      store.markSyncStart();
      break;
    case 'success':
      store.markSyncSuccess(status.syncedAt?.toISOString());
      break;
    case 'error':
      store.markSyncError(status.message);
      break;
    case 'idle': {
      const isOffline = status.message?.toLowerCase().includes('offline') ?? false;
      store.setSyncState({
        status: isOffline ? 'offline' : 'idle',
        isSyncing: false,
      });
      break;
    }
  }
}

export function MobileAppProvider({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  const [isReady, setIsReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isOfflineDemo, setIsOfflineDemo] = useState(false);

  const userIdRef = useRef<string | null>(null);
  const syncEngineRef = useRef<SyncEngineInstance | null>(null);

  const runtimeObjects = useMemo(() => {
    setUuidGenerator(() => Crypto.randomUUID());

    const opened = openAndroidHabitFlowDb();
    const notifier = createAndroidNotifier();
    const nav = createAndroidNav();
    const lifecycle = createAndroidLifecycle();
    const sensory = createAndroidSensory(opened.kv);
    const capabilities = createAndroidCapabilities(lifecycle);
    const api = createAndroidApiClient();

    return { opened, notifier, nav, lifecycle, sensory, capabilities, api };
  }, []);

  const triggerSync = useCallback(async (): Promise<void> => {
    const engine = syncEngineRef.current;
    if (!engine) return;
    await engine.syncAll();
  }, []);

  useEffect(() => {
    let active = true;
    const { opened, lifecycle } = runtimeObjects;
    const supabase = getMobileSupabaseClient();

    let rulesTimer: ReturnType<typeof setTimeout> | undefined;
    const onResume = () => {
      if (active && userIdRef.current && Platform.OS === 'android') {
        void runCapture().catch(() => runtimeObjects.notifier.info('Sync incomplete. Retry in Settings.'));
      }
    };
    const dispatchSync = (domain: SyncTriggerDomain = 'all'): void => {
      const engine = syncEngineRef.current;

      if (!engine) return;
      if (domain === 'finance') engine.triggerFinanceSync();
      else if (domain === 'fitness') engine.triggerFitnessSync();
      else void engine.syncAll();
    };

    configureControllersRuntime({
      db: opened.db,
      kv: opened.kv,
      getUserId: () => userIdRef.current,
      triggerSync: dispatchSync,
      triggerTables: (tables) => {
        syncEngineRef.current?.triggerTables(tables);
        const owner = userIdRef.current;
        if (!owner || !active) return;
        const fitness = tables.some(t => ['mealLogs', 'workoutSessions', 'fitnessDailyLogs'].includes(t));
        if (fitness || tables.includes('financeTransactions') || tables.includes('supplementLogs')) {
          clearTimeout(rulesTimer);
          rulesTimer = setTimeout(() => {
            if (active && owner === userIdRef.current) void applyActivityRules(opened.db, owner).catch(() => undefined);
          }, 300);
        }
        if (fitness) void getCaptureSettings(owner).then(settings => {
          if (settings.health) scheduleHealthConnectAutoPush({
            db: opened.db, kv: opened.kv, userId: owner, isCurrent: () => active && owner === userIdRef.current,
          });
        }).catch(() => undefined);
      },
      hydrateTables: hydrateVaultStores,
    });

    const engine = createSyncEngine({
      userId: null,
      db: opened.db,
      kv: opened.kv,
      network: lifecycle,
      supabase,
      logger: {
        info: (message, ...args) => {
          if (__DEV__) console.info(message, ...args);
        },
        warn: (message, ...args) => console.warn(message, ...args),
        error: (message, ...args) => console.error(message, ...args),
      },
      onStatusChange: (status) => {
        applySyncStatus(status, engine.getPendingOperations().length);
      },
      onSyncComplete: async (report) => {
        if (active && report.changedTables?.length) await hydrateVaultStores(report.changedTables);
      },
    });
    syncEngineRef.current = engine;

    const handleAppState = (nextState: AppStateStatus): void => {
      if (nextState === 'active') {
        void supabase.auth.startAutoRefresh();
        onResume();
      } else {
        void useFitnessStore.getState().flushWorkoutDraft();
        void supabase.auth.stopAutoRefresh();
      }
    };
    handleAppState(AppState.currentState);
    const appStateSub = AppState.addEventListener('change', handleAppState);

    const applySession = async (
      nextUserId: string | null,
      nextEmail: string | null
    ): Promise<void> => {
      if (!active) return;
      const changedUser = userIdRef.current !== nextUserId;
      userIdRef.current = nextUserId;
      await opened.kv.setItem(ACTIVE_USER_KV_KEY, nextUserId ?? 'local-user');
      if (!active || nextUserId !== userIdRef.current) return;
      setUserId(nextUserId);
      setUserEmail(nextEmail);
      engine.setUserId(nextUserId);

      if (changedUser) await disableOtherOwner(nextUserId);
      if (changedUser && nextUserId) {
        setIsOfflineDemo(false);
        await hydrateVaultStores();
        onResume();
      }
    };

    void (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        await applySession(session?.user?.id ?? null, session?.user?.email ?? null);
      } catch {
        // Offline or unconfigured Supabase — allow local/offline login screen
      } finally {
        if (active) {
          setIsReady(true);
        }
      }
    })();

    const { data: authData } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySession(session?.user?.id ?? null, session?.user?.email ?? null);
    });

    return () => {
      active = false;
      clearTimeout(rulesTimer);
      appStateSub.remove();
      authData.subscription.unsubscribe();
      void supabase.auth.stopAutoRefresh();
      engine.dispose();
      syncEngineRef.current = null;
      resetControllersRuntime();
    };
  }, [runtimeObjects]);

  const enterOfflineDemo = useCallback((): void => {
    setIsOfflineDemo(true);
    void hydrateVaultStores();
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await signOutAndroid();
    } finally {
      userIdRef.current = null;
      await disableOtherOwner(null);
      await runtimeObjects.opened.kv.setItem(ACTIVE_USER_KV_KEY, 'local-user');
      setUserId(null);
      setUserEmail(null);
      setIsOfflineDemo(false);
      syncEngineRef.current?.setUserId(null);
      resetVaultStores();
    }
  }, [runtimeObjects]);

  const clearAllLocalData = useCallback(async (): Promise<void> => {
    await runtimeObjects.opened.db.clearAll();
    resetVaultStores();
    runtimeObjects.notifier.info('Local data cleared');
  }, [runtimeObjects]);

  const platformValue = useMemo<PlatformContextValue>(
    () => ({
      notifier: runtimeObjects.notifier,
      nav: runtimeObjects.nav,
      sensory: runtimeObjects.sensory,
      api: runtimeObjects.api,
      capabilities: runtimeObjects.capabilities,
      triggerSync,
    }),
    [runtimeObjects, triggerSync]
  );

  const appValue = useMemo<MobileAppContextValue>(
    () => ({
      isReady,
      userId,
      userEmail,
      isOfflineDemo,
      enterOfflineDemo,
      triggerSync,
      signOut,
      clearAllLocalData,
    }),
    [
      isReady,
      userId,
      userEmail,
      isOfflineDemo,
      enterOfflineDemo,
      triggerSync,
      signOut,
      clearAllLocalData,
    ]
  );

  return (
    <PlatformProvider value={platformValue}>
      <MobileAppContext.Provider value={appValue}>{children}</MobileAppContext.Provider>
    </PlatformProvider>
  );
}

export function useMobileApp(): MobileAppContextValue {
  const ctx = useContext(MobileAppContext);
  if (!ctx) {
    throw new Error('useMobileApp() must be used within a <MobileAppProvider>.');
  }
  return ctx;
}
