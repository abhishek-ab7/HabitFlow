import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BookmarkPlus, Dumbbell, RotateCcw, Trash2 } from 'lucide-react-native';
import { isSessionEligibleForHistoryActions, type WorkoutSession } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, SectionHeader } from '../ui';

const PAGE_SIZE = 10;

export function GymHistoryCard({
  sessions,
  onRepeat,
  onSaveAsTemplate,
  onDelete,
}: {
  sessions: WorkoutSession[];
  onRepeat: (session: WorkoutSession) => void;
  onSaveAsTemplate: (session: WorkoutSession) => void;
  onDelete: (id: string) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const visible = sessions.slice(0, visibleCount);
  const remaining = Math.max(0, sessions.length - visible.length);

  return (
    <Card surface="card" domain="fitness" style={styles.cardGap}>
      <SectionHeader
        title={`Workout History (${sessions.length})`}
        subtitle="Repeat a session or save it as a routine"
      />
      {sessions.length === 0 ? (
        <EmptyState
          icon={<Dumbbell size={24} color={tokens.primary} />}
          title="No workouts logged yet"
          subtitle="Pick a split above or start a template to record your first session."
        />
      ) : (
        <>
          {visible.map((w) => {
            const totalSets = w.exercises.reduce((acc, e) => acc + e.sets.length, 0);
            const eligible = isSessionEligibleForHistoryActions(w);
            return (
              <View key={w.id} style={[styles.histRow, { borderTopColor: tokens.border }]}>
                <View style={styles.histTop}>
                  <View style={styles.histInfo}>
                    <Text style={[styles.histTitle, { color: tokens.foreground }]} numberOfLines={1}>
                      {w.title}
                    </Text>
                    <Text style={[styles.meta, { color: tokens.mutedForeground }]}>
                      {w.date.slice(0, 10)} · {w.workoutType.replace('_', ' ')} · {w.durationMinutes}m · {w.exercises.length} ex ({totalSets} sets)
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => onDelete(w.id)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${w.title}`}
                  >
                    <Trash2 size={16} color={tokens.mutedForeground} />
                  </Pressable>
                </View>

                {eligible ? (
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => onRepeat(w)}
                      accessibilityRole="button"
                      accessibilityLabel={`Repeat ${w.title}`}
                      style={[styles.pillBtn, { backgroundColor: `${tokens.primary}18`, borderColor: `${tokens.primary}40` }]}
                    >
                      <RotateCcw size={12} color={tokens.primary} />
                      <Text style={[styles.pillText, { color: tokens.primary }]}>Repeat</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onSaveAsTemplate(w)}
                      accessibilityRole="button"
                      accessibilityLabel={`Save ${w.title} as template`}
                      style={[styles.pillBtn, { backgroundColor: tokens.muted, borderColor: tokens.border }]}
                    >
                      <BookmarkPlus size={12} color={tokens.foreground} />
                      <Text style={[styles.pillText, { color: tokens.foreground }]}>Save as Template</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}

          {remaining > 0 ? (
            <Button
              label={`Show more (${remaining} older)`}
              size="sm"
              variant="secondary"
              onPress={() => setVisibleCount((c) => c + PAGE_SIZE)}
            />
          ) : null}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  cardGap: { gap: SPACING.sm + 2 },
  histRow: {
    gap: SPACING.xs + 2,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
  },
  histTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  histInfo: { flex: 1, gap: 2 },
  histTitle: { fontSize: 14, fontWeight: '600' },
  meta: { fontSize: 12, textTransform: 'capitalize' },
  actionRow: { flexDirection: 'row', gap: SPACING.sm, flexWrap: 'wrap' },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  pillText: { fontSize: 11, fontWeight: '600' },
});
