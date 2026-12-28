'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  checkAiFinanceAccess,
  createFinancePinCredentials,
  DEFAULT_FINANCE_PRIVACY_POLICY,
  evaluateFinanceSurfaceAccess,
  hasFinanceAuthMethod,
  normalizeFinancePrivacyPolicy,
  shouldAutoLockFinance,
  verifyFinancePin,
  type FinancePrivacyPolicy,
} from '@habitflow/core';
import { useAuth } from '@/providers/auth-provider';
import { useGamificationStore } from '@/lib/stores/gamification-store';
import { isFinanceModuleEnabled } from '@/lib/workspace-modules';
import { createClient } from '@/lib/supabase/client';

const POLICY_STORAGE_PREFIX = 'habitflow_finance_privacy_policy_v1_';
const WEBAUTHN_CRED_PREFIX = 'habitflow_finance_webauthn_cred_v1_';

function policyKey(owner: string): string {
  return `${POLICY_STORAGE_PREFIX}${owner}`;
}

function webAuthnCredKey(owner: string): string {
  return `${WEBAUTHN_CRED_PREFIX}${owner}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export interface FinanceSecurityContextValue {
  owner: string;
  showFinance: boolean;
  policy: FinancePrivacyPolicy;
  isHydrated: boolean;
  isLocked: boolean;
  isTabHidden: boolean;
  biometricsAvailable: boolean;
  canViewDetails: boolean;
  canViewHomeSummary: boolean;
  canViewBudgetProgress: boolean;
  canQuickExpense: boolean;
  canUseFinanceAi: boolean;
  aiAccessMessage?: string;
  authError: string | null;
  isAuthenticating: boolean;
  unlockWithPin: (pin: string) => boolean;
  unlockWithBiometrics: () => Promise<boolean>;
  recoverWithAccountPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  lockNow: () => void;
  updatePolicy: (patch: Partial<FinancePrivacyPolicy>) => void;
  setFinancePin: (pin: string) => { ok: boolean; error?: string };
  clearFinancePin: () => void;
  registerWebBiometrics: () => Promise<{ ok: boolean; error?: string }>;
}

const DEFAULT_CONTEXT: FinanceSecurityContextValue = {
  owner: 'local-user',
  showFinance: true,
  policy: DEFAULT_FINANCE_PRIVACY_POLICY,
  isHydrated: false,
  isLocked: false,
  isTabHidden: false,
  biometricsAvailable: false,
  canViewDetails: true,
  canViewHomeSummary: true,
  canViewBudgetProgress: true,
  canQuickExpense: true,
  canUseFinanceAi: false,
  aiAccessMessage: 'Personalized financial AI is turned off.',
  authError: null,
  isAuthenticating: false,
  unlockWithPin: () => false,
  unlockWithBiometrics: async () => false,
  recoverWithAccountPassword: async () => ({ ok: false, error: 'Unavailable' }),
  lockNow: () => {},
  updatePolicy: () => {},
  setFinancePin: () => ({ ok: false, error: 'Unavailable' }),
  clearFinancePin: () => {},
  registerWebBiometrics: async () => ({ ok: false, error: 'Unavailable' }),
};

const FinanceSecurityContext = createContext<FinanceSecurityContextValue>(DEFAULT_CONTEXT);

export function FinanceSecurityProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const settings = useGamificationStore((s) => s.settings);
  const owner = user?.id ?? 'local-user';
  const showFinance = isFinanceModuleEnabled(settings);

  const [policy, setPolicy] = useState<FinancePrivacyPolicy>(DEFAULT_FINANCE_PRIVACY_POLICY);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const leftAtRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(policyKey(owner));
      const parsed = raw ? (JSON.parse(raw) as Partial<FinancePrivacyPolicy>) : null;
      const normalized = normalizeFinancePrivacyPolicy(parsed);
      setPolicy(normalized);
      setIsUnlocked(!normalized.lockEnabled);
    } catch {
      setPolicy(DEFAULT_FINANCE_PRIVACY_POLICY);
      setIsUnlocked(true);
    } finally {
      setIsHydrated(true);
    }
  }, [owner]);

  useEffect(() => {
    let active = true;
    const checkWebAuthn = async () => {
      try {
        if (
          typeof window !== 'undefined' &&
          typeof PublicKeyCredential !== 'undefined' &&
          typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
        ) {
          const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
          if (active) setBiometricsAvailable(Boolean(available));
        }
      } catch {
        if (active) setBiometricsAvailable(false);
      }
    };
    void checkWebAuthn();
    return () => {
      active = false;
    };
  }, []);

  // Immediately hide sensitive info on tab switch / blur and auto-lock after timeout
  useEffect(() => {
    const handleHide = () => {
      setIsTabHidden(true);
      if (leftAtRef.current === null) {
        leftAtRef.current = Date.now();
      }
    };
    const handleShow = () => {
      setIsTabHidden(false);
      if (leftAtRef.current !== null && policy.lockEnabled) {
        if (shouldAutoLockFinance(leftAtRef.current, Date.now(), policy.lockTimeoutSeconds)) {
          setIsUnlocked(false);
        }
      }
      leftAtRef.current = null;
    };

    const onVisibilityChange = () => {
      if (document.hidden) handleHide();
      else handleShow();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', handleHide);
    window.addEventListener('focus', handleShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', handleHide);
      window.removeEventListener('focus', handleShow);
    };
  }, [policy.lockEnabled, policy.lockTimeoutSeconds]);

  const persistPolicy = useCallback(
    (next: FinancePrivacyPolicy) => {
      setPolicy(next);
      try {
        window.localStorage.setItem(policyKey(owner), JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    },
    [owner]
  );

  const updatePolicy = useCallback(
    (patch: Partial<FinancePrivacyPolicy>) => {
      const next = normalizeFinancePrivacyPolicy({ ...policy, ...patch });
      if (next.lockEnabled && !hasFinanceAuthMethod(next)) {
        // Keep lock off until at least PIN or biometrics is configured
        next.lockEnabled = false;
      }
      persistPolicy(next);
      if (!next.lockEnabled) setIsUnlocked(true);
    },
    [policy, persistPolicy]
  );

  const setFinancePin = useCallback(
    (pin: string): { ok: boolean; error?: string } => {
      try {
        const creds = createFinancePinCredentials(pin);
        const next = normalizeFinancePrivacyPolicy({
          ...policy,
          pinHash: creds.pinHash,
          pinSalt: creds.pinSalt,
          lockEnabled: true,
        });
        persistPolicy(next);
        setIsUnlocked(true);
        setAuthError(null);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'PIN must be 4 to 6 digits.',
        };
      }
    },
    [policy, persistPolicy]
  );

  const clearFinancePin = useCallback(() => {
    const next = normalizeFinancePrivacyPolicy({
      ...policy,
      pinHash: null,
      pinSalt: null,
      lockEnabled: policy.biometricsEnabled ? policy.lockEnabled : false,
    });
    persistPolicy(next);
    if (!next.lockEnabled) setIsUnlocked(true);
  }, [policy, persistPolicy]);

  const registerWebBiometrics = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!biometricsAvailable || !navigator.credentials?.create) {
      return { ok: false, error: 'Device biometrics (WebAuthn) are not available in this browser.' };
    }
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const userIdBytes = new TextEncoder().encode(owner.slice(0, 64));
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'HabitFlow Finance Vault' },
          user: {
            id: userIdBytes,
            name: user?.email || 'habitflow-user',
            displayName: user?.email || 'HabitFlow User',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
          },
          timeout: 60_000,
        },
      })) as PublicKeyCredential | null;

      if (!credential) {
        return { ok: false, error: 'Biometric setup was canceled.' };
      }
      window.localStorage.setItem(webAuthnCredKey(owner), bytesToBase64(new Uint8Array(credential.rawId)));
      const next = normalizeFinancePrivacyPolicy({
        ...policy,
        biometricsEnabled: true,
        lockEnabled: true,
      });
      persistPolicy(next);
      setIsUnlocked(true);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not enable browser biometrics. You can use a Finance PIN instead.' };
    } finally {
      setIsAuthenticating(false);
    }
  }, [biometricsAvailable, owner, policy, persistPolicy, user?.email]);

  const unlockWithPin = useCallback(
    (pin: string): boolean => {
      if (verifyFinancePin(pin, policy.pinHash, policy.pinSalt)) {
        setIsUnlocked(true);
        setAuthError(null);
        return true;
      }
      setAuthError('Incorrect Finance PIN. Please try again.');
      return false;
    },
    [policy.pinHash, policy.pinSalt]
  );

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (!biometricsAvailable || !navigator.credentials?.get) {
      setAuthError('Biometrics are unavailable on this browser. Use your Finance PIN.');
      return false;
    }
    const savedId = window.localStorage.getItem(webAuthnCredKey(owner));
    if (!savedId) {
      setAuthError('Biometric credential not found on this device. Use your Finance PIN.');
      return false;
    }
    setIsAuthenticating(true);
    setAuthError(null);
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ id: base64ToBytes(savedId), type: 'public-key' }],
          userVerification: 'required',
          timeout: 60_000,
        },
      });
      if (assertion) {
        setIsUnlocked(true);
        return true;
      }
      setAuthError('Biometric verification failed.');
      return false;
    } catch {
      setAuthError('Biometric verification was canceled or failed.');
      return false;
    } finally {
      setIsAuthenticating(false);
    }
  }, [biometricsAvailable, owner]);

  const recoverWithAccountPassword = useCallback(
    async (password: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user?.email) {
        return { ok: false, error: 'Account recovery requires a signed-in HabitFlow account.' };
      }
      if (!password.trim()) {
        return { ok: false, error: 'Enter your HabitFlow account password.' };
      }
      setIsAuthenticating(true);
      setAuthError(null);
      try {
        const supabase = createClient();
        const { error } = await supabase.auth.signInWithPassword({
          email: user.email,
          password,
        });
        if (error) {
          return { ok: false, error: 'Account password verification failed.' };
        }
        const next = normalizeFinancePrivacyPolicy({
          ...policy,
          pinHash: null,
          pinSalt: null,
          lockEnabled: false,
        });
        persistPolicy(next);
        setIsUnlocked(true);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Account verification requires an internet connection.' };
      } finally {
        setIsAuthenticating(false);
      }
    },
    [policy, persistPolicy, user?.email]
  );

  const lockNow = useCallback(() => {
    if (policy.lockEnabled) {
      setIsUnlocked(false);
      setAuthError(null);
    }
  }, [policy.lockEnabled]);

  const value = useMemo<FinanceSecurityContextValue>(() => {
    const isForeground = !isTabHidden;
    const isLocked = policy.lockEnabled && (!isUnlocked || isTabHidden);
    const detailsAccess = evaluateFinanceSurfaceAccess({
      showFinance,
      isUnlocked,
      isForeground,
      policy,
      surface: 'finance_details',
    });
    const homeAccess = evaluateFinanceSurfaceAccess({
      showFinance,
      isUnlocked,
      isForeground,
      policy,
      surface: 'home_summary',
    });
    const budgetAccess = evaluateFinanceSurfaceAccess({
      showFinance,
      isUnlocked,
      isForeground,
      policy,
      surface: 'budget_progress',
    });
    const quickExpenseAccess = evaluateFinanceSurfaceAccess({
      showFinance,
      isUnlocked,
      isForeground,
      policy,
      surface: 'quick_expense',
    });
    const aiAccess = checkAiFinanceAccess({
      showFinance,
      isFinanceLocked: isLocked,
      aiFinanceOptIn: policy.aiFinanceOptIn,
    });

    return {
      owner,
      showFinance,
      policy,
      isHydrated,
      isLocked,
      isTabHidden,
      biometricsAvailable,
      canViewDetails: detailsAccess.allowed,
      canViewHomeSummary: homeAccess.allowed,
      canViewBudgetProgress: budgetAccess.allowed,
      canQuickExpense: quickExpenseAccess.allowed,
      canUseFinanceAi: aiAccess.allowed,
      aiAccessMessage: aiAccess.message,
      authError,
      isAuthenticating,
      unlockWithPin,
      unlockWithBiometrics,
      recoverWithAccountPassword,
      lockNow,
      updatePolicy,
      setFinancePin,
      clearFinancePin,
      registerWebBiometrics,
    };
  }, [
    owner,
    showFinance,
    policy,
    isHydrated,
    isUnlocked,
    isTabHidden,
    biometricsAvailable,
    authError,
    isAuthenticating,
    unlockWithPin,
    unlockWithBiometrics,
    recoverWithAccountPassword,
    lockNow,
    updatePolicy,
    setFinancePin,
    clearFinancePin,
    registerWebBiometrics,
  ]);

  return (
    <FinanceSecurityContext.Provider value={value}>
      {children}
    </FinanceSecurityContext.Provider>
  );
}

export function useFinanceSecurity(): FinanceSecurityContextValue {
  return useContext(FinanceSecurityContext);
}
