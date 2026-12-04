import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getControllersRuntime } from '@habitflow/controllers';
import { useMobileApp } from '../../services/bootstrap';
import { BIOMETRIC_LOCK_KV_KEY } from '../../services/alert-notifications';
import { refreshAllWidgets } from '../../services/widget-refresh';
import { verifyFinanceCredential } from './finance-credentials';

type Preference = 'loading' | 'off' | 'on' | 'error';

interface FinanceVaultContextValue {
  preference: Preference;
  canViewFinance: boolean;
  busy: boolean;
  unlock: () => Promise<string | null>;
  changeEnabled: (enabled: boolean) => Promise<string | null>;
  retry: () => Promise<void>;
}

const FinanceVaultContext = createContext<FinanceVaultContextValue | null>(null);

export function FinanceVaultProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const { isReady, isOfflineDemo, userId } = useMobileApp();
  const [preference, setPreference] = useState<Preference>('loading');
  const [verifiedAccount, setVerifiedAccount] = useState<string | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const [busy, setBusy] = useState(false);
  const promptInFlight = useRef(false);
  const account = userId ?? (isOfflineDemo ? 'offline-demo' : null);

  const readPreference = useCallback(async () => {
    setPreference('loading');
    try {
      const { kv } = getControllersRuntime();
      const value = await kv.getItem(BIOMETRIC_LOCK_KV_KEY);
      setPreference(value === 'true' ? 'on' : 'off');
    } catch {
      setPreference('error');
    }
  }, []);

  useEffect(() => {
    if (isReady) void readPreference();
  }, [isReady, readPreference]);

  useEffect(() => {
    setVerifiedAccount(null);
  }, [account]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        setVerifiedAccount(null);
        setForeground(false);
      } else if (state === 'active') {
        setForeground(true);
      }
    });
    return () => subscription.remove();
  }, []);

  const verify = async (message: string, onVerified: () => Promise<void>): Promise<string | null> => {
    if (promptInFlight.current) return null;
    promptInFlight.current = true;
    setBusy(true);
    try {
      const error = await verifyFinanceCredential(message);
      if (error) return error;
      await onVerified();
      return null;
    } catch {
      return 'HabitFlow could not save your vault setting. Try again.';
    } finally {
      promptInFlight.current = false;
      setBusy(false);
    }
  };

  const unlock = () => verify('Unlock Finance Vault', async () => {
    if (preference === 'on') setVerifiedAccount(account);
  });

  const changeEnabled = (enabled: boolean) => verify(
    enabled ? 'Turn on Finance Vault' : 'Turn off Finance Vault',
    async () => {
      await getControllersRuntime().kv.setItem(BIOMETRIC_LOCK_KV_KEY, enabled ? 'true' : 'false');
      setVerifiedAccount(null);
      setPreference(enabled ? 'on' : 'off');
      void refreshAllWidgets().catch(() => undefined);
    }
  );

  return (
    <FinanceVaultContext.Provider
      value={{
        preference,
        canViewFinance: preference === 'off' || (preference === 'on' && account !== null && verifiedAccount === account && foreground),
        busy,
        unlock,
        changeEnabled,
        retry: readPreference,
      }}
    >
      {children}
    </FinanceVaultContext.Provider>
  );
}

export function useFinanceVault(): FinanceVaultContextValue {
  const value = useContext(FinanceVaultContext);
  if (!value) throw new Error('Finance Vault provider is missing');
  return value;
}
