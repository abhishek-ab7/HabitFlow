import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BarChart3,
  CheckSquare,
  Dumbbell,
  LayoutDashboard,
  LayoutGrid,
  Plus,
  Wallet,
} from 'lucide-react-native';
import { usePlatform, useUserSettingsStore } from '@habitflow/controllers';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';
import { MoreSheet } from '../../components/MoreSheet';
import { PomodoroFloatingHost } from '../../components/pomodoro';
import { FloatingQuickActions } from '../../components/FloatingQuickActions';
import { SwipeableTabShell } from '../../components/SwipeableTabShell';

interface NavSlotProps {
  label: string;
  active: boolean;
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  onPress: () => void;
}

function NavSlot({ label, active, icon: Icon, onPress }: NavSlotProps) {
  const { tokens, material, isDark } = useAppTheme();
  const color = active ? tokens.primary : tokens.mutedForeground;
  const activeBg = hexWithAlpha(tokens.primary, isDark ? 0.22 : 0.14);
  const pillRadius =
    material.styleId === 'precision-craft'
      ? 8
      : material.radii.chip === 9999
        ? 9999
        : 12;

  return (
    <Pressable
      onPress={onPress}
      style={styles.slot}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <View
        style={[
          styles.slotInner,
          { borderRadius: pillRadius },
          active ? { backgroundColor: activeBg } : null,
        ]}
      >
        <Icon size={20} color={color} strokeWidth={active ? 2.4 : 2} />
        <Text style={[styles.slotLabel, { color }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export default function TabsLayout(): React.JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { tokens, material } = useAppTheme();
  const { sensory } = usePlatform();
  const [moreOpen, setMoreOpen] = useState(false);

  const settings = useUserSettingsStore((s) => s.settings);
  const getModuleVisibility = useUserSettingsStore((s) => s.getModuleVisibility);
  const vis = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);

  const swipeRoutes = useMemo(() => {
    const routes: string[] = ['/'];
    if (vis.showFitness) routes.push('/fitness');
    if (vis.showFinance) routes.push('/finance');
    routes.push('/habits', '/analytics');
    return routes;
  }, [vis.showFitness, vis.showFinance]);

  const currentTabRoute = pathname === '/index' ? '/' : pathname;

  const handleSwipe = useCallback(
    (delta: -1 | 1) => {
      const idx = swipeRoutes.indexOf(currentTabRoute);
      if (idx === -1) return;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= swipeRoutes.length) return;
      sensory.trigger('tap');
      const target = swipeRoutes[nextIdx];
      router.replace((target === '/' ? '/(tabs)' : `/(tabs)${target}`) as never);
    },
    [currentTabRoute, router, sensory, swipeRoutes]
  );

  const isHome = pathname === '/' || pathname === '/index';
  const isSlot2Active = vis.showFitness ? pathname === '/fitness' : pathname === '/habits';
  const isSlot4Active = vis.showFinance ? pathname === '/finance' : pathname === '/analytics';
  const isMoreActive =
    (vis.showFitness && pathname === '/habits') ||
    (vis.showFinance && pathname === '/analytics') ||
    pathname === '/tasks' ||
    pathname === '/goals' ||
    pathname === '/settings' ||
    pathname === '/sync-status';

  const chromeSpec = material.surfaces.chrome;
  const isFloatingDock = material.floatingTabBar;

  return (
    <SwipeableTabShell
      onSwipeNext={() => handleSwipe(1)}
      onSwipePrev={() => handleSwipe(-1)}
    >
      <Tabs
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: tokens.background },
        }}
        tabBar={() => (
          <View
            pointerEvents="box-none"
            style={
              isFloatingDock
                ? [
                    styles.floatingHost,
                    {
                      backgroundColor: tokens.background,
                      paddingBottom: Math.max(insets.bottom, 8) + 4,
                    },
                  ]
                : undefined
            }
          >
            <View
              style={[
                isFloatingDock ? styles.barFloating : styles.barDocked,
                {
                  backgroundColor: chromeSpec.backgroundColor,
                  borderColor: chromeSpec.borderColor,
                  elevation: chromeSpec.elevation,
                  ...(isFloatingDock
                    ? { borderRadius: material.radii.chrome }
                    : { paddingBottom: Math.max(insets.bottom, 8) }),
                },
              ]}
            >
              {material.specular.enabled ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.specularRim,
                    { backgroundColor: material.specular.chromeRimColor },
                  ]}
                />
              ) : null}

              <View style={styles.barRow}>
                <NavSlot
                  label="Home"
                  active={isHome}
                  icon={LayoutDashboard}
                  onPress={() => router.replace('/(tabs)')}
                />

                {vis.showFitness ? (
                  <NavSlot
                    label="Fitness"
                    active={isSlot2Active}
                    icon={Dumbbell}
                    onPress={() => router.replace('/(tabs)/fitness')}
                  />
                ) : (
                  <NavSlot
                    label="Habits"
                    active={isSlot2Active}
                    icon={CheckSquare}
                    onPress={() => router.replace('/(tabs)/habits')}
                  />
                )}

                <View style={styles.fabSlot}>
                  <Pressable
                    onPress={() => router.push('/capture')}
                    accessibilityRole="button"
                    accessibilityLabel="Quick Capture"
                    style={[
                      styles.fab,
                      {
                        backgroundColor: tokens.primary,
                        borderColor: tokens.background,
                        shadowColor: tokens.primary,
                      },
                    ]}
                  >
                    <Plus size={26} color={tokens.primaryForeground} strokeWidth={2.6} />
                  </Pressable>
                  <Text style={[styles.fabLabel, { color: tokens.mutedForeground }]}>Capture</Text>
                </View>

                {vis.showFinance ? (
                  <NavSlot
                    label="Finance"
                    active={isSlot4Active}
                    icon={Wallet}
                    onPress={() => router.replace('/(tabs)/finance')}
                  />
                ) : (
                  <NavSlot
                    label="Analytics"
                    active={isSlot4Active}
                    icon={BarChart3}
                    onPress={() => router.replace('/(tabs)/analytics')}
                  />
                )}

                <NavSlot
                  label="More"
                  active={isMoreActive}
                  icon={LayoutGrid}
                  onPress={() => setMoreOpen(true)}
                />
              </View>
            </View>
          </View>
        )}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="fitness" />
        <Tabs.Screen name="finance" />
        <Tabs.Screen name="habits" />
        <Tabs.Screen name="analytics" />
      </Tabs>

      <PomodoroFloatingHost />
      <FloatingQuickActions />
      <MoreSheet visible={moreOpen} onClose={() => setMoreOpen(false)} />
    </SwipeableTabShell>
  );
}

const styles = StyleSheet.create({
  floatingHost: {
    paddingHorizontal: 14,
    paddingTop: 4,
  },
  barFloating: {
    borderWidth: 1,
    paddingTop: 6,
    paddingBottom: 6,
    position: 'relative',
    overflow: 'visible',
  },
  barDocked: {
    borderTopWidth: 1,
    paddingTop: 6,
    position: 'relative',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
    zIndex: 2,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 58,
    paddingHorizontal: 6,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  slotInner: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 10,
    gap: 3,
  },
  slotLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  fabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
    paddingBottom: 2,
  },
  fab: {
    position: 'absolute',
    top: -18,
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  fabLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
});
