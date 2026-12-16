import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CheckCircle2, Circle, Flame, Grid2x2 } from 'lucide-react-native';
import type { Task } from '@habitflow/core';
import { useTaskStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Card, Chip, EmptyState } from '../ui';

export type QuadrantKey = 'q1' | 'q2' | 'q3' | 'q4';

interface QuadrantMeta {
  key: QuadrantKey;
  code: string;
  title: string;
  subtitle: string;
  isUrgent: boolean;
  isImportant: boolean;
}

const QUADRANTS: QuadrantMeta[] = [
  { key: 'q1', code: 'Q1', title: 'Do First', subtitle: 'Urgent · Important', isUrgent: true, isImportant: true },
  { key: 'q2', code: 'Q2', title: 'Schedule', subtitle: 'Not Urgent · Important', isUrgent: false, isImportant: true },
  { key: 'q3', code: 'Q3', title: 'Delegate', subtitle: 'Urgent · Not Important', isUrgent: true, isImportant: false },
  { key: 'q4', code: 'Q4', title: 'Eliminate', subtitle: 'Low Priority', isUrgent: false, isImportant: false },
];

function resolveQuadrant(task: Task): QuadrantKey {
  const urgent = task.isUrgent ?? task.priority === 'high';
  const important = task.isImportant ?? task.priority !== 'low';
  if (urgent && important) return 'q1';
  if (!urgent && important) return 'q2';
  if (urgent && !important) return 'q3';
  return 'q4';
}

export interface EisenhowerMatrixProps {
  onSelectTask?: (task: Task) => void;
}

