import React from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { WEEKDAY_PILLS, type HabitFrequencyType } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Chip } from '../ui';

const FREQ_OPTIONS: { value: HabitFrequencyType; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly_flexible', label: 'Weekly' },
  { value: 'specific_days', label: 'Specific Days' },
  { value: 'interval', label: 'Interval' },
];

export interface HabitFormScheduleSectionProps {
  frequencyType: HabitFrequencyType;
  onFrequencyTypeChange: (next: HabitFrequencyType) => void;
  targetDays: number;
  onTargetDaysChange: (next: number) => void;
  scheduledDays: number[];
  onToggleWeekday: (day: number) => void;
  intervalDays: number;
  onIntervalDaysChange: (next: number) => void;
  isQuantitative: boolean;
  onQuantitativeChange: (next: boolean) => void;
  targetValueStr: string;
  onTargetValueChange: (next: string) => void;
  unit: string;
  onUnitChange: (next: string) => void;
}

export function HabitFormScheduleSection({
  frequencyType,
  onFrequencyTypeChange,
  targetDays,
  onTargetDaysChange,
  scheduledDays,
  onToggleWeekday,
  intervalDays,
  onIntervalDaysChange,
  isQuantitative,
  onQuantitativeChange,
  targetValueStr,
  onTargetValueChange,
  unit,
  onUnitChange,
}: HabitFormScheduleSectionProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Frequency</Text>
      <View style={styles.wrapRow}>
        {FREQ_OPTIONS.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            selected={frequencyType === f.value}
            onPress={() => onFrequencyTypeChange(f.value)}
          />
        ))}
      </View>

      {frequencyType === 'weekly_flexible' ? (
        <View style={styles.subSection}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>
            Target Days / Week ({targetDays})
          </Text>
          <View style={styles.wrapRow}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Chip
                key={n}
                label={`${n}d`}
                selected={targetDays === n}
                onPress={() => onTargetDaysChange(n)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {frequencyType === 'specific_days' ? (
        <View style={styles.subSection}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Scheduled Days</Text>
          <View style={styles.wrapRow}>
            {WEEKDAY_PILLS.map((w) => (
              <Chip
                key={w.day}
                label={w.label}
                selected={scheduledDays.includes(w.day)}
                onPress={() => onToggleWeekday(w.day)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {frequencyType === 'interval' ? (
        <View style={styles.subSection}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>
            Every {intervalDays} Days
          </Text>
          <View style={styles.wrapRow}>
            {[2, 3, 4, 5, 7].map((n) => (
              <Chip
                key={n}
                label={`Every ${n}d`}
                selected={intervalDays === n}
                onPress={() => onIntervalDaysChange(n)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={styles.switchRow}>
        <View style={styles.switchLabelWrap}>
          <Text style={[styles.switchTitle, { color: tokens.foreground }]}>
            Quantitative Goal
          </Text>
          <Text style={[styles.switchHint, { color: tokens.mutedForeground }]}>
            Track a numeric count (e.g. 8 glasses, 30 mins)
          </Text>
        </View>
        <Switch
          value={isQuantitative}
          onValueChange={onQuantitativeChange}
          trackColor={{ false: tokens.muted, true: tokens.primary }}
          thumbColor={tokens.foreground}
        />
      </View>

      {isQuantitative ? (
        <View style={styles.quantRow}>
          <TextInput
            value={targetValueStr}
            onChangeText={onTargetValueChange}
            keyboardType="numeric"
            placeholder="Target (e.g. 8)"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              styles.quantInput,
              { backgroundColor: tokens.input, borderColor: tokens.border, color: tokens.foreground },
            ]}
          />
          <TextInput
            value={unit}
            onChangeText={onUnitChange}
            placeholder="Unit (e.g. glasses)"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.input,
              styles.quantInput,
              { backgroundColor: tokens.input, borderColor: tokens.border, color: tokens.foreground },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: SPACING.sm },
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 4,
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  subSection: { gap: SPACING.sm },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  switchLabelWrap: { flex: 1, gap: 2 },
  switchTitle: { fontSize: 14, fontWeight: '700' },
  switchHint: { fontSize: 12 },
  quantRow: { flexDirection: 'row', gap: SPACING.sm },
  quantInput: { flex: 1 },
  input: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
  },
});
