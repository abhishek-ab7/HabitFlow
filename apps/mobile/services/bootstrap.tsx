import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Crypto from 'expo-crypto';
import { setUuidGenerator } from '@habitflow/core';
import {
  PlatformProvider,
  configureControllersRuntime,
  useFinanceStore,
  useFitnessStore,
  useGoalStore,
  useHabitStore,
  useMoodStore,
  usePomodoroStore,
  useSyncStatusStore,
  useTaskStore,
  useUserSettingsStore,
  type PlatformContextValue,
  type SyncTriggerDomain,
} from '@habitflow/controllers';
import {
  applyPendingDeletions,
  clearCoreSyncCursors,
  createKvDeletionJournal,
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

async function hydrateAllStores(): Promise<void> {
  await Promise.allSettled([
    useUserSettingsStore.getState().loadSettings(),
    useHabitStore.getState().loadHabits(),
    useTaskStore.getState().loadTasks(),
    useGoalStore.getState().loadGoals(),
    useMoodStore.getState().loadMoodLogs(),
    useFinanceStore.getState().loadFinance(),
    useFitnessStore.getState().loadFitness(),
  ]);
}

function resetAllStores(): void {
  useUserSettingsStore.getState().resetStore();
  useHabitStore.getState().resetStore();
  useTaskStore.getState().resetStore();
  useGoalStore.getState().resetStore();
  useMoodStore.getState().resetStore();
  useFinanceStore.getState().resetStore();
  useFitnessStore.getState().resetStore();
  usePomodoroStore.getState().resetStore();
  useSyncStatusStore.getState().resetSyncStatus();
}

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
    await hydrateAllStores();
  }, []);

  useEffect(() => {
    let active = true;
    const { opened, lifecycle } = runtimeObjects;
    const supabase = getMobileSupabaseClient();
    const deletionJournal = createKvDeletionJournal(opened.kv);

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
      async recordPermanentDeletion(table, ids) {
        const accountId = userIdRef.current;
        if (accountId) {
          await deletionJournal.add(accountId, ids.map((id) => ({ table, id })));
        }
      },
    });

    const engine = createSyncEngine({
      db: opened.db,
      kv: opened.kv,
      network: lifecycle,
      supabase,
      deletionJournal,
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
      onRealtimeTablesSynced: async () => {
        if (active) {
          await hydrateAllStores();
        }
      },
      onSyncComplete: () => {
        if (active) void hydrateAllStores();
      },
    });
    syncEngineRef.current = engine;

    const handleAppState = (nextState: AppStateStatus): void => {
      if (nextState === 'active') {
        void supabase.auth.startAutoRefresh();
      } else {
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
      userIdRef.current = nextUserId;
      setUserId(nextUserId);
      setUserEmail(nextEmail);

      if (nextUserId) {
        setIsOfflineDemo(false);
        await applyPendingDeletions(opened.db, deletionJournal, nextUserId);
        if (!active || userIdRef.current !== nextUserId) return;
        await hydrateAllStores();
      }
      engine.setUserId(nextUserId);
      if (nextUserId) void engine.syncAll();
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
      appStateSub.remove();
      authData.subscription.unsubscribe();
      void supabase.auth.stopAutoRefresh();
      engine.dispose();
      syncEngineRef.current = null;
      opened.close();
    };
  }, [runtimeObjects]);

  const enterOfflineDemo = useCallback((): void => {
    setIsOfflineDemo(true);
    void hydrateAllStores();
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await signOutAndroid();
    } finally {
      userIdRef.current = null;
      setUserId(null);
      setUserEmail(null);
      setIsOfflineDemo(false);
      syncEngineRef.current?.setUserId(null);
      resetAllStores();
    }
  }, []);

  const clearAllLocalData = useCallback(async (): Promise<void> => {
    await runtimeObjects.opened.db.clearAll();
    const accountId = userIdRef.current;
    if (accountId) await clearCoreSyncCursors(runtimeObjects.opened.kv, accountId);
    resetAllStores();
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
