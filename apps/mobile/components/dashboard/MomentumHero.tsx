import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Flame, Palette, Settings } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../theme/material-engine';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar } from '../ui';
import { SyncStatusBadge } from '../sync/SyncStatusBadge';

export interface MomentumHeroProps {
  displayName: string;
  completedHabits: number;
  totalHabits: number;
  completionRate: number;
  activeStreak: number;
  onPressSyncStatus: () => void;
  onPressQuickTheme?: () => void;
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
  onPressSyncStatus,
  onPressQuickTheme,
  onPressSettings,
}: MomentumHeroProps): React.JSX.Element {
  const { tokens, material, domainAccents, isDark } = useAppTheme();
  const safeRate = Number.isFinite(completionRate)
    ? Math.max(0, Math.min(100, Math.round(completionRate)))
    : 0;
  const iconBtnRadius = material.radii.chip === 9999 ? 9999 : material.radii.input;

  return (
    <Card surface="hero" domain="habits" style={styles.card}>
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
          {onPressQuickTheme ? (
            <Pressable
              onPress={onPressQuickTheme}
              accessibilityRole="button"
              accessibilityLabel="Quick Appearance Switcher"
              android_ripple={{ color: tokens.accent }}
              style={[
                styles.iconBtn,
                {
                  borderRadius: iconBtnRadius,
                  backgroundColor: material.surfaces.subtle.backgroundColor,
                  borderColor: material.surfaces.subtle.borderColor,
                },
              ]}
            >
              <Palette size={17} color={tokens.primary} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={onPressSettings}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
            android_ripple={{ color: tokens.accent }}
            style={[
              styles.iconBtn,
              {
                borderRadius: iconBtnRadius,
                backgroundColor: material.surfaces.subtle.backgroundColor,
                borderColor: material.surfaces.subtle.borderColor,
              },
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
            {
              backgroundColor: hexWithAlpha(domainAccents.habits, isDark ? 0.16 : 0.12),
              borderColor: hexWithAlpha(domainAccents.habits, 0.3),
            },
          ]}
        >
          <Flame size={14} color={tokens.warning} />
          <Text style={[styles.statText, { color: tokens.foreground }]}>
            {activeStreak}d streak
          </Text>
        </View>
      </View>

      <View style={styles.progressWrap}>
        <ProgressBar
          progress={safeRate}
          domain="habits"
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
