import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Flame } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar } from '../ui';
import { SyncStatusBadge } from '../sync/SyncStatusBadge';

export interface MomentumHeroProps {
  completedHabits: number;
  totalHabits: number;
  completionRate: number;
  activeStreak: number;
  onPressSyncStatus: () => void;
}

export function MomentumHero({
  completedHabits,
  totalHabits,
  completionRate,
  activeStreak,
  onPressSyncStatus,
}: MomentumHeroProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const safeRate = Number.isFinite(completionRate)
    ? Math.max(0, Math.min(100, Math.round(completionRate)))
    : 0;

  return (
    <Card style={styles.card}>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statPill,
            { backgroundColor: tokens.accent, borderColor: tokens.border },
          ]}
        >
          <Flame size={14} color={tokens.warning} />
          <Text style={[styles.statText, { color: tokens.foreground }]}>
            {activeStreak}d streak
          </Text>
        </View>
        <SyncStatusBadge onPress={onPressSyncStatus} />
      </View>

      <View style={styles.progressWrap}>
        <ProgressBar
          progress={safeRate}
          tone={safeRate >= 80 ? 'success' : 'primary'}
          height={10}
          label={`Daily Momentum (${completedHabits}/${totalHabits} habits)`}
          showPercentage
          accessibilityLabel={`Daily momentum ${safeRate} percent`}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  statText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressWrap: {
    marginTop: 2,
  },
});
