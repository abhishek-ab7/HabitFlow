import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, Settings, Sparkles, Trophy } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar } from '../ui';
import { SyncStatusBadge } from '../sync/SyncStatusBadge';

export interface MomentumHeroProps {
  displayName: string;
  completedHabits: number;
  totalHabits: number;
  completionRate: number;
  activeStreak: number;
  level: number;
  xp: number;
  onPressSyncStatus: () => void;
  onPressSettings: () => void;
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function MomentumHero({
  displayName,
  completedHabits,
  totalHabits,
  completionRate,
  activeStreak,
  level,
  xp,
  onPressSyncStatus,
  onPressSettings,
}: MomentumHeroProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const safeRate = Number.isFinite(completionRate)
    ? Math.max(0, Math.min(100, Math.round(completionRate)))
    : 0;
  const xpInLevel = Math.max(0, xp % 100);

  return (
    <Card elevated style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.greetingWrap}>
          <Text style={[styles.greeting, { color: tokens.mutedForeground }]}>
            {getTimeOfDayGreeting()}
          </Text>
          <Text style={[styles.name, { color: tokens.foreground }]} numberOfLines={1}>
            {displayName}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <SyncStatusBadge onPress={onPressSyncStatus} />
          <Pressable
            onPress={onPressSettings}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
            android_ripple={{ color: tokens.accent }}
            style={[
              styles.iconBtn,
              { backgroundColor: tokens.card, borderColor: tokens.border },
            ]}
          >
            <Settings size={18} color={tokens.foreground} />
          </Pressable>
        </View>
      </View>

      <View style={styles.badgesRow}>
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

        <View
          style={[
            styles.statPill,
            { backgroundColor: tokens.accent, borderColor: tokens.border },
          ]}
        >
          <Trophy size={14} color={tokens.primary} />
          <Text style={[styles.statText, { color: tokens.foreground }]}>
            Lvl {level} · {xp.toLocaleString('en-IN')} XP
          </Text>
        </View>

        <View
          style={[
            styles.statPill,
            { backgroundColor: tokens.secondary, borderColor: tokens.border },
          ]}
        >
          <Sparkles size={13} color={tokens.info} />
          <Text style={[styles.statSubText, { color: tokens.mutedForeground }]}>
            {100 - xpInLevel} XP to Lvl {level + 1}
          </Text>
        </View>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  greetingWrap: {
    flex: 1,
    gap: 2,
  },
  greeting: {
    fontSize: 12,
    fontWeight: '600',
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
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
  statSubText: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressWrap: {
    marginTop: 2,
  },
});