export function EisenhowerMatrix({ onSelectTask }: EisenhowerMatrixProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const tasks = useTaskStore((s) => s.tasks);
  const toggleTask = useTaskStore((s) => s.toggleTask);
  const editTask = useTaskStore((s) => s.editTask);

  const [focus, setFocus] = useState<'all' | QuadrantKey>('all');

  const activeTasks = useMemo(
    () => tasks.filter((t) => t.status !== 'archived' && !t.parentTaskId),
    [tasks]
  );

  const grouped = useMemo(() => {
    const map: Record<QuadrantKey, Task[]> = { q1: [], q2: [], q3: [], q4: [] };
    for (const t of activeTasks) {
      map[resolveQuadrant(t)].push(t);
    }
    return map;
  }, [activeTasks]);

  const quadrantTone = (key: QuadrantKey): string => {
    if (key === 'q1') return tokens.destructive;
    if (key === 'q2') return tokens.primary;
    if (key === 'q3') return tokens.warning;
    return tokens.mutedForeground;
  };

  const handleToggle = async (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await toggleTask(id);
  };

  const handleMove = async (task: Task, target: QuadrantMeta) => {
    void Haptics.selectionAsync().catch(() => undefined);
    await editTask(task.id, {
      isUrgent: target.isUrgent,
      isImportant: target.isImportant,
      priority: target.key === 'q1' ? 'high' : target.key === 'q4' ? 'low' : 'medium',
    });
  };

  if (activeTasks.length === 0) {
    return (
      <Card surface="card" domain="tasks">
        <EmptyState
          domain="tasks"
          icon={<Grid2x2 size={24} color={tokens.primary} />}
          title="Eisenhower Matrix is clear"
          subtitle="Create tasks to organize them across Do First, Schedule, Delegate, and Eliminate."
        />
      </Card>
    );
  }

  const visibleQuadrants = focus === 'all' ? QUADRANTS : QUADRANTS.filter((q) => q.key === focus);

  return (
    <View style={styles.container}>
      <View style={styles.filterRow}>
        <Chip label="2×2 All" selected={focus === 'all'} onPress={() => setFocus('all')} />
        {QUADRANTS.map((q) => (
          <Chip
            key={q.key}
            label={q.code}
            badge={grouped[q.key].filter((t) => t.status !== 'done').length}
            selected={focus === q.key}
            onPress={() => setFocus(q.key)}
            color={quadrantTone(q.key)}
          />
        ))}
      </View>

      <View style={focus === 'all' ? styles.grid2x2 : styles.singleCol}>
        {visibleQuadrants.map((q) => {
          const items = grouped[q.key];
          const tone = quadrantTone(q.key);
          const openCount = items.filter((t) => t.status !== 'done').length;
          return (
            <Card
              key={q.key}
              surface="card"
              domain="tasks"
              style={[
                styles.quadrantCard,
                focus === 'all' ? styles.halfCard : undefined,
                { borderTopWidth: 3, borderTopColor: tone },
              ]}
            >
              <View style={styles.qHeader}>
                <View style={styles.qTitleWrap}>
                  <View style={styles.qBadgeRow}>
                    {q.key === 'q1' ? <Flame size={13} color={tone} /> : null}
                    <Text style={[styles.qTitle, { color: tokens.foreground }]}>
                      {q.code} · {q.title}
                    </Text>
                  </View>
                  <Text style={[styles.qSub, { color: tokens.mutedForeground }]}>{q.subtitle}</Text>
                </View>
                <Text style={[styles.qCount, { color: tone }]}>{openCount}</Text>
              </View>

              {items.length === 0 ? (
                <Text style={[styles.emptyQ, { color: tokens.mutedForeground }]}>No tasks here</Text>
              ) : (
                items.slice(0, focus === 'all' ? 4 : 20).map((task) => {
                  const isDone = task.status === 'done';
                  return (
                    <View
                      key={task.id}
                      style={[styles.taskRow, { borderTopColor: tokens.border }]}
                    >
                      <Pressable
                        onPress={() => {
                          void handleToggle(task.id);
                        }}
                        hitSlop={6}
                      >
                        {isDone ? (
                          <CheckCircle2 size={16} color={tokens.success} />
                        ) : (
                          <Circle size={16} color={tone} />
                        )}
                      </Pressable>
                      <Pressable
                        style={styles.taskBody}
                        onPress={() => onSelectTask?.(task)}
                      >
                        <Text
                          style={[
                            styles.taskTitle,
                            { color: isDone ? tokens.mutedForeground : tokens.foreground },
                            isDone ? styles.doneText : undefined,
                          ]}
                          numberOfLines={2}
                        >
                          {task.title}
                        </Text>
                        {focus !== 'all' ? (
                          <View style={styles.moveRow}>
                            {QUADRANTS.filter((other) => other.key !== q.key).map((other) => (
                              <Pressable
                                key={other.key}
                                onPress={() => {
                                  void handleMove(task, other);
                                }}
                                style={[
                                  styles.movePill,
                                  { borderColor: tokens.border, backgroundColor: tokens.background },
                                ]}
                              >
                                <Text style={[styles.moveText, { color: tokens.mutedForeground }]}>
                                  → {other.code}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })
              )}

              {focus === 'all' && items.length > 4 ? (
                <Pressable onPress={() => setFocus(q.key)}>
                  <Text style={[styles.moreLink, { color: tone }]}>
                    +{items.length - 4} more in {q.code}
                  </Text>
                </Pressable>
              ) : null}
            </Card>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: SPACING.md },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grid2x2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  singleCol: { gap: 12 },
  quadrantCard: { gap: 8, padding: 12 },
  halfCard: { width: '48.2%' },
  qHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  qTitleWrap: { flex: 1, gap: 2 },
  qBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  qTitle: { fontSize: 13, fontWeight: '800' },
  qSub: { fontSize: 10 },
  qCount: { fontSize: 14, fontWeight: '800' },
  emptyQ: { fontSize: 11, fontStyle: 'italic', paddingVertical: 6 },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderTopWidth: 1, paddingTop: 8 },
  taskBody: { flex: 1, gap: 6 },
  taskTitle: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  doneText: { textDecorationLine: 'line-through' },
  moveRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  movePill: { borderWidth: 1, borderRadius: RADII.full, paddingHorizontal: 8, paddingVertical: 3 },
  moveText: { fontSize: 10, fontWeight: '700' },
  moreLink: { fontSize: 11, fontWeight: '700', paddingTop: 4 },
});
