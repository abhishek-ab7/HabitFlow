import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react-native';
import { checkAiFinanceAccess, shouldAutoLockFinance, verifyFinancePin } from '@habitflow/core';
import { getControllersRuntime, useUserSettingsStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { useMobileApp } from '../../services/bootstrap';
import {
  financeSummaryPreferencesKey,
  readFinanceSummaryPreferences,
} from '../../services/finance-privacy-preferences';
import { Button } from '../ui';

export const FINANCE_BIOMETRIC_LOCK_KV_KEY = 'habitflow_finance_biometric_lock';
export const FINANCE_LOCK_TIMEOUT_KEY = 'habitflow_finance_lock_timeout';
export const FINANCE_LOCK_TIMEOUTS = [0, 30, 60, 120, 300, 900] as const;

interface FinanceAccessConfig {
  owner: string;
  enabled: boolean;
  timeout: number;
  home: boolean;
  budgetProgress: boolean;
  quickExpense: boolean;
  aiFinanceOptIn: boolean;
  pinHash: string | null;
  pinSalt: string | null;
}

interface FinanceAccess {
  showFinance: boolean;
  isLocked: boolean;
  hasPin: boolean;
  canViewDetails: boolean;
  canViewHomeSummary: boolean;
  canViewBudgetProgress: boolean;
  canQuickExpense: boolean;
  canUseFinanceAi: boolean;
  aiAccessMessage?: string;
  isChecking: boolean;
  isPrompting: boolean;
  authError: string | null;
  promptUnlock: () => Promise<void>;
  unlockWithPin: (pin: string) => boolean;
  recoverPinWithDeviceAuth: () => Promise<boolean>;
  lockNow: () => void;
  refresh: () => Promise<void>;
}

const FinanceAccessContext = createContext<FinanceAccess>({
  showFinance: false,
  isLocked: true,
  hasPin: false,
  canViewDetails: false,
  canViewHomeSummary: false,
  canViewBudgetProgress: false,
  canQuickExpense: false,
  canUseFinanceAi: false,
  aiAccessMessage: 'Personalized financial AI is turned off.',
  isChecking: true,
  isPrompting: false,
  authError: null,
  promptUnlock: async () => {},
  unlockWithPin: () => false,
  recoverPinWithDeviceAuth: async () => false,
  lockNow: () => {},
  refresh: async () => {},
});

export function useFinanceAccess() {
  return useContext(FinanceAccessContext);
}

export function FinanceAccessProvider({ children }: { children: React.ReactNode }) {
  const { isReady, userId, isOfflineDemo } = useMobileApp();
  const owner = userId ?? (isOfflineDemo ? 'local-user' : null);
  const settings = useUserSettingsStore((state) => state.settings);
  const showFinance = Boolean(owner) && settings?.habitOnlyMode !== true && settings?.showFinance !== false;
  const [config, setConfig] = useState<FinanceAccessConfig | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [isPrompting, setIsPrompting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const leftAt = useRef<number | null>(null);
  const currentOwner = useRef(owner);
  const configRequest = useRef(0);
  const authRequest = useRef(0);
  const prompting = useRef(false);
  currentOwner.current = owner;

  const refresh = useCallback(async () => {
    const request = ++configRequest.current;
    setConfig(null);
    setUnlocked(false);
    authRequest.current++;
    if (!isReady || !owner) return;
    try {
      const { kv } = getControllersRuntime();
      const [enabled, rawTimeout, prefs] = await Promise.all([
        kv.getItem(FINANCE_BIOMETRIC_LOCK_KV_KEY),
        kv.getItem(FINANCE_LOCK_TIMEOUT_KEY),
        readFinanceSummaryPreferences(kv, owner),
      ]);
      const timeout = rawTimeout == null ? 60 : Number(rawTimeout);
      if (request !== configRequest.current || currentOwner.current !== owner) return;
      const lockEnabled = enabled === 'true' || Boolean(prefs.pinHash && prefs.pinSalt);
      setConfig({
        owner,
        enabled: lockEnabled,
        home: prefs.home,
        budgetProgress: prefs.budgetProgress,
        quickExpense: prefs.quickExpense,
        aiFinanceOptIn: prefs.aiFinanceOptIn,
        pinHash: prefs.pinHash ?? null,
        pinSalt: prefs.pinSalt ?? null,
        timeout: FINANCE_LOCK_TIMEOUTS.some((n) => n === timeout) ? timeout : 60,
      });
    } catch {
      if (request === configRequest.current && currentOwner.current === owner) {
        setConfig({
          owner,
          enabled: true,
          timeout: 0,
          home: false,
          budgetProgress: false,
          quickExpense: false,
          aiFinanceOptIn: false,
          pinHash: null,
          pinSalt: null,
        });
      }
    }
  }, [isReady, owner]);

  useEffect(() => {
    void refresh();
    return () => {
      configRequest.current++;
      authRequest.current++;
    };
  }, [refresh]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const active = state === 'active';
      setForeground(active);
      if (!active) {
        leftAt.current ??= Date.now();
      } else if (leftAt.current !== null) {
        if (shouldAutoLockFinance(leftAt.current, Date.now(), config?.timeout ?? 0)) {
          setUnlocked(false);
        }
        leftAt.current = null;
      }
    });
    return () => subscription.remove();
  }, [config?.timeout]);

  const promptUnlock = useCallback(async () => {
    if (prompting.current || !owner || !showFinance) return;
    const request = ++authRequest.current;
    prompting.current = true;
    setIsPrompting(true);
    setAuthError(null);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock HabitFlow Finance',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (authRequest.current !== request || currentOwner.current !== owner) return;
      if (result.success) setUnlocked(true);
      else setAuthError('Authentication was canceled or failed. Try again or enter your Finance PIN.');
    } catch {
      if (authRequest.current === request) {
        setAuthError('Device authentication is unavailable. Enter your Finance PIN if set.');
      }
    } finally {
      prompting.current = false;
      setIsPrompting(false);
    }
  }, [owner, showFinance]);

  const unlockWithPin = useCallback(
    (pin: string): boolean => {
      if (!config?.pinHash || !config?.pinSalt) {
        setAuthError('No Finance PIN configured on this device.');
        return false;
      }
      if (verifyFinancePin(pin, config.pinHash, config.pinSalt)) {
        setUnlocked(true);
        setAuthError(null);
        return true;
      }
      setAuthError('Incorrect Finance PIN. Try again.');
      return false;
    },
    [config?.pinHash, config?.pinSalt]
  );

  const recoverPinWithDeviceAuth = useCallback(async (): Promise<boolean> => {
    if (!owner) return false;
    setIsPrompting(true);
    setAuthError(null);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify device credentials to reset Finance PIN',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (!result.success) {
        setAuthError('Device verification failed. PIN was not reset.');
        return false;
      }
      const { kv } = getControllersRuntime();
      const prefs = await readFinanceSummaryPreferences(kv, owner);
      await kv.setItem(
        financeSummaryPreferencesKey(owner),
        JSON.stringify({ ...prefs, pinHash: null, pinSalt: null })
      );
      await refresh();
      setUnlocked(true);
      return true;
    } catch {
      setAuthError('Unable to verify device credentials for recovery.');
      return false;
    } finally {
      setIsPrompting(false);
    }
  }, [owner, refresh]);

  const lockNow = useCallback(() => {
    if (config?.enabled) {
      setUnlocked(false);
      setAuthError(null);
    }
  }, [config?.enabled]);

  const isChecking = config === null || config.owner !== owner;
  const isLocked = Boolean(config?.enabled && (!foreground || !unlocked));
  const hasPin = Boolean(config?.pinHash && config?.pinSalt);
  const canViewDetails = showFinance && !isChecking && config !== null && (!config.enabled || (foreground && unlocked));
  const canViewHomeSummary = canViewDetails || Boolean(showFinance && foreground && !isChecking && config?.home);
  const canViewBudgetProgress =
    canViewDetails || Boolean(showFinance && foreground && !isChecking && config?.budgetProgress);
  const canQuickExpense =
    canViewDetails || Boolean(showFinance && foreground && !isChecking && config?.quickExpense);
  const aiCheck = checkAiFinanceAccess({
    showFinance,
    isFinanceLocked: !canViewDetails,
    aiFinanceOptIn: Boolean(config?.aiFinanceOptIn),
  });

  return (
    <FinanceAccessContext.Provider
      value={{
        showFinance,
        isLocked,
        hasPin,
        canViewDetails,
        canViewHomeSummary,
        canViewBudgetProgress,
        canQuickExpense,
        canUseFinanceAi: aiCheck.allowed,
        aiAccessMessage: aiCheck.message,
        isChecking,
        isPrompting,
        authError,
        promptUnlock,
        unlockWithPin,
        recoverPinWithDeviceAuth,
        lockNow,
        refresh,
      }}
    >
      {children}
    </FinanceAccessContext.Provider>
  );
}

