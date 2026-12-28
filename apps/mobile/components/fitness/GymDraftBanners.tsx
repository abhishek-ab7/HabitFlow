import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, Copy, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react-native';
import {
  countDraftSets,
  type WorkoutDraft,
  type WorkoutTemplateConflictRecord,
} from '@habitflow/core';
import type { WorkoutDraftSaveStatus } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card } from '../ui';

export function GymDraftRecoveryBanner({
  draft,
  onResume,
  onDiscard,
}: {
  draft: WorkoutDraft;
  onResume: () => void;
  onDiscard: () => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();
  const counts = countDraftSets(draft.exercises);

  return (
    <Card surface="card" domain="fitness" style={styles.bannerCard}>
      <View style={styles.bannerHeader}>
        <RotateCcw size={16} color={tokens.primary} />
        <View style={styles.flex}>
          <Text style={[styles.bannerTitle, { color: tokens.foreground }]}>
            Unfinished workout found
          </Text>
          <Text style={[styles.bannerSub, { color: tokens.mutedForeground }]}>
            {draft.title || 'Workout'} · {draft.date} · {counts.completedSets}/{counts.totalSets} sets done
          </Text>
        </View>
      </View>
      <View style={styles.rowBtns}>
        <Button label="Resume" size="sm" variant="primary" onPress={onResume} style={styles.flex} />
        <Button label="Discard" size="sm" variant="secondary" onPress={onDiscard} style={styles.flex} />
      </View>
    </Card>
  );
}

export function GymDraftSaveStatusBar({
  status,
  error,
  onRetry,
}: {
  status: WorkoutDraftSaveStatus;
  error: string | null;
  onRetry: () => void;
}): React.JSX.Element | null {
  const { tokens } = useAppTheme();
  if (status === 'idle') return null;

  if (status === 'error') {
    return (
      <View style={[styles.statusBar, { backgroundColor: `${tokens.destructive}18`, borderColor: `${tokens.destructive}55` }]}>
        <AlertTriangle size={14} color={tokens.destructive} />
        <Text style={[styles.statusText, { color: tokens.destructive }]} numberOfLines={2}>
          Unsaved changes: {error || 'Could not save locally'}
        </Text>
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry saving workout draft"
          style={[styles.retryPill, { backgroundColor: tokens.destructive }]}
        >
          <RefreshCw size={12} color={tokens.primaryForeground} />
          <Text style={[styles.retryText, { color: tokens.primaryForeground }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.statusBar, { backgroundColor: tokens.muted, borderColor: tokens.border }]}>
      <CheckCircle2 size={13} color={status === 'saving' ? tokens.mutedForeground : tokens.primary} />
      <Text style={[styles.statusText, { color: tokens.mutedForeground }]}>
        {status === 'saving' ? 'Saving draft locally…' : 'Draft saved offline'}
      </Text>
    </View>
  );
}

export function GymTemplateConflictBanners({
  conflicts,
  dismissedIds,
  onDismiss,
  onSaveAsCopy,
  onDiscard,
  onDeleteUpdated,
}: {
  conflicts: WorkoutTemplateConflictRecord[];
  dismissedIds: Set<string>;
  onDismiss: (templateId: string) => void;
  onSaveAsCopy: (templateId: string) => void;
  onDiscard: (templateId: string) => void;
  onDeleteUpdated: (templateId: string) => void;
}): React.JSX.Element | null {
  const { tokens } = useAppTheme();
  const visible = conflicts.filter((c) => !dismissedIds.has(c.templateId));
  if (visible.length === 0) return null;

  return (
    <View style={styles.conflictList}>
      {visible.map((conflict) => {
        const isDeleteConflict = conflict.kind === 'delete_conflict';
        const isRemoteDeleted = conflict.kind === 'remote_deleted';
        const subtitle = isDeleteConflict
          ? `"${conflict.serverSnapshot?.name || conflict.localSnapshot.name}" was updated on another device while you deleted it offline.`
          : isRemoteDeleted
            ? `"${conflict.localSnapshot.name}" was deleted on another device while you edited it offline.`
            : `"${conflict.localSnapshot.name}" changed on another device while you edited it offline. The synced version was kept.`;

        return (
          <Card key={conflict.id} surface="card" domain="fitness" style={styles.bannerCard}>
            <View style={styles.bannerHeader}>
              <AlertTriangle size={16} color={tokens.warning} />
              <View style={styles.flex}>
                <Text style={[styles.bannerTitle, { color: tokens.foreground }]}>
                  Template sync conflict
                </Text>
                <Text style={[styles.bannerSub, { color: tokens.mutedForeground }]}>
                  {subtitle}
                </Text>
              </View>
              <Pressable
                onPress={() => onDismiss(conflict.templateId)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Dismiss conflict prompt for now"
              >
                <X size={16} color={tokens.mutedForeground} />
              </Pressable>
            </View>
            <View style={styles.rowBtns}>
              {isDeleteConflict ? (
                <>
                  <Button
                    label="Keep updated"
                    size="sm"
                    variant="secondary"
                    onPress={() => onDiscard(conflict.templateId)}
                    style={styles.flex}
                  />
                  <Button
                    label="Delete routine"
                    size="sm"
                    variant="primary"
                    leftIcon={<Trash2 size={13} color={tokens.primaryForeground} />}
                    onPress={() =>
                      Alert.alert(
                        'Delete updated template?',
                        `Confirm deleting "${conflict.serverSnapshot?.name || conflict.localSnapshot.name}" across devices.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Delete',
                            style: 'destructive',
                            onPress: () => onDeleteUpdated(conflict.templateId),
                          },
                        ]
                      )
                    }
                    style={styles.flex}
                  />
                </>
              ) : (
                <>
                  <Button
                    label="Save as copy"
                    size="sm"
                    variant="primary"
                    leftIcon={<Copy size={13} color={tokens.primaryForeground} />}
                    onPress={() => onSaveAsCopy(conflict.templateId)}
                    style={styles.flex}
                  />
                  <Button
                    label="Discard changes"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      Alert.alert(
                        'Discard offline changes?',
                        `Your offline edits to "${conflict.localSnapshot.name}" will be permanently discarded.`,
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Discard',
                            style: 'destructive',
                            onPress: () => onDiscard(conflict.templateId),
                          },
                        ]
                      )
                    }
                    style={styles.flex}
                  />
                </>
              )}
            </View>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  conflictList: { gap: SPACING.sm },
  bannerCard: { gap: SPACING.sm },
  bannerHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm },
  bannerTitle: { fontSize: 13, fontWeight: '700' },
  bannerSub: { fontSize: 12, marginTop: 2 },
  rowBtns: { flexDirection: 'row', gap: SPACING.sm },
  flex: { flex: 1 },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 6,
  },
  statusText: { flex: 1, fontSize: 11, fontWeight: '600' },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.full,
  },
  retryText: { fontSize: 11, fontWeight: '700' },
});
