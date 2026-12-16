import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import {
  BarChart3,
  CheckSquare,
  ChevronRight,
  Cloud,
  ListTodo,
  Palette,
  Sparkles,
  Target,
  User,
  X,
} from 'lucide-react-native';
import { useUserSettingsStore } from '@habitflow/controllers';
import type { DomainKey } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../theme/material-engine';
import { useAppTheme } from '../theme/ThemeProvider';
import { DomainPlinth } from './ui/DomainPrimitives';
import { QuickThemeSheet } from './theme/QuickThemeSheet';

interface MoreMenuItem {
  href: '/habits' | '/tasks' | '/goals' | '/daily-brief' | '/analytics' | '/sync-status' | '/settings';
  label: string;
  description: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  domain: DomainKey;
}

const MORE_ITEMS: MoreMenuItem[] = [
  {
    href: '/daily-brief',
    label: 'Daily Brief',
    description: 'Morning Safe-Spend & MITs / Evening 30s Wrap-Up',
    icon: Sparkles,
    domain: 'ai',
  },
  {
    href: '/habits',
    label: 'Habits & Routines',
    description: 'Daily streaks, anti-habits & anchor blocks',
    icon: CheckSquare,
    domain: 'habits',
  },
  {
    href: '/tasks',
    label: 'Tasks',
    description: 'Priorities, Eisenhower matrix & daily checklist',
    icon: ListTodo,
    domain: 'tasks',
  },
  {
    href: '/goals',
    label: 'Goals',
    description: 'SMART goals, financial targets & roadmaps',
    icon: Target,
    domain: 'goals',
  },
  {
    href: '/analytics',
    label: 'Analytics',
    description: 'Spending correlations, pace charts & heatmaps',
    icon: BarChart3,
    domain: 'analytics',
  },
  {
    href: '/sync-status',
    label: 'Sync & Diagnostics',
    description: 'Cloud sync queue, outbox & conflict resolver',
    icon: Cloud,
    domain: 'analytics',
  },
  {
    href: '/settings',
    label: 'Settings & Profile',
    description: 'Theme Studio, notifications, backup & account',
    icon: User,
    domain: 'ai',
  },
];

export interface MoreSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function MoreSheet({ visible, onClose }: MoreSheetProps): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);
  const [quickThemeOpen, setQuickThemeOpen] = useState(false);

  const vis = React.useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);

  const visibleItems = React.useMemo(() => {
    const rules: Record<string, boolean> = {
      '/habits': vis.showFitness,
      '/tasks': vis.showTasks,
      '/goals': vis.showGoals,
      '/analytics': vis.showFinance,
    };
    return MORE_ITEMS.filter((item) => rules[item.href] ?? true);
  }, [vis]);

  const chromeSpec = material.surfaces.chrome;

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <Pressable
          style={[
            styles.backdrop,
            { backgroundColor: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(10,16,27,0.42)' },
          ]}
          onPress={onClose}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.sheet,
              {
                borderTopLeftRadius: material.radii.sheet,
                borderTopRightRadius: material.radii.sheet,
                backgroundColor: chromeSpec.backgroundColor,
                borderColor: chromeSpec.borderColor,
                elevation: chromeSpec.elevation,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
          >
            {material.specular.enabled ? (
              <View
                pointerEvents="none"
                style={[styles.specularRim, { backgroundColor: material.specular.chromeRimColor }]}
              />
            ) : null}

            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: tokens.border }]} />
            </View>

            <View style={[styles.header, { borderBottomColor: tokens.border }]}>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: tokens.foreground }]}>More Workspaces</Text>
                <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
                  Access your productivity and personal growth toolkit
                </Text>
              </View>
              <View style={styles.headerRight}>
                <Pressable
                  onPress={() => {
                    onClose();
                    setQuickThemeOpen(true);
                  }}
                  accessibilityLabel="Quick Appearance Switcher"
                  style={[
                    styles.themeQuickBtn,
                    {
                      borderRadius: material.radii.chip,
                      backgroundColor: hexWithAlpha(tokens.primary, isDark ? 0.2 : 0.12),
                      borderColor: hexWithAlpha(tokens.primary, 0.35),
                    },
                  ]}
                >
                  <Palette size={14} color={tokens.primary} />
                  <Text style={[styles.themeQuickText, { color: tokens.primary }]}>Theme</Text>
                </Pressable>

                <Pressable
                  onPress={onClose}
                  accessibilityLabel="Close More sheet"
                  style={[styles.closeBtn, { backgroundColor: tokens.muted }]}
                >
                  <X size={18} color={tokens.mutedForeground} />
                </Pressable>
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.list}>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const iconColor = domainAccents[item.domain];
                return (
                  <Pressable
                    key={item.href}
                    onPress={() => {
                      onClose();
                      router.push(item.href);
                    }}
                    style={[
                      styles.itemRow,
                      {
                        borderRadius: material.radii.subtle + 2,
                        backgroundColor: isActive
                          ? hexWithAlpha(iconColor, isDark ? 0.18 : 0.1)
                          : material.surfaces.subtle.backgroundColor,
                        borderColor: isActive ? iconColor : material.surfaces.subtle.borderColor,
                      },
                    ]}
                  >
                    <DomainPlinth domain={item.domain} size="md">
                      <Icon size={18} color={iconColor} />
                    </DomainPlinth>
                    <View style={styles.itemText}>
                      <View style={styles.itemTitleRow}>
                        <Text style={[styles.itemLabel, { color: tokens.foreground }]}>{item.label}</Text>
                        {isActive ? (
                          <Text style={[styles.activeTag, { color: iconColor }]}>Active</Text>
                        ) : null}
                      </View>
                      <Text style={[styles.itemDesc, { color: tokens.mutedForeground }]} numberOfLines={1}>
                        {item.description}
                      </Text>
                    </View>
                    <ChevronRight size={18} color={tokens.mutedForeground} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <QuickThemeSheet
        visible={quickThemeOpen}
        onClose={() => setQuickThemeOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '85%',
    overflow: 'hidden',
    position: 'relative',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    zIndex: 2,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerText: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themeQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  themeQuickText: {
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: 16,
    gap: 10,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  activeTag: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemDesc: {
    fontSize: 12,
  },
});
