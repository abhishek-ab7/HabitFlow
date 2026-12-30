import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  buildHabitFormPayload,
  getInitialHabitValues,
  type Category,
  type Habit,
  type HabitAnchorBlock,
  type HabitFrequencyType,
  type HabitPolarity,
} from '@habitflow/core';
import { useHabitStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';
import { HabitFormScheduleSection } from './HabitFormScheduleSection';
import {
  ANCHOR_OPTIONS,
  CATEGORY_OPTIONS,
  DIFFICULTY_OPTIONS,
  EMOJI_CHOICES,
} from './habit-form-constants';

export interface HabitFormSheetProps {
  visible: boolean;
  habit: Habit | null;
  onClose: () => void;
}

export function HabitFormSheet({
  visible,
  habit,
  onClose,
}: HabitFormSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { sensory } = usePlatform();
  const createHabit = useHabitStore((s) => s.createHabit);
  const editHabit = useHabitStore((s) => s.editHabit);
  const allHabits = useHabitStore((s) => s.habits);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('');
  const [rule, setRule] = useState<import('@habitflow/core').AutoTrackHabitRule>('none');
  const [category, setCategory] = useState<Category>('health');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [polarity, setPolarity] = useState<HabitPolarity>('build');
  const [anchorBlock, setAnchorBlock] = useState<HabitAnchorBlock | ''>('');
  const [stackAfterHabitId, setStackAfterHabitId] = useState('');
  const [quitCostStr, setQuitCostStr] = useState('');
  const [frequencyType, setFrequencyType] = useState<HabitFrequencyType>('daily');
  const [targetDays, setTargetDays] = useState(5);
  const [scheduledDays, setScheduledDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [intervalDays, setIntervalDays] = useState(2);
  const [isQuantitative, setIsQuantitative] = useState(false);
  const [targetValueStr, setTargetValueStr] = useState('1');
  const [unit, setUnit] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const init = getInitialHabitValues(habit ?? undefined);
    setName(init.name);
    setIcon(init.icon);
    setCategory(init.category);
    setRule(habit?.autoTrackRule ?? 'none');
    setDifficulty(init.difficulty);
    setPolarity(init.polarity);
    setAnchorBlock(init.anchorBlock);
    setStackAfterHabitId(habit?.metadata?.stackTriggerHabitId ?? '');
    setQuitCostStr(
      habit?.metadata?.quitConfig?.dailySavingsAmount
        ? String(habit.metadata.quitConfig.dailySavingsAmount)
        : ''
    );
    setFrequencyType(init.frequencyType);
    setTargetDays(init.targetDays);
    setScheduledDays(init.scheduledDays);
    setIntervalDays(init.intervalDays);
    setIsQuantitative(init.isQuantitative);
    setTargetValueStr(init.targetValue > 0 ? String(init.targetValue) : '1');
    setUnit(init.unit);
  }, [visible, habit]);

  const toggleWeekday = (day: number) => {
    setScheduledDays((prev) =>
      prev.includes(day)
        ? prev.length > 1
          ? prev.filter((d) => d !== day)
          : prev
        : [...prev, day]
    );
  };

  const handleSave = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const payload = buildHabitFormPayload({
        name,
        category,
        frequencyType,
        scheduledDays,
        intervalDays,
        targetDays,
        autoTrackRule: polarity === 'build' ? rule : 'none',
        polarity,
        anchorBlock,
        icon,
        isQuantitative,
        targetValue: Math.max(1, Number(targetValueStr) || 1),
        unit,
        difficulty,
        stackAfterHabitId,
        existingMetadata: {
          ...habit?.metadata,
          ...(polarity === 'quit'
            ? {
                quitConfig: {
                  ...habit?.metadata?.quitConfig,
                  dailySavingsAmount: Math.max(0, Number.parseFloat(quitCostStr) || 0),
                },
              }
            : {}),
        },
      });

      if (habit) {
        await editHabit(habit.id, payload);
      } else {
        await createHabit(payload);
      }
      sensory.trigger('success');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={habit ? 'Edit Habit' : 'New Habit'}
      subtitle={habit ? 'Update schedule and details' : 'Build a consistent daily routine'}
      footer={
        <View style={styles.footerRow}>
          <Button label="Cancel" variant="secondary" onPress={onClose} style={styles.footerBtn} />
          <Pressable
            onPress={() => void handleSave()}
            testID="habit-save-btn"
            disabled={!name.trim() || saving}
            accessibilityRole="button"
            accessibilityLabel={habit ? 'Save Changes' : 'Create Habit'}
            style={[
              styles.saveBtn,
              { backgroundColor: tokens.primary, opacity: !name.trim() || saving ? 0.5 : 1 },
            ]}
          >
            <Text style={[styles.saveBtnText, { color: tokens.primaryForeground }]}>
              {saving ? 'Saving...' : habit ? 'Save Changes' : 'Create Habit'}
            </Text>
          </Pressable>
        </View>
      }
    >
      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Habit Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        testID="habit-name-input"
        placeholder="e.g. Morning Run"
        placeholderTextColor={tokens.mutedForeground}
        style={[
          styles.input,
          { backgroundColor: tokens.input, borderColor: tokens.border, color: tokens.foreground },
        ]}
      />

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Icon</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
        <Pressable
          onPress={() => setIcon('')}
          style={[
            styles.emojiBtn,
            {
              backgroundColor: icon === '' ? tokens.primary : tokens.muted,
              borderColor: icon === '' ? tokens.primary : tokens.border,
            },
          ]}
        >
          <Text
            style={[
              styles.noneText,
              { color: icon === '' ? tokens.primaryForeground : tokens.mutedForeground },
            ]}
          >
            None
          </Text>
        </Pressable>
        {EMOJI_CHOICES.map((em) => (
          <Pressable
            key={em}
            onPress={() => setIcon(em)}
            style={[
              styles.emojiBtn,
              {
                backgroundColor: icon === em ? `${tokens.primary}25` : tokens.muted,
                borderColor: icon === em ? tokens.primary : tokens.border,
              },
            ]}
          >
            <Text style={styles.emojiText}>{em}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Category</Text>
      <View style={styles.wrapRow}>
        {CATEGORY_OPTIONS.map((c) => (
          <Chip key={c.value} label={c.label} selected={category === c.value} onPress={() => setCategory(c.value)} />
        ))}
      </View>

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Difficulty</Text>
      <View style={styles.wrapRow}>
        {DIFFICULTY_OPTIONS.map((d) => (
          <Chip key={d.value} label={d.label} selected={difficulty === d.value} onPress={() => setDifficulty(d.value)} />
        ))}
      </View>

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Polarity</Text>
      <View style={styles.wrapRow}>
        <Chip label="Build Habit" selected={polarity === 'build'} onPress={() => setPolarity('build')} />
        <Chip label="Quit Habit" selected={polarity === 'quit'} onPress={() => setPolarity('quit')} />
      </View>

      {polarity === 'quit' ? (
        <View>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Daily Cost Saved (₹)</Text>
          <TextInput
            value={quitCostStr}
            onChangeText={setQuitCostStr}
            keyboardType="decimal-pad"
            placeholder="e.g. 200"
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.input, { borderColor: tokens.border, backgroundColor: tokens.background, color: tokens.foreground }]}
          />
        </View>
      ) : null}

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Stack After Habit</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap}>
        <Chip label="None" selected={!stackAfterHabitId} onPress={() => setStackAfterHabitId('')} />
        {allHabits
          .filter((h) => !h.archived && h.id !== habit?.id)
          .slice(0, 8)
          .map((h) => (
            <Chip
              key={h.id}
              label={h.name}
              selected={stackAfterHabitId === h.id}
              onPress={() => setStackAfterHabitId(h.id)}
            />
          ))}
      </ScrollView>

      <Text style={[styles.label, { color: tokens.mutedForeground }]}>Anchor Block</Text>
      <View style={styles.wrapRow}>
        {ANCHOR_OPTIONS.map((a) => (
          <Chip key={a.label} label={a.label} selected={anchorBlock === a.value} onPress={() => setAnchorBlock(a.value)} />
        ))}
      </View>

      {polarity === 'build' && <>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Complete automatically when</Text>
        <View style={styles.wrapRow}>
          {([['none', 'Manual only'], ['workout_logged', 'Workout logged'], ['steps_target', 'Steps goal reached'],
            ['sleep_target', 'Sleep goal reached'], ['log_expense_today', 'Expense recorded'],
            ['supplements_taken_today', 'All supplements taken']] as const).map(([id, label]) =>
            <Chip key={id} label={label} selected={rule === id} onPress={() => setRule(id)} />)}
        </View>
      </>}
      <HabitFormScheduleSection
        frequencyType={frequencyType}
        onFrequencyTypeChange={setFrequencyType}
        targetDays={targetDays}
        onTargetDaysChange={setTargetDays}
        scheduledDays={scheduledDays}
        onToggleWeekday={toggleWeekday}
        intervalDays={intervalDays}
        onIntervalDaysChange={setIntervalDays}
        isQuantitative={isQuantitative}
        onQuantitativeChange={setIsQuantitative}
        targetValueStr={targetValueStr}
        onTargetValueChange={setTargetValueStr}
        unit={unit}
        onUnitChange={setUnit}
      />
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 4,
  },
  input: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 15,
  },
  rowGap: { gap: SPACING.sm, paddingVertical: 2 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  emojiBtn: {
    height: 38,
    minWidth: 42,
    paddingHorizontal: 10,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noneText: { fontSize: 12, fontWeight: '700' },
  emojiText: { fontSize: 18 },
  footerRow: { flexDirection: 'row', gap: SPACING.sm },
  footerBtn: { flex: 1 },
  saveBtn: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: RADII.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  saveBtnText: { fontSize: 14, fontWeight: '700' },
});
