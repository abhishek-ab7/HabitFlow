import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  Plus,
} from 'lucide-react-native';
import {
  getIstIsoDate,
  type Category,
  type Habit,
  type HabitAnchorBlock,
} from '@habitflow/core';
import { useHabitStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Chip, EmptyState, ScreenHeader } from '../../components/ui';
import { HabitDailyCard } from '../../components/habits/HabitDailyCard';
import { HabitFormSheet } from '../../components/habits/HabitFormSheet';
import { HabitMonthGrid } from '../../components/habits/HabitMonthGrid';
import {
  filterHabitsByCategoryAndAnchor,
  formatMonthTitle,
} from '../../components/habits/habit-grid-helpers';

type ViewMode = 'daily' | 'grid';

const CATEGORY_FILTERS: { value: Category | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'health', label: 'Health' },
  { value: 'work', label: 'Work' },
  { value: 'learning', label: 'Learning' },
  { value: 'personal', label: 'Personal' },
  { value: 'finance', label: 'Finance' },
  { value: 'relationships', label: 'Relationships' },
];

const ANCHOR_FILTERS: { value: HabitAnchorBlock | 'all'; label: string }[] = [
  { value: 'all', label: 'All Blocks' },
  { value: 'morning', label: 'Morning' },
  { value: 'work', label: 'Work' },
  { value: 'gym', label: 'Gym' },
  { value: 'night', label: 'Night' },
];

