import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { ArrowLeft, Bell, Check, LogOut, Moon, RefreshCw, ShieldCheck, Sun, Trash2 } from 'lucide-react-native';
import { getControllersRuntime, useUserSettingsStore } from '@habitflow/controllers';
import { ACCENT_OVERRIDES, COLOR_THEMES, oklchToHex } from '@habitflow/ui-tokens';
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
import { SyncStatusPanel } from '../components/sync/SyncStatusPanel';
import { ByokGeminiCard } from '../components/settings/ByokGeminiCard';
import { AccountProfileCard } from '../components/settings/AccountProfileCard';
import { ChangePasswordModal } from '../components/settings/ChangePasswordModal';

export default function SettingsScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens, themeId, mode, accentId, isDark, setThemeId, toggleMode, setAccentId } = useAppTheme();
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
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft size={22} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Settings &amp; Profile</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Appearance Mode</Text>
          <View style={styles.rowBetween}>
            <View style={styles.iconLabel}>
              {isDark ? <Moon size={18} color={tokens.primary} /> : <Sun size={18} color={tokens.warning} />}
              <Text style={[styles.rowText, { color: tokens.foreground }]}>
                {mode === 'dark' ? 'Dark Mode' : 'Light Mode'}
              </Text>
            </View>
            <Switch value={isDark} onValueChange={() => void toggleMode()} trackColor={switchTrack} thumbColor={tokens.foreground} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Color Theme</Text>
          <View style={styles.themeGrid}>
            {COLOR_THEMES.map((theme) => {
              const selected = theme.id === themeId;
              const preview = isDark ? theme.darkPreview : theme.lightPreview;
              return (
                <Pressable
                  key={theme.id}
                  onPress={() => void setThemeId(theme.id)}
                  style={[styles.themeOption, { backgroundColor: tokens.background, borderColor: selected ? tokens.primary : tokens.border }]}
                >
                  <View style={styles.swatches}>
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.bg) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.primary) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.secondary) }]} />
                  </View>
                  <Text style={[styles.themeName, { color: tokens.foreground }]} numberOfLines={1}>{theme.name}</Text>
                  <Text style={[styles.themeTag, { color: tokens.mutedForeground }]} numberOfLines={1}>{theme.tagline}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Accent Override</Text>
          <View style={styles.accentRow}>
            {ACCENT_OVERRIDES.map((accent) => {
              const selected = accent.id === accentId;
              const swatchHex = oklchToHex(isDark ? accent.swatchDark : accent.swatchLight);
              return (
                <Pressable
                  key={accent.id}
                  onPress={() => void setAccentId(accent.id)}
                  style={[
                    styles.accentChip,
                    { backgroundColor: selected ? tokens.accent : tokens.background, borderColor: selected ? tokens.primary : tokens.border },
                  ]}
                >
                  <View style={[styles.accentDot, { backgroundColor: swatchHex }]}>
                    {selected ? <Check size={10} color={tokens.primaryForeground} strokeWidth={3} /> : null}
                  </View>
                  <Text style={[styles.accentLabel, { color: tokens.foreground }]}>{accent.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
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
              <Switch value={val} onValueChange={(next) => void setModuleVisibility({ [key]: next })} trackColor={switchTrack} thumbColor={tokens.foreground} />
            </View>
          ))}
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Security &amp; Privacy</Text>
          <View style={styles.rowBetween}>
            <View style={styles.iconLabel}>
              <ShieldCheck size={18} color={tokens.primary} />
              <View>
                <Text style={[styles.rowText, { color: tokens.foreground }]}>Biometric Finance Vault</Text>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  {biometricSupported ? 'Require Android biometrics for Finance' : 'Biometric hardware not enrolled'}
                </Text>
              </View>
            </View>
            <Switch value={biometricEnabled} onValueChange={(next) => void handleToggleBiometric(next)} trackColor={switchTrack} thumbColor={tokens.foreground} />
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Smart Alerts</Text>
          <View style={styles.rowBetween}>
            <View style={styles.iconLabel}>
              <Bell size={18} color={tokens.primary} />
              <View>
                <Text style={[styles.rowText, { color: tokens.foreground }]}>3-Day Bill &amp; Streak Alerts</Text>
                <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                  Due bills, 80% envelopes &amp; Sunday Reset
                </Text>
              </View>
            </View>
            <Switch value={alertsEnabled} onValueChange={(next) => void handleToggleAlerts(next)} trackColor={switchTrack} thumbColor={tokens.foreground} />
          </View>
          <Pressable
            onPress={() => void handleRunAlertCheck()}
            disabled={scanningAlerts}
            style={[styles.actionBtn, { backgroundColor: tokens.background, borderColor: tokens.border }]}
          >
            <RefreshCw size={16} color={tokens.primary} />
            <Text style={[styles.actionBtnText, { color: tokens.foreground }]}>
              {scanningAlerts ? 'Scanning Alerts...' : 'Run Alert Check Now'}
            </Text>
          </Pressable>
        </View>

        <SyncStatusPanel />

        <AccountProfileCard onOpenChangePassword={() => setPasswordModalOpen(true)} />

        <ByokGeminiCard />

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Data Vault &amp; Session</Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            {isOfflineDemo ? 'Running in Offline Demo Mode' : `Signed in as ${userEmail ?? 'HabitFlow User'}`}
          </Text>
          <Pressable onPress={confirmClearVault} style={[styles.actionBtn, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
            <Trash2 size={16} color={tokens.destructive} />
            <Text style={[styles.actionBtnText, { color: tokens.destructive }]}>Clear Local Data Vault</Text>
          </Pressable>
          <Pressable onPress={() => void signOut()} style={[styles.actionBtn, { backgroundColor: tokens.destructive, borderColor: tokens.destructive }]}>
            <LogOut size={16} color="#ffffff" />
            <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>
              {isOfflineDemo ? 'Exit Offline Demo' : 'Sign Out'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <ChangePasswordModal
        visible={passwordModalOpen}
        isOfflineDemo={isOfflineDemo}
        onClose={() => setPasswordModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 22 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, paddingRight: 8 },
  rowText: { fontSize: 14, fontWeight: '600' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeOption: { width: '48%', borderRadius: 12, borderWidth: 1.5, padding: 10, gap: 4 },
  swatches: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  themeName: { fontSize: 12, fontWeight: '700' },
  themeTag: { fontSize: 10 },
  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  accentDot: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  accentLabel: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 12 },
  actionBtn: { height: 44, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  actionBtnText: { fontSize: 14, fontWeight: '700' },
});
