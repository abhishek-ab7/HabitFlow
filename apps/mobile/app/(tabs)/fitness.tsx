import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Dumbbell, Flame, Pill, Repeat, SlidersHorizontal } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { AmbientCanvas, ScreenHeader } from '../../components/ui';
import { FuelTab, GymTab, RoutineQuitTab, SupplementsTab } from '../../components/fitness';
import { FitnessProfileSheet } from '../../components/fitness/FitnessProfileSheet';

type FitnessSubTab = 'fuel' | 'gym' | 'supps' | 'routine';

const TABS: { id: FitnessSubTab; label: string }[] = [
  { id: 'fuel', label: 'Fuel' },
  { id: 'gym', label: 'Gym' },
  { id: 'supps', label: 'Supps' },
  { id: 'routine', label: 'Routine' },
];

export default function FitnessTabScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, material } = useAppTheme();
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

  const renderTabIcon = (id: FitnessSubTab, active: boolean) => {
    const color = active ? tokens.primaryForeground : tokens.mutedForeground;
    switch (id) {
      case 'fuel':
        return <Flame size={14} color={color} />;
      case 'gym':
        return <Dumbbell size={14} color={color} />;
      case 'supps':
        return <Pill size={14} color={color} />;
      case 'routine':
        return <Repeat size={14} color={color} />;
    }
  };

  const segRadius = material.radii.chip === 9999 ? 9999 : material.radii.card;
  const segBtnRadius = material.radii.chip === 9999 ? 9999 : Math.max(6, material.radii.subtle);

  return (
    <AmbientCanvas domain="fitness">
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader
          title="Fitness Hub"
          domain="fitness"
          subtitle="Fuel, workouts, supplement ROI & anchor routines"
          bordered={false}
          rightAction={
            <Pressable
              onPress={() => setProfileOpen(true)}
              accessibilityLabel="Fitness Targets"
              style={{
                padding: 8,
                borderRadius: material.radii.chip === 9999 ? 9999 : material.radii.input,
                borderWidth: 1,
                borderColor: material.surfaces.card.borderColor,
                backgroundColor: material.surfaces.card.backgroundColor,
              }}
            >
              <SlidersHorizontal size={17} color={tokens.foreground} />
            </Pressable>
          }
        />

        <View style={styles.segmentWrap}>
          <View
            style={[
              styles.segmentBar,
              {
                borderRadius: segRadius,
                backgroundColor: material.surfaces.card.backgroundColor,
                borderColor: material.surfaces.card.borderColor,
              },
            ]}
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => handleTabChange(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  android_ripple={{ color: tokens.accent }}
                  style={[
                    styles.segmentBtn,
                    { borderRadius: segBtnRadius },
                    active ? { backgroundColor: tokens.primary } : undefined,
                  ]}
                >
                  {renderTabIcon(tab.id, active)}
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: active ? tokens.primaryForeground : tokens.mutedForeground },
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + (material.floatingTabBar ? 92 : 84) },
          ]}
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
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  segmentWrap: {
    paddingHorizontal: SPACING.pagePadding,
    paddingBottom: SPACING.md,
  },
  segmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADII.xl,
    borderWidth: 1,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  segmentLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  content: {
    paddingHorizontal: SPACING.pagePadding,
    paddingTop: 2,
  },
});
