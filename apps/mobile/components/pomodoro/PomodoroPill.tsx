import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  mode: PomodoroMode;
  timeLeft: number;
  isRunning: boolean;
  pendingUrgeReflection: boolean;
  activeLabel?: string | null;
  onOpenModal: () => void;
  onToggleRun: () => void;
}

export function PomodoroPill({
  mode,
  timeLeft,
  isRunning,
  pendingUrgeReflection,
  activeLabel,
  onOpenModal,
  onToggleRun,
}: PomodoroPillProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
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
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: 84 + insets.bottom }]}
    >
      <Pressable
        onPress={handleOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open timer modal, ${meta.label} ${formatPomodoroTime(timeLeft)}`}
        android_ripple={{ color: tokens.accent }}
        style={[
          styles.pill,
          {
            backgroundColor: tokens.cardElevated,
            borderColor: meta.color,
          },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: meta.color }]} />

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

        {!pendingUrgeReflection ? (
          <Pressable
            onPress={handleToggle}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={isRunning ? 'Pause timer' : 'Resume timer'}
            android_ripple={{ color: 'rgba(255,255,255,0.2)', borderless: true }}
            style={[styles.actionBtn, { backgroundColor: meta.color }]}
          >
            {isRunning ? (
              <Pause size={14} color={tokens.primaryForeground} fill={tokens.primaryForeground} />
            ) : (
              <Play size={14} color={tokens.primaryForeground} fill={tokens.primaryForeground} />
            )}
          </Pressable>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: SPACING.pagePadding,
    zIndex: 40,
    elevation: 14,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: RADII.full,
    borderWidth: 1.5,
    maxWidth: 210,
    elevation: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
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
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