export function BiometricFinanceGate({ children }: { children: React.ReactNode }) {
  const { tokens } = useAppTheme();
  const {
    canViewDetails,
    showFinance,
    hasPin,
    isChecking,
    isPrompting,
    authError,
    promptUnlock,
    unlockWithPin,
    recoverPinWithDeviceAuth,
  } = useFinanceAccess();
  const [pinDraft, setPinDraft] = useState('');

  if (!showFinance) {
    return (
      <View style={styles.vaultContainer}>
        <Text style={styles.subtitle}>
          Finance is hidden. Existing data is preserved and authorized background tracking continues. Enable Finance in Settings to view it.
        </Text>
      </View>
    );
  }
  if (isChecking) {
    return (
      <View style={[styles.vaultContainer, { backgroundColor: '#09090B' }]}>
        <View style={[styles.iconHalo, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <ShieldCheck size={32} color={tokens.primary} />
        </View>
        <Text style={styles.subtitle}>Checking Finance Vault...</Text>
      </View>
    );
  }

  if (canViewDetails) {
    return <>{children}</>;
  }

  const handlePinSubmit = () => {
    if (pinDraft.length < 4) return;
    if (unlockWithPin(pinDraft)) {
      setPinDraft('');
    }
  };

  return (
    <View style={[styles.vaultContainer, { backgroundColor: '#09090B' }]}>
      <View style={[styles.vaultCard, { borderColor: 'rgba(255,255,255,0.1)' }]}>
        <View style={[styles.iconHalo, { backgroundColor: 'rgba(99,102,241,0.14)', borderColor: tokens.primary }]}>
          <Lock size={30} color={tokens.primary} />
        </View>

        <Text style={styles.title}>Finance Vault Locked</Text>
        <Text style={styles.subtitle}>
          Biometric or Finance PIN verification is required to protect your balances, UPI history, cards, and AI insights.
        </Text>

        {authError ? (
          <View style={[styles.errorBox, { borderColor: tokens.destructive }]}>
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{authError}</Text>
          </View>
        ) : null}

        <Button
          label={isPrompting ? 'Verifying...' : 'Unlock with Biometrics'}
          onPress={() => void promptUnlock()}
          loading={isPrompting}
          fullWidth
          size="lg"
          leftIcon={<Fingerprint size={18} color={tokens.primaryForeground} />}
        />

        {hasPin ? (
          <View style={styles.pinSection}>
            <TextInput
              value={pinDraft}
              onChangeText={(v) => setPinDraft(v.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 4–6 digit Finance PIN"
              placeholderTextColor="#71717A"
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              onSubmitEditing={handlePinSubmit}
              style={styles.pinInput}
            />
            <Button
              label="Unlock with PIN"
              variant="secondary"
              disabled={pinDraft.length < 4}
              onPress={handlePinSubmit}
              fullWidth
              leftIcon={<KeyRound size={16} color={tokens.foreground} />}
            />
            <Pressable onPress={() => void recoverPinWithDeviceAuth()} hitSlop={8}>
              <Text style={styles.recoverLink}>Forgot PIN? Recover with device credentials</Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.footnote}>
          Protected by Android BiometricPrompt &amp; local Finance Vault
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  vaultContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  vaultCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#111115',
    borderRadius: RADII['2xl'],
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  iconHalo: {
    width: 68,
    height: 68,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F4F4F5',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#A1A1AA',
    textAlign: 'center',
  },
  errorBox: {
    width: '100%',
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: 'rgba(239,68,68,0.08)',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  pinSection: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  pinInput: {
    width: '100%',
    height: 46,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#18181B',
    color: '#F4F4F5',
    textAlign: 'center',
    fontSize: 16,
    letterSpacing: 6,
    paddingHorizontal: SPACING.md,
  },
  recoverLink: {
    fontSize: 12,
    color: '#A1A1AA',
    textDecorationLine: 'underline',
    textAlign: 'center',
    marginTop: 2,
  },
  footnote: {
    fontSize: 11,
    color: '#71717A',
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
});
