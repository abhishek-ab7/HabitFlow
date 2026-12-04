import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarChart3, CheckSquare, Dumbbell, Grid2X2, House, Plus, Wallet } from 'lucide-react-native';
import { usePlatform, useUserSettingsStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { MoreSheet } from '../../components/MoreSheet';
import { PomodoroFloatingHost } from '../../components/pomodoro';
import { QuickActionsSheet } from '../../components/QuickActionsSheet';

interface NavSlotProps {
  label: string;
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  onPress: () => void;
  active?: boolean;
  expanded?: boolean;
  primary?: boolean;
}

function NavSlot({ label, icon: Icon, onPress, active, expanded, primary }: NavSlotProps) {
  const { tokens } = useAppTheme();
  const color = active ? tokens.primary : tokens.mutedForeground;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={active === undefined ? 'button' : 'tab'}
      accessibilityLabel={label}
      accessibilityState={{ selected: active, expanded }}
      android_ripple={{ color: tokens.accent }}
      style={styles.slot}
    >
      <View
        style={[
          styles.indicator,
          primary ? { backgroundColor: tokens.primary } : null,
          active ? { backgroundColor: tokens.accent } : null,
        ]}
      >
        <Icon
          size={22}
          color={primary ? tokens.primaryForeground : color}
          strokeWidth={active || primary ? 2.4 : 2}
        />
      </View>
      <Text style={[styles.slotLabel, { color: primary ? tokens.foreground : color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function TabsLayout(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { tokens } = useAppTheme();
  const { sensory } = usePlatform();
  const [moreOpen, setMoreOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);

  const settings = useUserSettingsStore((state) => state.settings);
  const getModuleVisibility = useUserSettingsStore((state) => state.getModuleVisibility);
  const visibility = useMemo(() => getModuleVisibility(), [settings, getModuleVisibility]);
  const rail = width >= 768;
  const extraTab = visibility.showFinance
    ? { name: 'finance', label: 'Finance', icon: Wallet }
    : visibility.showFitness
      ? { name: 'fitness', label: 'Fitness', icon: Dumbbell }
      : { name: 'analytics', label: 'Analytics', icon: BarChart3 };

  const openSheet = (setOpen: (value: boolean) => void) => {
    sensory.trigger('tap');
    setOpen(true);
  };

  return (
    <>
      <Tabs
        backBehavior="history"
        screenOptions={{
          headerShown: false,
          tabBarPosition: rail ? 'left' : 'bottom',
          sceneStyle: { backgroundColor: tokens.background },
        }}
        tabBar={({ state, navigation }) => {
          const selected = state.routes[state.index]?.name;
          const select = (name: string) => {
            const route = state.routes.find((item) => item.name === name);
            if (!route) return;
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (event.defaultPrevented || selected === name) return;
            sensory.trigger('tap');
            navigation.navigate(name);
          };

          return (
            <View
              style={[
                styles.bar,
                rail ? styles.rail : styles.bottom,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.border,
                  paddingTop: rail ? insets.top + SPACING.md : SPACING.xs,
                  paddingBottom: Math.max(insets.bottom, SPACING.sm),
                  paddingLeft: insets.left + SPACING.xs,
                  paddingRight: rail ? SPACING.xs : insets.right + SPACING.xs,
                },
              ]}
            >
              {!rail ? <PomodoroFloatingHost /> : null}
              <View style={rail ? styles.railItems : styles.barItems}>
                <NavSlot label="Home" active={selected === 'index'} icon={House} onPress={() => select('index')} />
                <NavSlot label="Habits" active={selected === 'habits'} icon={CheckSquare} onPress={() => select('habits')} />
                <NavSlot label="Capture" primary expanded={captureOpen} icon={Plus} onPress={() => openSheet(setCaptureOpen)} />
                <NavSlot label={extraTab.label} active={selected === extraTab.name} icon={extraTab.icon} onPress={() => select(extraTab.name)} />
                <NavSlot label="More" expanded={moreOpen} icon={Grid2X2} onPress={() => openSheet(setMoreOpen)} />
              </View>
              {rail ? <PomodoroFloatingHost compact /> : null}
            </View>
          );
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="fitness" />
        <Tabs.Screen name="finance" />
        <Tabs.Screen name="habits" />
        <Tabs.Screen name="analytics" />
      </Tabs>
      <MoreSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        primaryDestination={extraTab.name}
      />
      <QuickActionsSheet
        visible={captureOpen}
        showFinance={visibility.showFinance}
        onClose={() => setCaptureOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: SPACING.xs,
  },
  bottom: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rail: {
    width: 112,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  barItems: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'stretch',
  },
  railItems: {
    gap: SPACING.xs,
  },
  slot: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 56,
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  indicator: {
    minWidth: 48,
    minHeight: 32,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotLabel: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
});
