import { PersonalMemoryCard } from '../components/settings/PersonalMemoryCard';
import { CaptureSettingsCard } from '../components/settings/CaptureSettingsCard';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as LocalAuthentication from 'expo-local-authentication';
import { Bell, KeyRound, LogOut, RefreshCw, ShieldCheck, Sparkles, Trash2 } from 'lucide-react-native';
import { createFinancePinCredentials } from '@habitflow/core';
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
import { useFinanceAccess, FINANCE_LOCK_TIMEOUT_KEY, FINANCE_LOCK_TIMEOUTS } from '../components/security/BiometricFinanceGate';
import { financeSummaryPreferencesKey, readFinanceSummaryPreferences, type FinanceSummaryPreferences } from '../services/finance-privacy-preferences';
import { refreshAllWidgets } from '../services/widget-refresh';
import { AmbientCanvas, Card, Chip, DomainPlinth, ScreenHeader } from '../components/ui';
import { SyncStatusPanel } from '../components/sync/SyncStatusPanel';
import { HealthConnectCard } from '../components/fitness/HealthConnectCard';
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
  const { refresh: refreshFinanceAccess, canViewDetails } = useFinanceAccess();
  const [summaryPreferences, setSummaryPreferences] = useState<FinanceSummaryPreferences | null>(null);
  const [lockTimeout, setLockTimeout] = useState(60);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [editingPin, setEditingPin] = useState(false);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [scanningAlerts, setScanningAlerts] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const { kv } = getControllersRuntime();
        const [bioRaw, alertsRaw, hasHw, enrolled, timeout, preferences] = await Promise.all([
          kv.getItem(BIOMETRIC_LOCK_KV_KEY),
          kv.getItem(ALERTS_ENABLED_KV_KEY),
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
          kv.getItem(FINANCE_LOCK_TIMEOUT_KEY),
          readFinanceSummaryPreferences(kv, userId ?? "local-user"),
        ]);
        if (!active) return;
        setBiometricSupported(Boolean(hasHw && enrolled));
        setBiometricEnabled(bioRaw === 'true');
        setSummaryPreferences(preferences);
        if (timeout !== null && FINANCE_LOCK_TIMEOUTS.some((seconds) => seconds === Number(timeout))) setLockTimeout(Number(timeout));
        setAlertsEnabled(alertsRaw !== 'false');
      } catch {
        // Runtime not ready yet
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const updateSummaryPreference = async (
    key: 'home' | 'budgetProgress' | 'widget' | 'reminders' | 'quickExpense' | 'aiFinanceOptIn',
    value: boolean
  ) => {
    if (!summaryPreferences) return;
    try {
      if (biometricEnabled || Boolean(summaryPreferences.pinHash)) {
        const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm Finance privacy settings' });
        if (!result.success) return;
      }
      const updated = { ...summaryPreferences, [key]: value };
      await getControllersRuntime().kv.setItem(financeSummaryPreferencesKey(userId ?? 'local-user'), JSON.stringify(updated));
      setSummaryPreferences(updated);
      await refreshFinanceAccess();
      void refreshAllWidgets();
    } catch {
      Alert.alert('Unable to update Finance privacy settings');
    }
  };

  const handleSaveFinancePin = async () => {
    if (!summaryPreferences) return;
    if (pinDraft !== pinConfirm) {
      Alert.alert('PIN Mismatch', 'The two PIN entries do not match.');
      return;
    }
    try {
      const creds = createFinancePinCredentials(pinDraft);
      const updated: FinanceSummaryPreferences = {
        ...summaryPreferences,
        pinHash: creds.pinHash,
        pinSalt: creds.pinSalt,
      };
      const kv = getControllersRuntime().kv;
      await kv.setItem(financeSummaryPreferencesKey(userId ?? 'local-user'), JSON.stringify(updated));
      await kv.setItem(BIOMETRIC_LOCK_KV_KEY, 'true');
      setSummaryPreferences(updated);
      setBiometricEnabled(true);
      setPinDraft('');
      setPinConfirm('');
      setEditingPin(false);
      await refreshFinanceAccess();
      void refreshAllWidgets();
      Alert.alert('Finance PIN Saved', 'Finance Vault lock is now active with your PIN.');
    } catch (err) {
      Alert.alert('Invalid PIN', err instanceof Error ? err.message : 'Enter a 4 to 6 digit PIN.');
    }
  };

  const handleRemoveFinancePin = async () => {
    if (!summaryPreferences) return;
    try {
      const updated: FinanceSummaryPreferences = { ...summaryPreferences, pinHash: null, pinSalt: null };
      await getControllersRuntime().kv.setItem(financeSummaryPreferencesKey(userId ?? 'local-user'), JSON.stringify(updated));
      setSummaryPreferences(updated);
      await refreshFinanceAccess();
      Alert.alert('Finance PIN Removed');
    } catch {
      Alert.alert('Error', 'Could not remove Finance PIN.');
    }
  };

  const handleToggleBiometric = async (next: boolean) => {
    if (next || biometricEnabled) {
      if (next && !biometricSupported) {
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
      await refreshFinanceAccess();
      void refreshAllWidgets();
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
                  onValueChange={(next) => void setModuleVisibility({ [key]: next }).then(() => refreshAllWidgets())}
                  trackColor={switchTrack}
                  thumbColor={tokens.foreground}
                />
              </View>
            ))}
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
              Hiding Finance keeps previously authorized tracking and reminders active.
            </Text>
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
            {biometricEnabled && <>
              <Text style={[styles.rowText, { color: tokens.foreground }]}>Lock after leaving HabitFlow</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {FINANCE_LOCK_TIMEOUTS.map((seconds) => (
                  <Chip key={seconds} label={seconds === 0 ? 'Immediately' : seconds === 30 ? '30 seconds' : String(seconds / 60) + ' min'}
                    selected={lockTimeout === seconds} onPress={() => void (async () => {
                      const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirm Finance lock settings' });
                      if (!result.success) return;
                      await getControllersRuntime().kv.setItem(FINANCE_LOCK_TIMEOUT_KEY, String(seconds));
                      setLockTimeout(seconds);
                      await refreshFinanceAccess();
                    })().catch(() => Alert.alert('Unable to update Finance lock'))} />
                ))}
              </View>
              {summaryPreferences && ([
                ['home', 'Safe-to-Spend on Home'],
                ['budgetProgress', 'Budget progress bars while locked'],
                ['widget', 'Totals on Finance widgets'],
                ['reminders', 'Amounts on bill reminders'],
                ['quickExpense', 'Record a quick expense while locked'],
              ] as const).map(([key, label]) => (
                <View key={key} style={styles.rowBetween}>
                  <Text style={[styles.rowText, { color: tokens.foreground, flex: 1 }]}>{label}</Text>
                  <Switch value={summaryPreferences[key]} accessibilityLabel={label}
                    onValueChange={(value) => void updateSummaryPreference(key, value)} />
                </View>
              ))}
            </>}

            <View style={styles.rowBetween}>
              <View style={styles.iconLabel}>
                <DomainPlinth domain="finance" size="sm">
                  <KeyRound size={16} color={tokens.primary} />
                </DomainPlinth>
                <View style={styles.labelWrap}>
                  <Text style={[styles.rowText, { color: tokens.foreground }]}>Optional Finance PIN</Text>
                  <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                    {summaryPreferences?.pinHash ? '4–6 digit PIN configured (works offline)' : 'Set a local PIN as backup or primary unlock'}
                  </Text>
                </View>
              </View>
              <Chip
                label={summaryPreferences?.pinHash ? 'Change' : 'Set PIN'}
                onPress={() => setEditingPin((v) => !v)}
              />
            </View>

            {editingPin && (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={pinDraft}
                  onChangeText={(v) => setPinDraft(v.replace(/\D/g, '').slice(0, 6))}
                  placeholder="New 4–6 digit PIN"
                  placeholderTextColor={tokens.mutedForeground}
                  keyboardType="number-pad"
                  secureTextEntry
                  style={{
                    height: 42,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    color: tokens.foreground,
                    paddingHorizontal: 12,
                  }}
                />
                <TextInput
                  value={pinConfirm}
                  onChangeText={(v) => setPinConfirm(v.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Confirm PIN"
                  placeholderTextColor={tokens.mutedForeground}
                  keyboardType="number-pad"
                  secureTextEntry
                  style={{
                    height: 42,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    color: tokens.foreground,
                    paddingHorizontal: 12,
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Chip label="Save PIN" selected onPress={() => void handleSaveFinancePin()} />
                  <Chip label="Cancel" onPress={() => setEditingPin(false)} />
                  {summaryPreferences?.pinHash ? (
                    <Chip label="Remove PIN" onPress={() => void handleRemoveFinancePin()} />
                  ) : null}
                </View>
              </View>
            )}

            {summaryPreferences && (
              <View style={styles.rowBetween}>
                <View style={styles.iconLabel}>
                  <DomainPlinth domain="ai" size="sm">
                    <Sparkles size={16} color={tokens.primary} />
                  </DomainPlinth>
                  <View style={styles.labelWrap}>
                    <Text style={[styles.rowText, { color: tokens.foreground }]}>Personalized Financial AI</Text>
                    <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                      Analyze transactions while unlocked; sensitive identifiers are always redacted
                    </Text>
                  </View>
                </View>
                <Switch
                  value={summaryPreferences.aiFinanceOptIn}
                  accessibilityLabel="Personalized Financial AI"
                  onValueChange={(value) => void updateSummaryPreference('aiFinanceOptIn', value)}
                  trackColor={switchTrack}
                  thumbColor={tokens.foreground}
                />
              </View>
            )}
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

          <HealthConnectCard />
          {userId && <CaptureSettingsCard owner={userId} unlocked={canViewDetails} />}

          {userId && <PersonalMemoryCard key={userId} owner={userId} />}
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
