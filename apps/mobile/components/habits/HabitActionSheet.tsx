import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Archive,
  Coffee,
  Edit3,
  Snowflake,
  Timer,
} from 'lucide-react-native';
import type { Habit } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { ModalSheet } from '../ui';

export interface HabitActionSheetProps {
  visible: boolean;
  habit: Habit;
  onClose: () => void;
  onRestDay: () => void;
  onFreeze: () => void;
  onUrgeSurf: () => void;
  onEdit: () => void;
  onArchive: () => void;
}

export function HabitActionSheet({
  visible,
  habit,
  onClose,
  onRestDay,
  onFreeze,
  onUrgeSurf,
  onEdit,
  onArchive,
}: HabitActionSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={habit.icon ? `${habit.icon} ${habit.name}` : habit.name}
      subtitle="Quick habit actions for today"
    >
      <View style={styles.actionsList}>
        <ActionRow
          icon={<Coffee size={18} color={tokens.rest} />}
          label="Rest Day"
          hint="Pause without breaking streak"
          onPress={onRestDay}
        />
        <ActionRow
          icon={<Snowflake size={18} color={tokens.info} />}
          label="Freeze Streak"
          hint="Protect today's streak with a freeze"
          onPress={onFreeze}
        />
        <ActionRow
          icon={<Timer size={18} color={tokens.warning} />}
          label="10-Min Urge Surf"
          hint="Start a 10-minute urge timer"
          onPress={onUrgeSurf}
        />
        <ActionRow
          icon={<Edit3 size={18} color={tokens.primary} />}
          label="Edit Habit"
          hint="Change schedule, target, or category"
          onPress={onEdit}
        />
        <ActionRow
          icon={<Archive size={18} color={tokens.destructive} />}
          label="Archive Habit"
          hint="Remove from active list"
          destructive
          onPress={onArchive}
        />
      </View>
    </ModalSheet>
  );
}

interface ActionRowProps {
  icon: React.ReactNode;
  label: string;
  hint: string;
  destructive?: boolean;
  onPress: () => void;
}

function ActionRow({
  icon,
  label,
  hint,
  destructive = false,
  onPress,
}: ActionRowProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{ color: tokens.accent }}
      style={[
        styles.actionRow,
        { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
      ]}
    >
      <View style={styles.actionIcon}>{icon}</View>
      <View style={styles.actionText}>
        <Text
          style={[
            styles.actionLabel,
            { color: destructive ? tokens.destructive : tokens.foreground },
          ]}
        >
          {label}
        </Text>
        <Text style={[styles.actionHint, { color: tokens.mutedForeground }]}>
          {hint}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  actionsList: { gap: SPACING.sm },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  actionIcon: { width: 24, alignItems: 'center' },
  actionText: { flex: 1, gap: 2 },
  actionLabel: { fontSize: 15, fontWeight: '700' },
  actionHint: { fontSize: 12 },
});
