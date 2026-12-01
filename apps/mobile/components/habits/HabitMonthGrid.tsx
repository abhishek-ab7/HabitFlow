import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Check, Coffee, Snowflake } from 'lucide-react-native';
import type { Habit, HabitCompletion } from '@habitflow/core';
import { useHabitStore, usePlatform } from '@habitflow/controllers';
import { CATEGORY_HEX, RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import {
  buildMonthDays,
  computeTodayScrollOffset,
  resolveGridCellStatus,
} from './habit-grid-helpers';

export interface HabitMonthGridProps {
  habits: Habit[];
  completions: HabitCompletion[];
  year: number;
  month: number;
  todayIso: string;
  onSelectHabit?: (habit: Habit) => void;
}

const NAME_COL_WIDTH = 132;
const CELL_WIDTH = 40;
const HEADER_HEIGHT = 48;
const ROW_HEIGHT = 48;

export function HabitMonthGrid({
  habits,
  completions,
  year,
  month,
  todayIso,
  onSelectHabit,
}: HabitMonthGridProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { sensory } = usePlatform();
  const toggleCompletion = useHabitStore((s) => s.toggleCompletion);

  const hScrollRef = useRef<ScrollView | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);

  const days = useMemo(
    () => buildMonthDays(year, month, todayIso),
    [year, month, todayIso]
  );

  const completionMap = useMemo(() => {
    const map = new Map<string, HabitCompletion>();
    for (const c of completions) map.set(`${c.habitId}:${c.date}`, c);
    return map;
  }, [completions]);

  useEffect(() => {
    if (viewportWidth <= 0) return;
    const offset = computeTodayScrollOffset(days, CELL_WIDTH, viewportWidth);
    const id = requestAnimationFrame(() => {
      hScrollRef.current?.scrollTo({ x: offset, animated: false });
    });
    return () => cancelAnimationFrame(id);
  }, [days, viewportWidth]);

  const handleRightLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== viewportWidth) setViewportWidth(w);
  };

  const handleCellPress = (habitId: string, dateStr: string, isDone: boolean) => {
    sensory.trigger(isDone ? 'uncheck' : 'complete');
    void toggleCompletion(habitId, dateStr);
  };

  return (
    <ScrollView
      style={styles.verticalScroll}
      contentContainerStyle={styles.verticalContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.gridCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
        {/* Sticky left habit-name column (132px fixed width, single-line truncation) */}
        <View style={[styles.leftCol, { borderRightColor: tokens.border, backgroundColor: tokens.card }]}>
          <View style={[styles.leftHeaderCell, { borderBottomColor: tokens.border }]}>
            <Text style={[styles.headerTitle, { color: tokens.mutedForeground }]}>Habit</Text>
          </View>
          {habits.map((habit) => {
            const catColor = CATEGORY_HEX[habit.category] ?? tokens.primary;
            return (
              <Pressable
                key={habit.id}
                onPress={() => onSelectHabit?.(habit)}
                android_ripple={{ color: tokens.accent }}
                style={[styles.leftNameCell, { borderBottomColor: tokens.border }]}
              >
                <View style={[styles.catBar, { backgroundColor: catColor }]} />
                <Text
                  style={[styles.habitNameText, { color: tokens.foreground }]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {habit.icon ? `${habit.icon} ` : ''}
                  {habit.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Horizontally scrollable full-month grid (header + rows synchronized) */}
        <View style={styles.rightWrap} onLayout={handleRightLayout}>
          <ScrollView ref={hScrollRef} horizontal showsHorizontalScrollIndicator={false} bounces={false}>
            <View>
              <View style={[styles.dayHeaderRow, { borderBottomColor: tokens.border }]}>
                {days.map((day) => (
                  <View
                    key={day.dateStr}
                    style={[
                      styles.dayHeaderCell,
                      day.isToday ? { backgroundColor: `${tokens.primary}20` } : undefined,
                    ]}
                  >
                    <Text
                      style={[
                        styles.weekdayText,
                        { color: day.isToday ? tokens.primary : tokens.mutedForeground },
                      ]}
                    >
                      {day.weekdayShort.slice(0, 2)}
                    </Text>
                    <Text
                      style={[
                        styles.dayNumText,
                        { color: day.isToday ? tokens.primary : tokens.foreground },
                      ]}
                    >
                      {day.dayNum}
                    </Text>
                  </View>
                ))}
              </View>

              {habits.map((habit) => (
                <View key={habit.id} style={[styles.habitGridRow, { borderBottomColor: tokens.border }]}>
                  {days.map((day) => {
                    const status = resolveGridCellStatus(completionMap.get(`${habit.id}:${day.dateStr}`));
                    const isCompleted = status === 'completed';
                    const boxBg =
                      status === 'completed'
                        ? tokens.success
                        : status === 'rest'
                          ? tokens.rest
                          : status === 'frozen'
                            ? tokens.info
                            : day.isToday
                              ? `${tokens.primary}18`
                              : tokens.muted;
                    const boxBorder =
                      day.isToday && status === 'empty'
                        ? tokens.primary
                        : status === 'empty'
                          ? tokens.border
                          : boxBg;

                    return (
                      <View
                        key={day.dateStr}
                        style={[
                          styles.dayCellWrap,
                          day.isToday ? { backgroundColor: `${tokens.primary}0C` } : undefined,
                        ]}
                      >
                        <Pressable
                          disabled={day.isFuture}
                          onPress={() => handleCellPress(habit.id, day.dateStr, isCompleted)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: isCompleted, disabled: day.isFuture }}
                          accessibilityLabel={`${habit.name} on ${day.dateStr}`}
                          style={[
                            styles.cellBox,
                            {
                              backgroundColor: boxBg,
                              borderColor: boxBorder,
                              opacity: day.isFuture ? 0.35 : 1,
                            },
                          ]}
                        >
                          {status === 'completed' ? (
                            <Check size={14} color={tokens.successForeground} strokeWidth={3} />
                          ) : status === 'rest' ? (
                            <Coffee size={12} color={tokens.restForeground} />
                          ) : status === 'frozen' ? (
                            <Snowflake size={12} color={tokens.infoForeground} />
                          ) : null}
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>

      <View style={styles.legendRow}>
        <LegendDot color={tokens.success} label="Done" />
        <LegendDot color={tokens.rest} label="Rest" />
        <LegendDot color={tokens.info} label="Frozen" />
        <LegendDot color={tokens.primary} label="Today" outline />
      </View>
    </ScrollView>
  );
}

function LegendDot({
  color,
  label,
  outline = false,
}: {
  color: string;
  label: string;
  outline?: boolean;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.legendSwatch,
          outline
            ? { borderColor: color, borderWidth: 1.5, backgroundColor: 'transparent' }
            : { backgroundColor: color },
        ]}
      />
      <Text style={[styles.legendLabel, { color: tokens.mutedForeground }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  verticalScroll: { flex: 1 },
  verticalContent: { paddingBottom: SPACING['2xl'] },
  gridCard: { flexDirection: 'row', borderRadius: RADII.xl, borderWidth: 1, overflow: 'hidden' },
  leftCol: { width: NAME_COL_WIDTH, borderRightWidth: 1 },
  leftHeaderCell: {
    height: HEADER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  leftNameCell: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  catBar: { width: 3, height: 20, borderRadius: RADII.full },
  habitNameText: { flex: 1, fontSize: 13, fontWeight: '600' },
  rightWrap: { flex: 1 },
  dayHeaderRow: { flexDirection: 'row', height: HEADER_HEIGHT, borderBottomWidth: 1 },
  dayHeaderCell: { width: CELL_WIDTH, alignItems: 'center', justifyContent: 'center', gap: 2 },
  weekdayText: { fontSize: 10, fontWeight: '600' },
  dayNumText: { fontSize: 12, fontWeight: '800' },
  habitGridRow: { flexDirection: 'row', height: ROW_HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth },
  dayCellWrap: { width: CELL_WIDTH, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  cellBox: {
    width: 28,
    height: 28,
    borderRadius: RADII.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: SPACING.lg,
    marginTop: SPACING.md,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 4 },
  legendLabel: { fontSize: 12, fontWeight: '600' },
});
