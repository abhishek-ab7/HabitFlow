import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  CheckCircle2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Target,
} from 'lucide-react-native';
import { formatPomodoroTime, type PomodoroMode } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip, ModalSheet, ProgressBar } from '../ui';
import { ALL_POMODORO_MODES, getPomodoroModeMeta } from './PomodoroPill';

export interface PomodoroModalProps {
  visible: boolean;
  onClose: () => void;
  mode: PomodoroMode;
  timeLeft: number;
  duration: number;
  isRunning: boolean;
  completedSessions: number;
  activeTaskTitle: string | null;
  urgeHabitName: string | null;
  pendingUrgeReflection: boolean;
  onSelectMode: (mode: PomodoroMode) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onAdjustDuration: (deltaSecs: number) => void;
  onResolveUrge: (outcome: 'passed' | 'gave_in') => void;
}

export function PomodoroModal({
  visible,
  onClose,
  mode,
  timeLeft,
  duration,
  isRunning,
  completedSessions,
  activeTaskTitle,
  urgeHabitName,
  pendingUrgeReflection,
  onSelectMode,
  onToggleRun,
  onReset,
  onAdjustDuration,
  onResolveUrge,
}: PomodoroModalProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const meta = getPomodoroModeMeta(mode, tokens);

  const stepSecs = mode === 'gym_rest' ? 15 : 60;
  const stepLabel = mode === 'gym_rest' ? '15s' : '1m';

  const progressPct = useMemo(() => {
    if (duration <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round(((duration - timeLeft) / duration) * 100)));
  }, [duration, timeLeft]);

  const handleAdjust = (delta: number) => {
    if (isRunning) return;
    void Haptics.selectionAsync().catch(() => undefined);
    onAdjustDuration(delta);
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Focus & Flow Timer"
      subtitle={
        completedSessions > 0
          ? `${completedSessions} focus session${completedSessions === 1 ? '' : 's'} completed today`
          : 'Background-resilient Android timer'
      }
    >
      {pendingUrgeReflection ? (
        <Card
          elevated
          style={[styles.urgeCard, { borderColor: tokens.destructive }]}
        >
          <View style={styles.urgeHeader}>
            <ShieldAlert size={20} color={tokens.destructive} />
            <Text style={[styles.urgeTitle, { color: tokens.foreground }]}>
              Urge Surf Check-In
            </Text>
          </View>
          <Text style={[styles.urgeBody, { color: tokens.mutedForeground }]}>
            {urgeHabitName
              ? `10 minutes are up for "${urgeHabitName}". How did it go?`
              : '10 minutes are up. Did the urge pass?'}
          </Text>
          <View style={styles.urgeActions}>
            <Button
              label="Passed"
              variant="primary"
              size="md"
              leftIcon={<CheckCircle2 size={16} color={tokens.primaryForeground} />}
              onPress={() => onResolveUrge('passed')}
              style={styles.flexBtn}
            />
            <Button
              label="Gave In"
              variant="destructive"
              size="md"
              onPress={() => onResolveUrge('gave_in')}
              style={styles.flexBtn}
            />
          </View>
        </Card>
      ) : null}

      <View style={styles.modeGrid}>
        {ALL_POMODORO_MODES.map((m) => {
          const item = getPomodoroModeMeta(m, tokens);
          return (
            <Chip
              key={m}
              label={`${item.shortLabel} · ${item.defaultLabel}`}
              selected={mode === m}
              color={item.color}
              onPress={() => onSelectMode(m)}
            />
          );
        })}
      </View>

      <Card elevated style={styles.timerCard}>
        {activeTaskTitle || urgeHabitName ? (
          <View style={[styles.taskBanner, { backgroundColor: tokens.muted }]}>
            <Target size={14} color={meta.color} />
            <Text
              style={[styles.taskBannerText, { color: tokens.foreground }]}
              numberOfLines={1}
            >
              {activeTaskTitle ?? urgeHabitName}
            </Text>
          </View>
        ) : null}

        <Text style={[styles.modeHeading, { color: meta.color }]}>
          {meta.label}
        </Text>

        <Text style={[styles.clockText, { color: tokens.foreground }]}>
          {formatPomodoroTime(timeLeft)}
        </Text>

        <View style={styles.adjustRow}>
          <Pressable
            onPress={() => handleAdjust(-stepSecs)}
            disabled={isRunning}
            accessibilityRole="button"
            accessibilityLabel={`Decrease duration by ${stepLabel}`}
            style={[
              styles.adjustBtn,
              {
                backgroundColor: tokens.muted,
                borderColor: tokens.border,
                opacity: isRunning ? 0.4 : 1,
              },
            ]}
          >
            <Minus size={16} color={tokens.foreground} />
            <Text style={[styles.adjustText, { color: tokens.foreground }]}>{stepLabel}</Text>
          </Pressable>

          <Pressable
            onPress={() => handleAdjust(stepSecs)}
            disabled={isRunning}
            accessibilityRole="button"
            accessibilityLabel={`Increase duration by ${stepLabel}`}
            style={[
              styles.adjustBtn,
              {
                backgroundColor: tokens.muted,
                borderColor: tokens.border,
                opacity: isRunning ? 0.4 : 1,
              },
            ]}
          >
            <Plus size={16} color={tokens.foreground} />
            <Text style={[styles.adjustText, { color: tokens.foreground }]}>{stepLabel}</Text>
          </Pressable>
        </View>

        <ProgressBar
          progress={progressPct}
          color={meta.color}
          height={8}
          label={isRunning ? 'Running in background-safe mode' : 'Paused / Ready'}
          showPercentage
        />
      </Card>

      <View style={styles.controlsRow}>
        <Button
          label={isRunning ? 'Pause' : 'Start'}
          variant="primary"
          size="lg"
          leftIcon={
            isRunning ? (
              <Pause size={18} color={tokens.primaryForeground} fill={tokens.primaryForeground} />
            ) : (
              <Play size={18} color={tokens.primaryForeground} fill={tokens.primaryForeground} />
            )
          }
          onPress={onToggleRun}
          style={styles.primaryControl}
        />
        <Button
          label="Reset"
          variant="secondary"
          size="lg"
          leftIcon={<RotateCcw size={18} color={tokens.secondaryForeground} />}
          onPress={onReset}
        />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  urgeCard: {
    gap: SPACING.sm,
    borderWidth: 1.5,
  },
  urgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  urgeTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  urgeBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  urgeActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  flexBtn: {
    flex: 1,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  timerCard: {
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.xl,
  },
  taskBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADII.full,
    maxWidth: '100%',
  },
  taskBannerText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  modeHeading: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  clockText: {
    fontSize: 56,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  adjustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  adjustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  adjustText: {
    fontSize: 13,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryControl: {
    flex: 1,
  },
});
