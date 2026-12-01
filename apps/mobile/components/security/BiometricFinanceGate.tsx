import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { usePreventScreenCapture } from 'expo-screen-capture';
import * as Haptics from 'expo-haptics';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react-native';
import { getControllersRuntime, hasControllersRuntime } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui';

export const FINANCE_BIOMETRIC_LOCK_KV_KEY = 'habitflow_finance_biometric_lock';
const UNLOCK_CACHE_MS = 2 * 60 * 1000;

export interface BiometricFinanceGateProps {
  children: React.ReactNode;
}

async function readBiometricLockEnabled(): Promise<boolean> {
  if (!hasControllersRuntime()) return false;
  try {
    const val = await getControllersRuntime().kv.getItem(FINANCE_BIOMETRIC_LOCK_KV_KEY);
    return val === 'true';
  } catch {
    return false;
  }
}

export function BiometricFinanceGate({ children }: BiometricFinanceGateProps): React.JSX.Element {
  usePreventScreenCapture('habitflow-finance-vault');

  const { tokens } = useAppTheme();
  const [lockEnabled, setLockEnabled] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(true);
  const [isChecking, setIsChecking] = useState(true);
  const [isPrompting, setIsPrompting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const unlockedAtRef = useRef<number | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const isCacheValid = useCallback((): boolean => {
    if (unlockedAtRef.current === null) return false;
    return Date.now() - unlockedAtRef.current < UNLOCK_CACHE_MS;
  }, []);

  const promptUnlock = useCallback(async () => {
    if (isPrompting) return;
    setIsPrompting(true);
    setAuthError(null);

    try {
      const [hasHardware, isEnrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);

      if (!hasHardware && !isEnrolled) {
        unlockedAtRef.current = Date.now();
        setIsUnlocked(true);
        return;
      }

      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock HabitFlow Finance',
        promptSubtitle: 'Verify your identity to view your ledger',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (result.success) {
        unlockedAtRef.current = Date.now();
        setIsUnlocked(true);
        setAuthError(null);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      } else {
        setAuthError('Authentication cancelled or failed. Tap Unlock to retry.');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      }
    } catch {
      setAuthError('Biometric prompt unavailable. Please try again.');
    } finally {
      setIsPrompting(false);
    }
  }, [isPrompting]);

  const syncLockState = useCallback(async () => {
    const enabled = await readBiometricLockEnabled();
    setLockEnabled(enabled);
    if (!enabled) {
      setIsUnlocked(true);
      setIsChecking(false);
      return;
    }
    if (isCacheValid()) {
      setIsUnlocked(true);
      setIsChecking(false);
      return;
    }
    setIsUnlocked(false);
    setIsChecking(false);
  }, [isCacheValid]);

  useEffect(() => {
    void syncLockState();
  }, [syncLockState]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background') {
        unlockedAtRef.current = null;
        if (lockEnabled) {
          setIsUnlocked(false);
          setAuthError(null);
        }
        return;
      }

      if (nextState === 'active' && prev !== 'active') {
        void syncLockState();
      }
    });

    return () => sub.remove();
  }, [lockEnabled, syncLockState]);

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

  if (!lockEnabled || isUnlocked) {
    return <>{children}</>;
  }

  return (
    <View style={[styles.vaultContainer, { backgroundColor: '#09090B' }]}>
      <View style={[styles.vaultCard, { borderColor: 'rgba(255,255,255,0.1)' }]}>
        <View style={[styles.iconHalo, { backgroundColor: 'rgba(99,102,241,0.14)', borderColor: tokens.primary }]}>
          <Lock size={30} color={tokens.primary} />
        </View>

        <Text style={styles.title}>Finance Vault Locked</Text>
        <Text style={styles.subtitle}>
          Biometric or device credential verification is required to protect your balances, UPI history, and cards.
        </Text>

        {authError ? (
          <View style={[styles.errorBox, { borderColor: tokens.destructive }]}>
            <Text style={[styles.errorText, { color: tokens.destructive }]}>{authError}</Text>
          </View>
        ) : null}

        <Button
          label={isPrompting ? 'Verifying...' : 'Unlock Finance Vault'}
          onPress={() => void promptUnlock()}
          loading={isPrompting}
          fullWidth
          size="lg"
          leftIcon={<Fingerprint size={18} color={tokens.primaryForeground} />}
        />

        <Text style={styles.footnote}>
          Protected by Android BiometricPrompt &amp; FLAG_SECURE screen shield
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
  footnote: {
    fontSize: 11,
    color: '#71717A',
    textAlign: 'center',
    marginTop: SPACING.xs,
  },
});
