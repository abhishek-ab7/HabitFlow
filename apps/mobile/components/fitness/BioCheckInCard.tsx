import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Footprints, Moon, Plus, Scale } from 'lucide-react-native';
import { useFitnessStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, SectionHeader } from '../ui';

export interface BioCheckInCardProps {
  date: string;
  sleepTargetHours: number;
  steps: number;
  stepsTarget: number;
  upsertDailyLog: (
    date: string,
    patch: { sleepHours?: number; weightKg?: number }
  ) => Promise<unknown>;
  onQuickSteps: (steps: number) => Promise<unknown>;
}

export function BioCheckInCard({
  date,
  sleepTargetHours,
  steps,
  stepsTarget,
  upsertDailyLog,
  onQuickSteps,
}: BioCheckInCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { notifier } = usePlatform();
  const dailyLog = useFitnessStore((s) => s.dailyLogs.find((l) => l.date === date));
  const dailyLogs = useFitnessStore((s) => s.dailyLogs);
  const getRollingWeightSummary = useFitnessStore((s) => s.getRollingWeightSummary);

  const [sleepInput, setSleepInput] = useState('');
  const [weightInput, setWeightInput] = useState('');
  const [bioSaving, setBioSaving] = useState(false);

  useEffect(() => {
    setSleepInput(dailyLog?.sleepHours != null ? String(dailyLog.sleepHours) : '');
    setWeightInput(dailyLog?.weightKg != null ? String(dailyLog.weightKg) : '');
  }, [dailyLog?.sleepHours, dailyLog?.weightKg]);

  const rollingWeight = useMemo(
    () => getRollingWeightSummary(),
    [dailyLogs, getRollingWeightSummary]
  );

  const handleSteps = async (delta: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await onQuickSteps(delta);
  };

  const handleSaveBio = async () => {
    if (bioSaving) return;
    const sleepVal = sleepInput.trim() ? Number(sleepInput) : undefined;
    const weightVal = weightInput.trim() ? Number(weightInput) : undefined;
    if (sleepVal === undefined && weightVal === undefined) return;
    setBioSaving(true);
    try {
      await upsertDailyLog(date, {
        ...(sleepVal !== undefined && Number.isFinite(sleepVal) ? { sleepHours: sleepVal } : {}),
        ...(weightVal !== undefined && Number.isFinite(weightVal) ? { weightKg: weightVal } : {}),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      notifier.success('Bio check-in saved');
    } finally {
      setBioSaving(false);
    }
  };

  return (
    <Card style={styles.cardGap}>
      <SectionHeader
        title="Quick Bio Check-in"
        subtitle={
          rollingWeight.latestRollingAvgKg != null
            ? `7-day avg weight: ${rollingWeight.latestRollingAvgKg} kg`
            : 'Log sleep, body weight & daily steps'
        }
      />
      <View style={styles.bioRow}>
        <View style={styles.bioCol}>
          <View style={styles.rowCenter}>
            <Moon size={14} color={tokens.info} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Sleep (hrs)</Text>
          </View>
          <TextInput
            value={sleepInput}
            onChangeText={setSleepInput}
            keyboardType="decimal-pad"
            placeholder={`${sleepTargetHours}`}
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.bioInput,
              {
                backgroundColor: tokens.background,
                borderColor: tokens.border,
                color: tokens.foreground,
              },
            ]}
          />
        </View>
        <View style={styles.bioCol}>
          <View style={styles.rowCenter}>
            <Scale size={14} color={tokens.primary} />
            <Text style={[styles.meta, { color: tokens.mutedForeground }]}>Weight (kg)</Text>
          </View>
          <TextInput
            value={weightInput}
            onChangeText={setWeightInput}
            keyboardType="decimal-pad"
            placeholder="72.5"
            placeholderTextColor={tokens.mutedForeground}
            style={[
              styles.bioInput,
              {
                backgroundColor: tokens.background,
                borderColor: tokens.border,
                color: tokens.foreground,
              },
            ]}
          />
        </View>
        <View style={styles.bioSaveCol}>
          <Button
            label="Save"
            size="sm"
            variant="secondary"
            loading={bioSaving}
            onPress={() => void handleSaveBio()}
          />
        </View>
      </View>

      <View style={[styles.stepsRow, { borderTopColor: tokens.border }]}>
        <View style={styles.rowCenter}>
          <Footprints size={16} color={tokens.success} />
          <Text style={[styles.stepsVal, { color: tokens.foreground }]}>
            {steps.toLocaleString()}
          </Text>
          <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
            / {stepsTarget.toLocaleString()} steps
          </Text>
        </View>
        <Button
          label="+1k"
          size="sm"
          variant="secondary"
          leftIcon={<Plus size={13} color={tokens.success} />}
          onPress={() => void handleSteps(1000)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  cardGap: { gap: SPACING.sm + 2 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 12 },
  bioRow: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACING.sm },
  bioCol: { flex: 1, gap: 4 },
  bioSaveCol: { justifyContent: 'flex-end' },
  bioInput: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 8,
    fontSize: 14,
  },
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
  },
  stepsVal: { fontSize: 15, fontWeight: '800' },
});
