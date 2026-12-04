import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import {
  BarChart3,
  CheckSquare,
  ChevronRight,
  Cloud,
  ListTodo,
  Sparkles,
  Target,
  User,
  X,
} from 'lucide-react-native';
import { useUserSettingsStore } from '@habitflow/controllers';
import { useAppTheme } from '../theme/ThemeProvider';

interface MoreMenuItem {
  href: '/habits' | '/tasks' | '/goals' | '/daily-brief' | '/analytics' | '/sync-status' | '/settings';
  label: string;
  description: string;
  icon: React.ComponentType<{ size?: number; color?: string }>;
  tintKey: 'success' | 'info' | 'warning' | 'primary' | 'mutedForeground';
}

const MORE_ITEMS: MoreMenuItem[] = [
  {
    href: '/daily-brief',
    label: 'Daily Brief',
    description: 'Morning Safe-Spend & MITs / Evening 30s Wrap-Up',
    icon: Sparkles,
    tintKey: 'primary',
  },
  {
    href: '/habits',
    label: 'Habits & Routines',
    description: 'Daily streaks, anti-habits & anchor blocks',
    icon: CheckSquare,
    tintKey: 'success',
  },
  {
    href: '/tasks',
    label: 'Tasks',
    description: 'Priorities, Eisenhower matrix & daily checklist',
    icon: ListTodo,
    tintKey: 'info',
  },
  {
    href: '/goals',
    label: 'Goals',
    description: 'SMART goals, financial targets & roadmaps',
    icon: Target,
    tintKey: 'warning',
  },
  {
    href: '/analytics',
    label: 'Analytics',
    description: 'Spending correlations, pace charts & heatmaps',
    icon: BarChart3,
    tintKey: 'primary',
  },
  {
    href: '/sync-status',
    label: 'Sync & Diagnostics',
    description: 'Cloud sync queue, outbox & conflict resolver',
    icon: Cloud,
    tintKey: 'info',
  },
  {
    href: '/settings',
    label: 'Settings & Profile',
    description: 'Appearance, notifications, backup & account',
    icon: User,
    tintKey: 'mutedForeground',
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
  const { tokens } = useAppTheme();
  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);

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

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.border,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: tokens.border }]} />
          </View>

          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <View>
              <Text style={[styles.title, { color: tokens.foreground }]}>More Workspaces</Text>
              <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
                Access your productivity and personal growth toolkit
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityLabel="Close More sheet"
              style={[styles.closeBtn, { backgroundColor: tokens.muted }]}
            >
              <X size={18} color={tokens.mutedForeground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            {visibleItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
              const iconColor = tokens[item.tintKey];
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
                      backgroundColor: isActive ? tokens.accent : tokens.background,
                      borderColor: isActive ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <View style={[styles.iconBadge, { backgroundColor: tokens.cardElevated, borderColor: tokens.border }]}>
                    <Icon size={20} color={iconColor} />
                  </View>
                  <View style={styles.itemText}>
                    <View style={styles.itemTitleRow}>
                      <Text style={[styles.itemLabel, { color: tokens.foreground }]}>{item.label}</Text>
                      {isActive ? (
                        <Text style={[styles.activeTag, { color: tokens.primary }]}>Active</Text>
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
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '85%',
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
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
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
    borderRadius: 14,
    borderWidth: 1,
  },
  iconBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
