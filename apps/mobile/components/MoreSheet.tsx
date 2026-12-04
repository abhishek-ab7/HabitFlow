import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter, type Href } from 'expo-router';
import { BarChart3, CheckSquare, ChevronRight, Cloud, Dumbbell, ListTodo, Sparkles, Target, User } from 'lucide-react-native';
import { useUserSettingsStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { ModalSheet } from './ui';

const MORE_ITEMS = [
  { href: '/habits', label: 'Habits & Routines', description: 'Daily checklist and streaks', icon: CheckSquare },
  { href: '/tasks', label: 'Tasks', description: 'Priorities and due dates', icon: ListTodo },
  { href: '/goals', label: 'Goals', description: 'Roadmaps and milestones', icon: Target },
  { href: '/fitness', label: 'Fitness', description: 'Meals, workouts, and routines', icon: Dumbbell },
  { href: '/analytics', label: 'Analytics', description: 'Trends across your workspaces', icon: BarChart3 },
  { href: '/daily-brief', label: 'Daily Brief', description: 'Morning plan and evening review', icon: Sparkles },
  { href: '/sync-status', label: 'Sync & Diagnostics', description: 'Sync status and pending changes', icon: Cloud },
  { href: '/settings', label: 'Settings & Profile', description: 'Appearance, notifications, and account', icon: User },
] as const;

export function MoreSheet({
  visible,
  onClose,
  primaryDestination,
}: {
  visible: boolean;
  onClose: () => void;
  primaryDestination: string;
}): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const { tokens } = useAppTheme();
  const settings = useUserSettingsStore((state) => state.settings);
  const getModuleVisibility = useUserSettingsStore((state) => state.getModuleVisibility);
  const visibility = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);
  const routes: Partial<Record<(typeof MORE_ITEMS)[number]['href'], boolean>> = {
    '/tasks': visibility.showTasks,
    '/goals': visibility.showGoals,
    '/fitness': visibility.showFitness && primaryDestination !== 'fitness',
    '/analytics': primaryDestination !== 'analytics',
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="More Workspaces">
      {MORE_ITEMS.filter(({ href }) => routes[href] !== false).map(({ href, label, description, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Pressable
            key={href}
            onPress={() => {
              onClose();
              if (!active) router.navigate(href as Href);
            }}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={description}
            accessibilityState={{ selected: active }}
            android_ripple={{ color: tokens.accent }}
            style={[styles.row, active ? { backgroundColor: tokens.accent } : null]}
          >
            <Icon size={20} color={active ? tokens.primary : tokens.mutedForeground} />
            <View style={styles.copy}>
              <Text style={[styles.label, { color: tokens.foreground }]}>{label}</Text>
              <Text style={[styles.description, { color: tokens.mutedForeground }]}>{description}</Text>
            </View>
            <ChevronRight size={18} color={tokens.mutedForeground} />
          </Pressable>
        );
      })}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    minHeight: 52,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  copy: { flex: 1, gap: 2 },
  label: { fontSize: 15, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 18 },
});
