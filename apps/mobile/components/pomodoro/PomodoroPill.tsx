import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pause, Play, Sparkles, Timer } from 'lucide-react-native';
import { formatPomodoroTime, type PomodoroMode } from '@habitflow/controllers';
import { RADII, SPACING, type NativeThemeTokens } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface PomodoroModeMeta {
  id: PomodoroMode;
  label: string;
  shortLabel: string;
  defaultLabel: string;
  color: string;
}

export function getPomodoroModeMeta(
  mode: PomodoroMode,
  tokens: NativeThemeTokens
): PomodoroModeMeta {
  switch (mode) {
    case 'focus':
      return { id: 'focus', label: 'Focus', shortLabel: 'Focus', defaultLabel: '25m', color: tokens.primary };
    case 'short_break':
      return { id: 'short_break', label: 'Short Break', shortLabel: 'Break', defaultLabel: '5m', color: tokens.success };
    case 'long_break':
      return { id: 'long_break', label: 'Long Break', shortLabel: 'Long', defaultLabel: '15m', color: tokens.info };
    case 'starter_2m':
      return { id: 'starter_2m', label: '2-Min Starter', shortLabel: '2m Start', defaultLabel: '2m', color: tokens.warning };
    case 'urge_10m':
      return { id: 'urge_10m', label: 'Urge Surf', shortLabel: 'Urge', defaultLabel: '10m', color: tokens.destructive };
    case 'gym_rest':
      return { id: 'gym_rest', label: 'Gym Rest', shortLabel: 'Rest', defaultLabel: '90s', color: tokens.chart4 };
  }
}

export const ALL_POMODORO_MODES: PomodoroMode[] = [
  'focus',
  'short_break',
  'long_break',
  'starter_2m',
  'urge_10m',
  'gym_rest',
];

export interface PomodoroPillProps {
  compact?: boolean;
  mode: PomodoroMode;
  timeLeft: number;
  isRunning: boolean;
  pendingUrgeReflection: boolean;
  activeLabel?: string | null;
  onOpenModal: () => void;
  onToggleRun: () => void;
}

export function PomodoroPill({
  compact = false,
  mode,
  timeLeft,
  isRunning,
  pendingUrgeReflection,
  activeLabel,
  onOpenModal,
  onToggleRun,
}: PomodoroPillProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const meta = getPomodoroModeMeta(mode, tokens);

  const handleOpen = () => {
    void Haptics.selectionAsync().catch(() => undefined);
    onOpenModal();
  };

  const handleToggle = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onToggleRun();
  };

  return (
    <View
      style={[styles.pill, compact ? styles.compact : null, { borderColor: tokens.border }]}
    >
      <Pressable
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open timer modal, ${meta.label} ${formatPomodoroTime(timeLeft)}`}
        android_ripple={{ color: tokens.accent }}
        style={[styles.openButton, compact ? styles.compactButton : null]}
      >
        <View style={styles.textCol}>
          <View style={styles.topRow}>
            {pendingUrgeReflection ? (
              <Sparkles size={13} color={meta.color} />
            ) : (
              <Timer size={13} color={meta.color} />
            )}
            <Text style={[styles.timeText, { color: tokens.foreground }]}>
              {pendingUrgeReflection ? 'Check-in' : formatPomodoroTime(timeLeft)}
            </Text>
          </View>
          <Text
            style={[styles.subText, { color: tokens.mutedForeground }]}
            numberOfLines={1}
          >
            {activeLabel || meta.shortLabel}
          </Text>
        </View>
      </Pressable>

      {!compact && !pendingUrgeReflection ? (
        <Pressable
          onPress={handleToggle}
          accessibilityRole="button"
          accessibilityLabel={isRunning ? 'Pause timer' : 'Resume timer'}
          android_ripple={{ color: tokens.accent }}
          style={[styles.actionBtn, { backgroundColor: tokens.secondary }]}
        >
          {isRunning ? (
            <Pause size={18} color={tokens.foreground} />
          ) : (
            <Play size={18} color={tokens.foreground} />
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  compact: { paddingHorizontal: 0, justifyContent: 'center' },
  openButton: {
    minHeight: 48,
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  compactButton: { paddingHorizontal: SPACING.xs, alignItems: 'center' },
  textCol: {
    flexShrink: 1,
    gap: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.3,
  },
  subText: {
    fontSize: 11,
    fontWeight: '600',
    maxWidth: 110,
  },
  actionBtn: {
    width: 48,
    height: 48,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
