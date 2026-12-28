import { useFinanceAccess } from '../../components/security/BiometricFinanceGate';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Activity, CheckSquare, Sparkles, Wallet } from 'lucide-react-native';
import type { AnalyticsRangeKey } from '@habitflow/core';
import { useLifeOsAnalytics } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useMobileApp } from '../../services/bootstrap';
import { useAppTheme } from '../../theme/ThemeProvider';
import { AmbientCanvas, Chip, ScreenHeader } from '../../components/ui';
import { PulseTab } from '../../components/analytics/PulseTab';
import { HabitsAnalyticsTab } from '../../components/analytics/HabitsAnalyticsTab';
import { FinanceAnalyticsTab } from '../../components/analytics/FinanceAnalyticsTab';
import { FitnessAnalyticsTab } from '../../components/analytics/FitnessAnalyticsTab';

type AnalyticsTabId = 'pulse' | 'habits' | 'finance' | 'fitness';

const TABS: { id: AnalyticsTabId; label: string }[] = [
  { id: 'pulse', label: 'Pulse' },
  { id: 'habits', label: 'Habits' },
  { id: 'finance', label: 'Finance' },
  { id: 'fitness', label: 'Fitness' },
];

const RANGES: AnalyticsRangeKey[] = ['7d', '30d', '90d'];

export default function AnalyticsTabScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, material } = useAppTheme();
  const { triggerSync } = useMobileApp();

  const [activeTab, setActiveTab] = useState<AnalyticsTabId>('pulse');
  const [range, setRange] = useState<AnalyticsRangeKey>('30d');
  const [refreshing, setRefreshing] = useState(false);

  const { canViewDetails } = useFinanceAccess();
  const snapshot = useLifeOsAnalytics(range, undefined, canViewDetails);
  const visibleTab = !canViewDetails && activeTab === 'finance' ? 'pulse' : activeTab;

  const handleRefresh = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setRefreshing(true);
    try {
      await triggerSync();
    } finally {
      setRefreshing(false);
    }
  }, [triggerSync]);

  const handleTabChange = (tab: AnalyticsTabId) => {
    if (tab === activeTab) return;
    void Haptics.selectionAsync().catch(() => undefined);
    setActiveTab(tab);
  };

  const handleRangeChange = (next: AnalyticsRangeKey) => {
    if (next === range) return;
    void Haptics.selectionAsync().catch(() => undefined);
    setRange(next);
  };

  const renderTabIcon = (id: AnalyticsTabId, active: boolean) => {
    const color = active ? tokens.primaryForeground : tokens.mutedForeground;
    switch (id) {
      case 'pulse':
        return <Sparkles size={13} color={color} />;
      case 'habits':
        return <CheckSquare size={13} color={color} />;
      case 'finance':
        return <Wallet size={13} color={color} />;
      case 'fitness':
        return <Activity size={13} color={color} />;
    }
  };

  const segRadius = material.radii.chip === 9999 ? 9999 : material.radii.card;
  const segBtnRadius = material.radii.chip === 9999 ? 9999 : Math.max(6, material.radii.subtle);

  return (
    <AmbientCanvas domain="analytics">
      <SafeAreaView style={styles.safe} edges={['top']}>
        <ScreenHeader
          title="Analytics Hub"
          domain="analytics"
          subtitle={`${snapshot.window.label} · Life OS Score ${Math.round(snapshot.lifeOsScore)}/100`}
          rightAction={
            <View style={styles.rangeRow}>
              {RANGES.map((r) => (
                <Chip
                  key={r}
                  label={r}
                  selected={range === r}
                  onPress={() => handleRangeChange(r)}
                />
              ))}
            </View>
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
            {TABS.filter((tab) => tab.id !== 'finance' || canViewDetails).map((tab) => {
              const active = visibleTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => handleTabChange(tab.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.segmentBtn,
                    { borderRadius: segBtnRadius },
                    active ? { backgroundColor: tokens.primary } : null,
                  ]}
                >
                  {renderTabIcon(tab.id, active)}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.segmentLabel,
                      { color: active ? tokens.primaryForeground : tokens.mutedForeground },
                    ]}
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
            { paddingBottom: Math.max(insets.bottom, 24) + (material.floatingTabBar ? 92 : 36) },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                void handleRefresh();
              }}
              tintColor={tokens.primary}
              colors={[tokens.primary]}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {visibleTab === 'pulse' ? <PulseTab snapshot={snapshot} /> : null}
          {visibleTab === 'habits' ? <HabitsAnalyticsTab snapshot={snapshot} /> : null}
          {visibleTab === 'finance' ? <FinanceAnalyticsTab snapshot={snapshot} /> : null}
          {visibleTab === 'fitness' ? <FitnessAnalyticsTab snapshot={snapshot} /> : null}
        </ScrollView>
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  rangeRow: { flexDirection: 'row', gap: 6 },
  segmentWrap: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.sm },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: 4,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: RADII.md,
  },
  segmentLabel: { fontSize: 11, fontWeight: '700' },
  content: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.xs, gap: SPACING.md },
});
