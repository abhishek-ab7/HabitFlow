import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { Bell, LogOut, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react-native';
import { getControllersRuntime, useUserSettingsStore } from '@habitflow/controllers';
import { useMobileApp } from '../services/bootstrap';
import {
  ALERTS_ENABLED_KV_KEY,
  BIOMETRIC_LOCK_KV_KEY,
  ensureAlertNotificationChannels,
  runAndroidAlertScan,
  scheduleSundayResetReminder,
} from '../services/alert-notifications';
import { scheduleDailyBriefNotifications } from '../services/daily-brief-service';
import { useAppTheme } from '../theme/ThemeProvider';
import { AmbientCanvas, Card, DomainPlinth, ScreenHeader } from '../components/ui';
import { SyncStatusPanel } from '../components/sync/SyncStatusPanel';
import { ByokGeminiCard } from '../components/settings/ByokGeminiCard';
import { AccountProfileCard } from '../components/settings/AccountProfileCard';
import { ChangePasswordModal } from '../components/settings/ChangePasswordModal';
import { AppearanceThemeStudioCard } from '../components/settings/theme-studio/AppearanceThemeStudioCard';

export default function SettingsScreen(): React.JSX.Element {
  const { tokens, material } = useAppTheme();
  const { userId, userEmail, isOfflineDemo, signOut, clearAllLocalData } = useMobileApp();
  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);
  const setModuleVisibility = useUserSettingsStore((s) => s.setModuleVisibility);

  const vis = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [scanningAlerts, setScanningAlerts] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { kv } = getControllersRuntime();
        const [bioRaw, alertsRaw, hasHw, enrolled] = await Promise.all([
          kv.getItem(BIOMETRIC_LOCK_KV_KEY),
          kv.getItem(ALERTS_ENABLED_KV_KEY),
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
        ]);
        if (!active) return;
        setBiometricSupported(Boolean(hasHw && enrolled));
        setBiometricEnabled(bioRaw === 'true');
        setAlertsEnabled(alertsRaw !== 'false');
      } catch {
        // Runtime not ready yet
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleBiometric = async (next: boolean) => {
    if (next) {
      if (!biometricSupported) {
        Alert.alert('Biometrics Unavailable', 'Set up fingerprint or face unlock in Android Settings first.');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm biometric lock for Finance Vault',
        cancelLabel: 'Cancel',
      });
      if (!res.success) return;
    }
    try {
      await getControllersRuntime().kv.setItem(BIOMETRIC_LOCK_KV_KEY, next ? 'true' : 'false');
      setBiometricEnabled(next);
    } catch {
      Alert.alert('Error', 'Unable to update biometric lock setting.');
    }
  };

  const handleToggleAlerts = async (next: boolean) => {
    try {
      await getControllersRuntime().kv.setItem(ALERTS_ENABLED_KV_KEY, next ? 'true' : 'false');
      setAlertsEnabled(next);
      if (next) {
        await ensureAlertNotificationChannels();
        await scheduleSundayResetReminder();
        await scheduleDailyBriefNotifications();
      }
    } catch {
      Alert.alert('Error', 'Unable to update smart alerts setting.');
    }
  };

  const handleRunAlertCheck = async () => {
    if (scanningAlerts) return;
    setScanningAlerts(true);
    try {
      const { db, kv } = getControllersRuntime();
      const res = await runAndroidAlertScan({ db, kv, userId, fitnessEnabled: vis.showFitness });
      const msg =
        res.totalAlerts === 0
          ? 'All clear! No upcoming bills, low stock, or streak alerts right now.'
          : `Found ${res.totalAlerts} active alert(s) (${res.notifiedCount} new notification(s) sent).`;
      Alert.alert('Smart Alert Scan Complete', msg);
    } catch {
      Alert.alert('Scan Failed', 'Could not complete the alert scan right now.');
    } finally {
      setScanningAlerts(false);
    }
  };

  const confirmClearVault = () => {
    Alert.alert(
      'Clear Local Data Vault',
      'This removes all locally cached habits, fitness logs, and finance records from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear Vault', style: 'destructive', onPress: () => void clearAllLocalData() },
      ]
    );
  };

  const switchTrack = { false: tokens.muted, true: tokens.primary };

  return (
    <AmbientCanvas>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader
          title="Settings & Profile"
          subtitle="Theme Studio, modules, security & local vault"
          domain="ai"
          showBack
        />

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <AppearanceThemeStudioCard />

          <Card surface="card" style={styles.cardGap}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Workspace Modules</Text>
            {(
              [
                ['Habit-Only Mode', 'habitOnlyMode', vis.habitOnlyMode],
                ['Fitness & Fuel', 'showFitness', vis.showFitness],
                ['Finance', 'showFinance', vis.showFinance],
                ['Tasks', 'showTasks', vis.showTasks],
                ['Goals', 'showGoals', vis.showGoals],
              ] as const
            ).map(([label, key, val]) => (
              <View key={key} style={styles.rowBetween}>
                <Text style={[styles.rowText, { color: tokens.foreground }]}>{label}</Text>
                <Switch
                  value={val}
                  onValueChange={(next) => void setModuleVisibility({ [key]: next })}
                  trackColor={switchTrack}
                  thumbColor={tokens.foreground}
                />
              </View>
            ))}
          </Card>

          <Card surface="card" domain="finance" style={styles.cardGap}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Security &amp; Privacy</Text>
            <View style={styles.rowBetween}>
              <View style={styles.iconLabel}>
                <DomainPlinth domain="finance" size="sm">
                  <ShieldCheck size={16} color={tokens.primary} />
                </DomainPlinth>
                <View style={styles.labelWrap}>
                  <Text style={[styles.rowText, { color: tokens.foreground }]}>Biometric Finance Vault</Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {biometricSupported ? 'Require Android biometrics for Finance' : 'Biometric hardware not enrolled'}
                  </Text>
                </View>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={(next) => void handleToggleBiometric(next)}
                trackColor={switchTrack}
                thumbColor={tokens.foreground}
              />
            </View>
          </Card>

          <Card surface="card" domain="habits" style={styles.cardGap}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Smart Alerts</Text>
            <View style={styles.rowBetween}>
              <View style={styles.iconLabel}>
                <DomainPlinth domain="habits" size="sm">
                  <Bell size={16} color={tokens.success} />
                </DomainPlinth>
                <View style={styles.labelWrap}>
                  <Text style={[styles.rowText, { color: tokens.foreground }]}>3-Day Bill &amp; Streak Alerts</Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    Due bills, 80% envelopes &amp; Sunday Reset
                  </Text>
                </View>
              </View>
              <Switch
                value={alertsEnabled}
                onValueChange={(next) => void handleToggleAlerts(next)}
                trackColor={switchTrack}
                thumbColor={tokens.foreground}
              />
            </View>
            <Pressable
              onPress={() => void handleRunAlertCheck()}
              disabled={scanningAlerts}
              style={[
                styles.actionBtn,
                {
                  borderRadius: material.radii.button === 9999 ? 9999 : material.radii.input,
                  backgroundColor: material.surfaces.subtle.backgroundColor,
                  borderColor: material.surfaces.subtle.borderColor,
                },
              ]}
            >
              <RefreshCw size={16} color={tokens.primary} />
              <Text style={[styles.actionBtnText, { color: tokens.foreground }]}>
                {scanningAlerts ? 'Scanning Alerts...' : 'Run Alert Check Now'}
              </Text>
            </Pressable>
          </Card>

          <SyncStatusPanel />

          <AccountProfileCard onOpenChangePassword={() => setPasswordModalOpen(true)} />

          <ByokGeminiCard />

          <Card surface="card" style={styles.cardGap}>
            <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Data Vault &amp; Session</Text>
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              {isOfflineDemo ? 'Running in Offline Demo Mode' : `Signed in as ${userEmail ?? 'HabitFlow User'}`}
            </Text>
            <Pressable
              onPress={confirmClearVault}
              style={[
                styles.actionBtn,
                {
                  borderRadius: material.radii.button === 9999 ? 9999 : material.radii.input,
                  backgroundColor: material.surfaces.subtle.backgroundColor,
                  borderColor: material.surfaces.subtle.borderColor,
                },
              ]}
            >
              <Trash2 size={16} color={tokens.destructive} />
              <Text style={[styles.actionBtnText, { color: tokens.destructive }]}>Clear Local Data Vault</Text>
            </Pressable>
            <Pressable
              onPress={() => void signOut()}
              style={[
                styles.actionBtn,
                {
                  borderRadius: material.radii.button === 9999 ? 9999 : material.radii.input,
                  backgroundColor: tokens.destructive,
                  borderColor: tokens.destructive,
                },
              ]}
            >
              <LogOut size={16} color="#ffffff" />
              <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>
                {isOfflineDemo ? 'Exit Offline Demo' : 'Sign Out'}
              </Text>
            </Pressable>
          </Card>
        </ScrollView>

        <ChangePasswordModal
          visible={passwordModalOpen}
          isOfflineDemo={isOfflineDemo}
          onClose={() => setPasswordModalOpen(false)}
        />
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  cardGap: { gap: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 },
  labelWrap: { flex: 1 },
  rowText: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12 },
  actionBtn: {
    height: 44,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionBtnText: { fontSize: 14, fontWeight: '700' },
});
