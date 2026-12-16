import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Dumbbell,
  Edit3,
  Plus,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react-native';
import {
  AREA_LABELS,
  STATUS_LABELS,
  type Goal,
  type GoalStats,
  type Milestone,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useGoalStore } from '@habitflow/controllers';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, ProgressBar } from '../ui';

export interface GoalCardProps {
  goal: Goal;
  milestones: Milestone[];
  stats: GoalStats | null;
  onToggleFocus: (goalId: string) => Promise<void> | void;
  onEdit: (goal: Goal) => void;
  onToggleMilestone: (milestoneId: string) => Promise<void> | void;
  onAddMilestone: (goalId: string, title: string) => Promise<void> | void;
  onDeleteMilestone: (milestoneId: string) => Promise<void> | void;
}

function formatDeadlineCountdown(deadline: string, daysRemaining?: number): string {
  if (!deadline) return 'No deadline';
  const ymd = deadline.slice(0, 10);
  if (daysRemaining == null) return `Due ${ymd}`;
  if (daysRemaining < 0) return `${Math.abs(daysRemaining)}d overdue`;
  if (daysRemaining === 0) return 'Due today';
  if (daysRemaining === 1) return '1d left';
  return `${daysRemaining}d left · ${ymd}`;
}

export function GoalCard({
  goal,
  milestones,
  stats,
  onToggleFocus,
  onEdit,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
}: GoalCardProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const editMilestone = useGoalStore((s) => s.editMilestone);
  const [expanded, setExpanded] = useState(false);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingMsId, setEditingMsId] = useState<string | null>(null);
  const [editingMsTitle, setEditingMsTitle] = useState('');

  const doneCount = milestones.filter((m) => m.completed).length;
  const progress =
    stats?.progress ??
    (milestones.length > 0
      ? Math.round((doneCount / milestones.length) * 100)
      : goal.status === 'completed'
        ? 100
        : 0);

  const isOverdue = (stats?.daysRemaining ?? 0) < 0 && goal.status !== 'completed';

  const handleStarPress = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    void onToggleFocus(goal.id);
  };

  const handleMilestoneTap = (ms: Milestone) => {
    if (!ms.completed) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } else {
      void Haptics.selectionAsync().catch(() => undefined);
    }
    void onToggleMilestone(ms.id);
  };

  const handleAddMilestoneSubmit = async () => {
    const clean = newMilestoneTitle.trim();
    if (!clean || adding) return;
    setAdding(true);
    try {
      await onAddMilestone(goal.id, clean);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      setNewMilestoneTitle('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <Card surface="card" domain="goals" style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View style={[styles.badge, { backgroundColor: `${tokens.primary}20` }]}>
            <Text style={[styles.badgeText, { color: tokens.primary }]}>
              {AREA_LABELS[goal.areaOfLife]}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: tokens.muted }]}>
            <Text style={[styles.badgeText, { color: tokens.mutedForeground }]}>
              {STATUS_LABELS[goal.status]}
            </Text>
          </View>
          {goal.financialLink ? (
            <View style={[styles.linkPill, { backgroundColor: `${tokens.success}20` }]}>
              <Wallet size={11} color={tokens.success} />
              <Text style={[styles.badgeText, { color: tokens.success }]}>
                ₹{goal.financialLink.targetAmount.toLocaleString('en-IN')}
              </Text>
            </View>
          ) : null}
          {goal.fitnessLink ? (
            <View style={[styles.linkPill, { backgroundColor: `${tokens.info}20` }]}>
              <Dumbbell size={11} color={tokens.info} />
              <Text style={[styles.badgeText, { color: tokens.info }]}>
                {goal.fitnessLink.targetValue} {goal.fitnessLink.unit ?? 'target'}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.iconActions}>
          <Pressable
            onPress={handleStarPress}
            hitSlop={8}
            accessibilityLabel={goal.isFocus ? 'Remove focus goal' : 'Set as focus goal'}
          >
            <Star
              size={18}
              color={goal.isFocus ? tokens.warning : tokens.mutedForeground}
              fill={goal.isFocus ? tokens.warning : 'transparent'}
            />
          </Pressable>
          <Pressable
            onPress={() => onEdit(goal)}
            hitSlop={8}
            accessibilityLabel={`Edit ${goal.title}`}
          >
            <Edit3 size={16} color={tokens.mutedForeground} />
          </Pressable>
        </View>
      </View>

      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: tokens.foreground }]}>{goal.title}</Text>
        {goal.description ? (
          <Text style={[styles.desc, { color: tokens.mutedForeground }]} numberOfLines={2}>
            {goal.description}
          </Text>
        ) : null}
      </View>

      <ProgressBar
        progress={progress}
        tone={progress >= 100 ? 'success' : isOverdue ? 'destructive' : 'primary'}
        label={`${doneCount}/${milestones.length} milestones`}
        showPercentage
        height={8}
      />

      <View style={styles.metaRow}>
        <View style={styles.deadlineRow}>
          <Calendar size={13} color={isOverdue ? tokens.destructive : tokens.mutedForeground} />
          <Text
            style={[
              styles.metaText,
              { color: isOverdue ? tokens.destructive : tokens.mutedForeground },
            ]}
          >
            {formatDeadlineCountdown(goal.deadline, stats?.daysRemaining)}
          </Text>
        </View>

        <Pressable
          onPress={() => setExpanded((prev) => !prev)}
          hitSlop={8}
          style={styles.expandBtn}
        >
          <Text style={[styles.expandText, { color: tokens.primary }]}>
            {expanded ? 'Hide Milestones' : `Milestones (${milestones.length})`}
          </Text>
          {expanded ? (
            <ChevronUp size={15} color={tokens.primary} />
          ) : (
            <ChevronDown size={15} color={tokens.primary} />
          )}
        </Pressable>
      </View>

      {expanded ? (
        <View style={[styles.milestonesWrap, { borderTopColor: tokens.border }]}>
          {milestones.map((ms) =>
            editingMsId === ms.id ? (
              <View key={ms.id} style={styles.msRow}>
                <TextInput
                  value={editingMsTitle}
                  onChangeText={setEditingMsTitle}
                  onSubmitEditing={() => {
                    const clean = editingMsTitle.trim();
                    if (clean) void editMilestone(ms.id, clean);
                    setEditingMsId(null);
                  }}
                  autoFocus
                  style={[styles.msInput, { borderColor: tokens.primary, color: tokens.foreground, backgroundColor: tokens.background }]}
                />
                <Pressable
                  onPress={() => {
                    const clean = editingMsTitle.trim();
                    if (clean) void editMilestone(ms.id, clean);
                    setEditingMsId(null);
                  }}
                  style={[styles.msAddBtn, { backgroundColor: tokens.primary }]}
                >
                  <Text style={{ color: tokens.primaryForeground, fontSize: 12, fontWeight: '700' }}>
                    Save
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View key={ms.id} style={styles.msRow}>
                <Pressable
                  onPress={() => handleMilestoneTap(ms)}
                  style={styles.msMain}
                  android_ripple={{ color: tokens.accent }}
                >
                  {ms.completed ? (
                    <CheckCircle2 size={18} color={tokens.success} />
                  ) : (
                    <Circle size={18} color={tokens.mutedForeground} />
                  )}
                  <Text
                    style={[
                      styles.msTitle,
                      {
                        color: ms.completed ? tokens.mutedForeground : tokens.foreground,
                        textDecorationLine: ms.completed ? 'line-through' : 'none',
                      },
                    ]}
                    numberOfLines={2}
                  >
                    {ms.title}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingMsId(ms.id);
                    setEditingMsTitle(ms.title);
                  }}
                  hitSlop={8}
                >
                  <Edit3 size={14} color={tokens.mutedForeground} />
                </Pressable>
                <Pressable
                  onPress={() => void onDeleteMilestone(ms.id)}
                  hitSlop={8}
                  accessibilityLabel={`Delete milestone ${ms.title}`}
                >
                  <Trash2 size={14} color={tokens.mutedForeground} />
                </Pressable>
              </View>
            )
          )}

          <View style={styles.addMsRow}>
            <TextInput
              value={newMilestoneTitle}
              onChangeText={setNewMilestoneTitle}
              placeholder="+ Add milestone..."
              placeholderTextColor={tokens.mutedForeground}
              onSubmitEditing={() => void handleAddMilestoneSubmit()}
              returnKeyType="done"
              style={[
                styles.msInput,
                {
                  backgroundColor: tokens.background,
                  borderColor: tokens.border,
                  color: tokens.foreground,
                },
              ]}
            />
            <Pressable
              onPress={() => void handleAddMilestoneSubmit()}
              disabled={!newMilestoneTitle.trim() || adding}
              style={[
                styles.msAddBtn,
                {
                  backgroundColor: newMilestoneTitle.trim() ? tokens.primary : tokens.muted,
                },
              ]}
            >
              <Plus
                size={16}
                color={newMilestoneTitle.trim() ? tokens.primaryForeground : tokens.mutedForeground}
              />
            </Pressable>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: SPACING.sm + 2 },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: SPACING.sm },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flex: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.full },
  linkPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADII.full },
  badgeText: { fontSize: 11, fontWeight: '700' },
  iconActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  titleBlock: { gap: 3 },
  title: { fontSize: 16, fontWeight: '700' },
  desc: { fontSize: 13, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  deadlineRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 12, fontWeight: '600' },
  expandBtn: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  expandText: { fontSize: 12, fontWeight: '700' },
  milestonesWrap: { borderTopWidth: 1, paddingTop: SPACING.sm + 2, gap: SPACING.sm },
  msRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  msMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  msTitle: { flex: 1, fontSize: 13, fontWeight: '500' },
  addMsRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm, paddingTop: 2 },
  msInput: { flex: 1, borderWidth: 1, borderRadius: RADII.lg, paddingHorizontal: SPACING.md, paddingVertical: 7, fontSize: 13 },
  msAddBtn: { width: 34, height: 34, borderRadius: RADII.lg, alignItems: 'center', justifyContent: 'center' },
});
