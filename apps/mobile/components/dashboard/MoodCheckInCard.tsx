import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getIstIsoDate, type MoodType } from '@habitflow/core';
import { useMoodStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, SectionHeader } from '../ui';

interface MoodOption {
  value: MoodType;
  emoji: string;
  label: string;
}

const MOOD_OPTIONS: readonly MoodOption[] = [
  { value: 'happy', emoji: '😄', label: 'Great' },
  { value: 'calm', emoji: '😌', label: 'Calm' },
  { value: 'neutral', emoji: '😐', label: 'Okay' },
  { value: 'sad', emoji: '😔', label: 'Low' },
  { value: 'stressed', emoji: '😤', label: 'Stressed' },
] as const;

export interface MoodCheckInCardProps {
  todayIso?: string;
}

export function MoodCheckInCard({
  todayIso = getIstIsoDate(),
}: MoodCheckInCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { sensory, notifier } = usePlatform();
  const moodLogs = useMoodStore((s) => s.moodLogs);
  const setMood = useMoodStore((s) => s.setMood);
  const [savingMood, setSavingMood] = useState<MoodType | null>(null);

  const activeMood = moodLogs.find((m) => m.date === todayIso)?.mood ?? null;

  const handleSelect = useCallback(
    async (mood: MoodType, label: string) => {
      if (savingMood) return;
      sensory.trigger('tap');
      setSavingMood(mood);
      try {
        await setMood(mood, todayIso);
        sensory.trigger('success');
        notifier.success(`Mood logged: ${label}`);
      } catch {
        notifier.error('Could not save mood check-in');
      } finally {
        setSavingMood(null);
      }
    },
    [savingMood, sensory, setMood, todayIso, notifier]
  );

  return (
    <Card surface="card" domain="habits" style={styles.card}>
      <SectionHeader
        title="Mood Check-In"
        domain="habits"
        subtitle={
          activeMood
            ? 'Logged for today · tap any mood to update'
            : '1-tap check-in to track daily energy'
        }
      />

      <View style={styles.row}>
        {MOOD_OPTIONS.map((option) => {
          const isSelected = activeMood === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => void handleSelect(option.value, option.label)}
              disabled={savingMood !== null}
              accessibilityRole="button"
              accessibilityLabel={`Log mood ${option.label}`}
              accessibilityState={{ selected: isSelected }}
              android_ripple={{ color: tokens.accent }}
              style={({ pressed }) => [
                styles.moodBtn,
                {
                  backgroundColor: isSelected ? tokens.accent : tokens.background,
                  borderColor: isSelected ? tokens.primary : tokens.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text style={styles.emoji}>{option.emoji}</Text>
              <Text
                style={[
                  styles.label,
                  { color: isSelected ? tokens.primary : tokens.mutedForeground },
                ]}
                numberOfLines={1}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm - 2,
  },
  moodBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: 4,
    borderRadius: RADII.lg,
    borderWidth: 1.5,
    gap: 4,
    overflow: 'hidden',
  },
  emoji: {
    fontSize: 20,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
});
