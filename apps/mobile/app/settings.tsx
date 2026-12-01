import React, { useMemo } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, LogOut, Moon, Sun, Trash2 } from 'lucide-react-native';
import { useUserSettingsStore } from '@habitflow/controllers';
import { ACCENT_OVERRIDES, COLOR_THEMES, oklchToHex } from '@habitflow/ui-tokens';
import { useMobileApp } from '../services/bootstrap';
import { useAppTheme } from '../theme/ThemeProvider';
import { SyncStatusPanel } from '../components/sync/SyncStatusPanel';

export default function SettingsScreen(): React.JSX.Element {
  const router = useRouter();
  const { tokens, themeId, mode, accentId, isDark, setThemeId, toggleMode, setAccentId } = useAppTheme();
  const { userEmail, isOfflineDemo, signOut, clearAllLocalData } = useMobileApp();
  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);
  const setModuleVisibility = useUserSettingsStore((s) => s.setModuleVisibility);

  const vis = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);

  const confirmClearVault = () => {
    Alert.alert(
      'Clear Local Data Vault',
      'This removes all locally cached habits, fitness logs, and finance records from this device.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Vault',
          style: 'destructive',
          onPress: () => {
            void clearAllLocalData();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top', 'bottom']}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} accessibilityLabel="Go back">
          <ArrowLeft size={22} color={tokens.foreground} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>Settings & Profile</Text>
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
            <Switch
              value={isDark}
              onValueChange={() => void toggleMode()}
              trackColor={{ false: tokens.muted, true: tokens.primary }}
              thumbColor={tokens.foreground}
            />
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
                  style={[
                    styles.themeOption,
                    {
                      backgroundColor: tokens.background,
                      borderColor: selected ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <View style={styles.swatches}>
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.bg) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.primary) }]} />
                    <View style={[styles.dot, { backgroundColor: oklchToHex(preview.secondary) }]} />
                  </View>
                  <Text style={[styles.themeName, { color: tokens.foreground }]} numberOfLines={1}>
                    {theme.name}
                  </Text>
                  <Text style={[styles.themeTag, { color: tokens.mutedForeground }]} numberOfLines={1}>
                    {theme.tagline}
                  </Text>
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
                    {
                      backgroundColor: selected ? tokens.accent : tokens.background,
                      borderColor: selected ? tokens.primary : tokens.border,
                    },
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
              <Switch
                value={val}
                onValueChange={(next) => void setModuleVisibility({ [key]: next })}
                trackColor={{ false: tokens.muted, true: tokens.primary }}
                thumbColor={tokens.foreground}
              />
            </View>
          ))}
        </View>

        <SyncStatusPanel />

        <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionTitle, { color: tokens.foreground }]}>Account & Data Vault</Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            {isOfflineDemo ? 'Running in Offline Demo Mode' : `Signed in as ${userEmail ?? 'HabitFlow User'}`}
          </Text>

          <Pressable
            onPress={confirmClearVault}
            style={[styles.actionBtn, { backgroundColor: tokens.background, borderColor: tokens.border }]}
          >
            <Trash2 size={16} color={tokens.destructive} />
            <Text style={[styles.actionBtnText, { color: tokens.destructive }]}>Clear Local Data Vault</Text>
          </Pressable>

          <Pressable
            onPress={() => void signOut()}
            style={[styles.actionBtn, { backgroundColor: tokens.destructive, borderColor: tokens.destructive }]}
          >
            <LogOut size={16} color="#ffffff" />
            <Text style={[styles.actionBtnText, { color: '#ffffff' }]}>
              {isOfflineDemo ? 'Exit Offline Demo' : 'Sign Out'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  spacer: { width: 22 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '800' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowText: { fontSize: 14, fontWeight: '600' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeOption: { width: '48%', borderRadius: 12, borderWidth: 1.5, padding: 10, gap: 4 },
  swatches: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  themeName: { fontSize: 12, fontWeight: '700' },
  themeTag: { fontSize: 10 },
  accentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  accentDot: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  accentLabel: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 12 },
  actionBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionBtnText: { fontSize: 14, fontWeight: '700' },
});
