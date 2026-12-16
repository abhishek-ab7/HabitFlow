import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Plus, Star, Target } from 'lucide-react-native';
import {
  AREA_LABELS,
  type AreaOfLife,
  type Goal,
  type GoalFormData,
  type GoalStatus,
} from '@habitflow/core';
import { useGoalStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { AmbientCanvas, Card, Chip, EmptyState, ProgressBar, ScreenHeader } from '../components/ui';
import { GoalCard, GoalFormSheet } from '../components/goals';

type AreaFilter = 'all' | AreaOfLife;
type StatusFilter = 'active' | 'completed';

const AREA_FILTERS: { id: AreaFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'health', label: AREA_LABELS.health },
  { id: 'career', label: AREA_LABELS.career },
  { id: 'finance', label: AREA_LABELS.finance },
  { id: 'personal_growth', label: AREA_LABELS.personal_growth },
  { id: 'relationships', label: AREA_LABELS.relationships },
  { id: 'fun', label: AREA_LABELS.fun },
];

export default function GoalsScreen(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { tokens, material } = useAppTheme();
  const { notifier } = usePlatform();

  const goals = useGoalStore((s) => s.goals);
  const milestones = useGoalStore((s) => s.milestones);
  const createGoal = useGoalStore((s) => s.createGoal);
  const editGoal = useGoalStore((s) => s.editGoal);
  const deleteGoal = useGoalStore((s) => s.deleteGoal);
  const toggleFocus = useGoalStore((s) => s.toggleFocus);
  const addMilestone = useGoalStore((s) => s.addMilestone);
  const toggleMilestone = useGoalStore((s) => s.toggleMilestone);
  const deleteMilestone = useGoalStore((s) => s.deleteMilestone);
  const getGoalMilestones = useGoalStore((s) => s.getGoalMilestones);
  const getGoalStats = useGoalStore((s) => s.getGoalStats);

  const [areaFilter, setAreaFilter] = useState<AreaFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  const nonArchivedGoals = useMemo(() => goals.filter((g) => !g.archived), [goals]);

  const focusGoals = useMemo(
    () => nonArchivedGoals.filter((g) => g.isFocus && g.status !== 'completed'),
    [nonArchivedGoals]
  );

  const filteredGoals = useMemo(() => {
    return nonArchivedGoals.filter((g) => {
      const matchesStatus =
        statusFilter === 'completed' ? g.status === 'completed' : g.status !== 'completed';
      if (!matchesStatus) return false;
      if (areaFilter !== 'all' && g.areaOfLife !== areaFilter) return false;
      return true;
    });
  }, [nonArchivedGoals, statusFilter, areaFilter]);

  const handleOpenCreate = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setEditingGoal(null);
    setFormOpen(true);
  }, []);

  const handleEditGoal = useCallback((goal: Goal) => {
    setEditingGoal(goal);
    setFormOpen(true);
  }, []);

  const handleSaveGoal = useCallback(
    async (data: GoalFormData & { status: GoalStatus }, editingId?: string) => {
      if (editingId) {
        await editGoal(editingId, {
          title: data.title,
          description: data.description,
          areaOfLife: data.areaOfLife,
          priority: data.priority,
          status: data.status,
          deadline: data.deadline,
          isFocus: Boolean(data.isFocus),
          financialLink: data.financialLink,
        });
        notifier.success('Goal updated');
      } else {
        const created = await createGoal(data);
        if (data.status !== 'in_progress') {
          await editGoal(created.id, { status: data.status });
        }
        notifier.success('Goal created');
      }
    },
    [createGoal, editGoal, notifier]
  );

  const handleDeleteGoal = useCallback(
    async (id: string) => {
      await deleteGoal(id);
      notifier.info('Goal deleted');
    },
    [deleteGoal, notifier]
  );

  const renderListHeader = useCallback(() => {
    return (
      <View style={styles.listHeader}>
        {focusGoals.length > 0 ? (
          <Card surface="hero" domain="goals" style={[styles.focusHero, { borderColor: tokens.warning }]}>
            <View style={styles.focusHeaderRow}>
              <Star size={16} color={tokens.warning} fill={tokens.warning} />
              <Text style={[styles.focusLabel, { color: tokens.warning }]}>
                FOCUS GOAL{focusGoals.length > 1 ? `S (${focusGoals.length})` : ''}
              </Text>
            </View>
            {focusGoals.slice(0, 2).map((fg) => {
              const st = getGoalStats(fg.id);
              const pct = st?.progress ?? 0;
              return (
                <Pressable key={fg.id} onPress={() => handleEditGoal(fg)} style={styles.focusItem}>
                  <Text style={[styles.focusTitle, { color: tokens.foreground }]} numberOfLines={1}>
                    {fg.title}
                  </Text>
                  <ProgressBar
                    progress={pct}
                    tone="warning"
                    label={`${AREA_LABELS[fg.areaOfLife]} · ${st?.milestonesCompleted ?? 0}/${st?.milestonesTotal ?? 0} milestones`}
                    showPercentage
                    height={7}
                  />
                </Pressable>
              );
            })}
          </Card>
        ) : null}

        <View style={styles.statusRow}>
          <Chip
            label="Active"
            selected={statusFilter === 'active'}
            badge={nonArchivedGoals.filter((g) => g.status !== 'completed').length}
            onPress={() => setStatusFilter('active')}
          />
          <Chip
            label="Completed"
            selected={statusFilter === 'completed'}
            badge={nonArchivedGoals.filter((g) => g.status === 'completed').length}
            onPress={() => setStatusFilter('completed')}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.areaRow}
        >
          {AREA_FILTERS.map((f) => (
            <Chip
              key={f.id}
              label={f.label}
              selected={areaFilter === f.id}
              onPress={() => setAreaFilter(f.id)}
            />
          ))}
        </ScrollView>
      </View>
    );
  }, [focusGoals, getGoalStats, handleEditGoal, nonArchivedGoals, statusFilter, areaFilter, tokens]);

  const renderItem = useCallback(
    ({ item }: { item: Goal }) => (
      <GoalCard
        goal={item}
        milestones={getGoalMilestones(item.id)}
        stats={getGoalStats(item.id)}
        onToggleFocus={async (id) => {
          await toggleFocus(id);
        }}
        onEdit={handleEditGoal}
        onToggleMilestone={async (msId) => {
          await toggleMilestone(msId);
        }}
        onAddMilestone={async (gId, title) => {
          await addMilestone(gId, { title });
        }}
        onDeleteMilestone={async (msId) => {
          await deleteMilestone(msId);
        }}
      />
    ),
    [
      milestones,
      getGoalMilestones,
      getGoalStats,
      toggleFocus,
      handleEditGoal,
      toggleMilestone,
      addMilestone,
      deleteMilestone,
    ]
  );

  return (
    <AmbientCanvas domain="goals">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <ScreenHeader
          title="Goals & Milestones"
          domain="goals"
          subtitle={`${nonArchivedGoals.length} roadmaps tracked`}
          showBack
        />

        <FlashList
          data={filteredGoals}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListHeaderComponent={renderListHeader}
          ListEmptyComponent={
            <EmptyState
              domain="goals"
              icon={<Target size={26} color={tokens.warning} />}
              title={statusFilter === 'completed' ? 'No completed goals yet' : 'No active goals'}
              subtitle="Create a SMART goal with milestones to track long-term progress."
              ctaLabel="+ New Goal"
              onCtaPress={handleOpenCreate}
            />
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={{
            paddingHorizontal: SPACING.pagePadding,
            paddingTop: SPACING.md,
            paddingBottom: Math.max(insets.bottom, 16) + 88,
          }}
          showsVerticalScrollIndicator={false}
        />

        <Pressable
          onPress={handleOpenCreate}
          accessibilityRole="button"
          accessibilityLabel="Create new goal"
          android_ripple={{ color: 'rgba(255,255,255,0.25)' }}
          style={[
            styles.fab,
            {
              borderRadius: material.radii.button === 9999 ? 9999 : RADII.xl,
              backgroundColor: tokens.primary,
              bottom: Math.max(insets.bottom, 16) + 16,
            },
          ]}
        >
          <Plus size={20} color={tokens.primaryForeground} />
          <Text style={[styles.fabText, { color: tokens.primaryForeground }]}>New Goal</Text>
        </Pressable>

        <GoalFormSheet
          visible={formOpen}
          editingGoal={editingGoal}
          onClose={() => setFormOpen(false)}
          onSave={handleSaveGoal}
          onDelete={handleDeleteGoal}
        />
      </SafeAreaView>
    </AmbientCanvas>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  listHeader: { gap: SPACING.md, marginBottom: SPACING.md },
  focusHero: { gap: SPACING.sm + 2, borderWidth: 1.5 },
  focusHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  focusLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  focusItem: { gap: 6 },
  focusTitle: { fontSize: 15, fontWeight: '700' },
  statusRow: { flexDirection: 'row', gap: SPACING.sm },
  areaRow: { flexDirection: 'row', gap: SPACING.sm },
  separator: { height: SPACING.md },
  fab: {
    position: 'absolute',
    right: SPACING.pagePadding,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 13,
    borderRadius: RADII.full,
    elevation: 6,
  },
  fabText: { fontSize: 14, fontWeight: '700' },
});
