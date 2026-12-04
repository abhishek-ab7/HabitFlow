import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Dumbbell, Flame, Pill, Repeat, SlidersHorizontal } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { ScreenHeader } from '../../components/ui';
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs';
import { FuelTab, GymTab, RoutineQuitTab, SupplementsTab } from '../../components/fitness';
import { FitnessProfileSheet } from '../../components/fitness/FitnessProfileSheet';

type FitnessSubTab = 'fuel' | 'gym' | 'supps' | 'routine';

const TABS = [
  { id: 'fuel', label: 'Fuel', icon: Flame },
  { id: 'gym', label: 'Gym', icon: Dumbbell },
  { id: 'supps', label: 'Supps', icon: Pill },
  { id: 'routine', label: 'Routine', icon: Repeat },
] as const;

export default function FitnessTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { triggerSync } = useMobileApp();

  const [activeTab, setActiveTab] = useState<FitnessSubTab>('fuel');
  const [refreshing, setRefreshing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleRefresh = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setRefreshing(true);
    try {
      await triggerSync();
    } finally {
      setRefreshing(false);
    }
  }, [triggerSync]);

  const handleTabChange = (tab: FitnessSubTab) => {
    if (tab === activeTab) return;
    void Haptics.selectionAsync().catch(() => undefined);
    setActiveTab(tab);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScreenHeader
        title="Fitness Hub"
        subtitle="Meals, training, and routines"
        bordered={false}
        rightAction={
          <Pressable
            onPress={() => setProfileOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Fitness Targets"
            android_ripple={{ color: tokens.accent }}
            style={[styles.profileButton, { borderColor: tokens.border, backgroundColor: tokens.card }]}
          >
            <SlidersHorizontal size={20} color={tokens.foreground} />
          </Pressable>
        }
      />

      <WorkspaceTabs label="Fitness sections" items={TABS} selected={activeTab} onChange={handleTabChange} />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={tokens.primary}
            colors={[tokens.primary]}
          />
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {activeTab === 'fuel' ? <FuelTab /> : null}
        {activeTab === 'gym' ? <GymTab /> : null}
        {activeTab === 'supps' ? <SupplementsTab /> : null}
        {activeTab === 'routine' ? <RoutineQuitTab /> : null}
      </ScrollView>

      <FitnessProfileSheet visible={profileOpen} onClose={() => setProfileOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  profileButton: {
    width: 48,
    height: 48,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  content: {
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: SPACING.md,
    paddingBottom: SPACING['2xl'],
  },
});