export default function HabitsTabScreen(): React.JSX.Element {
  const { tokens } = useAppTheme();
  const todayIso = getIstIsoDate();
  const [todayYear, todayMonthOneBased] = todayIso.split('-').map(Number);

  const habits = useHabitStore((s) => s.habits);
  const completions = useHabitStore((s) => s.completions);
  const getTodayProgress = useHabitStore((s) => s.getTodayProgress);

  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [categoryFilter, setCategoryFilter] = useState<Category | 'all'>('all');
  const [anchorFilter, setAnchorFilter] = useState<HabitAnchorBlock | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState(todayYear || new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState((todayMonthOneBased || 1) - 1);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  const progress = useMemo(
    () => getTodayProgress(todayIso),
    [habits, completions, todayIso, getTodayProgress]
  );

  const filteredHabits = useMemo(
    () => filterHabitsByCategoryAndAnchor(habits, categoryFilter, anchorFilter),
    [habits, categoryFilter, anchorFilter]
  );

  const activeCount = useMemo(() => habits.filter((h) => !h.archived).length, [habits]);

  const shiftMonth = (delta: -1 | 1) => {
    const next = selectedMonth + delta;
    if (next < 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else if (next > 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth(next);
    }
  };

  const openCreateSheet = () => {
    setEditingHabit(null);
    setSheetOpen(true);
  };

  const openEditSheet = (habit: Habit) => {
    setEditingHabit(habit);
    setSheetOpen(true);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.background }]} edges={['top']}>
      <ScreenHeader
        title="Habits"
        subtitle={`${progress.completedCount}/${progress.totalActive} today (${Math.round(progress.completionRate)}%)`}
        rightAction={
          <Pressable
            onPress={openCreateSheet}
            testID="new-habit-btn"
            accessibilityRole="button"
            accessibilityLabel="New Habit"
            android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
            style={[styles.newBtn, { backgroundColor: tokens.primary }]}
          >
            <Plus size={16} color={tokens.primaryForeground} strokeWidth={2.5} />
            <Text style={[styles.newBtnText, { color: tokens.primaryForeground }]}>New Habit</Text>
          </Pressable>
        }
      />

      <View style={styles.controlsWrap}>
        <View style={[styles.segmentTrack, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Pressable
            onPress={() => setViewMode('daily')}
            testID="view-daily-btn"
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'daily' }}
            style={[styles.segmentBtn, viewMode === 'daily' ? { backgroundColor: tokens.primary } : undefined]}
          >
            <LayoutList size={15} color={viewMode === 'daily' ? tokens.primaryForeground : tokens.mutedForeground} />
            <Text style={[styles.segmentText, { color: viewMode === 'daily' ? tokens.primaryForeground : tokens.mutedForeground }]}>
              Daily Cards
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setViewMode('grid')}
            testID="view-grid-btn"
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'grid' }}
            style={[styles.segmentBtn, viewMode === 'grid' ? { backgroundColor: tokens.primary } : undefined]}
          >
            <CalendarDays size={15} color={viewMode === 'grid' ? tokens.primaryForeground : tokens.mutedForeground} />
            <Text style={[styles.segmentText, { color: viewMode === 'grid' ? tokens.primaryForeground : tokens.mutedForeground }]}>
              Month Grid
            </Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {CATEGORY_FILTERS.map((cat) => (
            <Chip key={cat.value} label={cat.label} selected={categoryFilter === cat.value} onPress={() => setCategoryFilter(cat.value)} />
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {ANCHOR_FILTERS.map((anc) => (
            <Chip key={anc.value} label={anc.label} selected={anchorFilter === anc.value} onPress={() => setAnchorFilter(anc.value)} />
          ))}
        </ScrollView>

        {viewMode === 'grid' ? (
          <View style={[styles.monthBar, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              testID="month-prev-btn"
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              hitSlop={8}
              style={[styles.monthArrow, { backgroundColor: tokens.muted }]}
            >
              <ChevronLeft size={18} color={tokens.foreground} />
            </Pressable>
            <Text style={[styles.monthTitle, { color: tokens.foreground }]}>
              {formatMonthTitle(selectedYear, selectedMonth)}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              testID="month-next-btn"
              accessibilityRole="button"
              accessibilityLabel="Next month"
              hitSlop={8}
              style={[styles.monthArrow, { backgroundColor: tokens.muted }]}
            >
              <ChevronRight size={18} color={tokens.foreground} />
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        {filteredHabits.length === 0 ? (
          <EmptyState
            icon={<CheckSquare size={26} color={tokens.primary} />}
            title={activeCount === 0 ? 'No habits yet' : 'No matching habits'}
            subtitle={
              activeCount === 0
                ? 'Create your first daily habit to start building momentum.'
                : 'Try clearing your category or anchor block filter.'
            }
            ctaLabel="+ New Habit"
            onCtaPress={openCreateSheet}
          />
        ) : viewMode === 'daily' ? (
          <FlashList
            data={filteredHabits}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={ListSeparator}
            renderItem={({ item }) => (
              <HabitDailyCard
                habit={item}
                todayIso={todayIso}
                allCompletions={completions}
                onEdit={openEditSheet}
              />
            )}
          />
        ) : (
          <HabitMonthGrid
            habits={filteredHabits}
            completions={completions}
            year={selectedYear}
            month={selectedMonth}
            todayIso={todayIso}
            onSelectHabit={openEditSheet}
          />
        )}
      </View>

      <HabitFormSheet visible={sheetOpen} habit={editingHabit} onClose={() => setSheetOpen(false)} />
    </SafeAreaView>
  );
}

function ListSeparator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.lg,
  },
  newBtnText: { fontSize: 13, fontWeight: '700' },
  controlsWrap: { paddingHorizontal: SPACING.pagePadding, paddingTop: SPACING.sm, gap: SPACING.sm },
  segmentTrack: { flexDirection: 'row', padding: 4, borderRadius: RADII.lg, borderWidth: 1, gap: 4 },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADII.md,
  },
  segmentText: { fontSize: 13, fontWeight: '700' },
  chipRow: { gap: SPACING.sm, paddingVertical: 2 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  monthArrow: { width: 32, height: 32, borderRadius: RADII.md, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { fontSize: 14, fontWeight: '700' },
  body: { flex: 1, paddingHorizontal: SPACING.pagePadding, paddingTop: SPACING.md },
  listContent: { paddingBottom: SPACING['2xl'] },
  separator: { height: SPACING.sm + 2 },
});
