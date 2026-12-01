import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Check,
  Cpu,
  Droplets,
  Dumbbell,
  ListTodo,
  Pill,
  Sparkles,
  Utensils,
  Wallet,
} from 'lucide-react-native';
import type { CaptureAction, CaptureSource } from '@habitflow/ai-contracts';
import { usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, Chip } from '../ui';
import {
  formatInrAmount,
  getActionDomainLabel,
  getActionSubtitle,
  getActionTitle,
  getCaptureSourceLabel,
  summarizeCaptureDrafts,
} from './capture-helpers';

export interface CaptureDraftListProps {
  actions: CaptureAction[];
  source: CaptureSource | null;
  summary: string;
  isCommitting: boolean;
  onToggleAction: (actionId: string) => void;
  onCommitAll: () => void;
}

export function CaptureDraftList({
  actions,
  source,
  summary,
  isCommitting,
  onToggleAction,
  onCommitAll,
}: CaptureDraftListProps): React.JSX.Element | null {
  const { tokens } = useAppTheme();
  const { sensory } = usePlatform();

  const draftSummary = useMemo(() => summarizeCaptureDrafts(actions), [actions]);

  if (actions.length === 0) return null;

  const isAi = source === 'gemini';
  const sourceLabel = getCaptureSourceLabel(source);

  const renderDomainIcon = (kind: CaptureAction['kind']) => {
    switch (kind) {
      case 'expense':
        return <Wallet size={14} color={tokens.primary} />;
      case 'meal':
        return <Utensils size={14} color={tokens.warning} />;
      case 'workout':
        return <Dumbbell size={14} color={tokens.success} />;
      case 'bio':
        return <Droplets size={14} color={tokens.info} />;
      case 'supplement':
        return <Pill size={14} color={tokens.primary} />;
      case 'task':
        return <ListTodo size={14} color={tokens.info} />;
    }
  };

  const handleToggle = (id: string) => {
    sensory.trigger('tap');
    onToggleAction(id);
  };

  const handleCommit = () => {
    sensory.trigger('success');
    onCommitAll();
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.metaRow}>
        <Chip
          label={sourceLabel}
          icon={
            isAi ? (
              <Sparkles size={13} color={tokens.primary} />
            ) : (
              <Cpu size={13} color={tokens.mutedForeground} />
            )
          }
          style={styles.sourceChip}
        />
        {draftSummary.totalExpenseInr > 0 ? (
          <Text style={[styles.expenseTotal, { color: tokens.foreground }]}>
            {formatInrAmount(draftSummary.totalExpenseInr)}
          </Text>
        ) : null}
      </View>

      <Text style={[styles.summaryText, { color: tokens.mutedForeground }]}>
        {summary || draftSummary.summaryLine}
      </Text>

      <View style={styles.list}>
        {actions.map((action) => {
          const title = getActionTitle(action);
          const subtitle = getActionSubtitle(action);
          const domainLabel = getActionDomainLabel(action.kind);

          return (
            <Card
              key={action.id}
              padded={false}
              style={[
                styles.draftCard,
                {
                  borderColor: action.enabled ? tokens.primary : tokens.border,
                  opacity: action.enabled ? 1 : 0.6,
                },
              ]}
            >
              <Pressable
                onPress={() => handleToggle(action.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: action.enabled }}
                accessibilityLabel={`Toggle ${domainLabel} ${title}`}
                android_ripple={{ color: tokens.accent }}
                style={styles.draftRow}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: action.enabled ? tokens.primary : 'transparent',
                      borderColor: action.enabled ? tokens.primary : tokens.mutedForeground,
                    },
                  ]}
                >
                  {action.enabled ? (
                    <Check size={14} color={tokens.primaryForeground} strokeWidth={3} />
                  ) : null}
                </View>

                <View style={styles.draftContent}>
                  <View style={styles.domainRow}>
                    {renderDomainIcon(action.kind)}
                    <Text style={[styles.domainText, { color: tokens.primary }]}>
                      {domainLabel.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.draftTitle, { color: tokens.foreground }]} numberOfLines={2}>
                    {title}
                  </Text>
                  <Text
                    style={[styles.draftSubtitle, { color: tokens.mutedForeground }]}
                    numberOfLines={2}
                  >
                    {subtitle}
                  </Text>
                </View>
              </Pressable>
            </Card>
          );
        })}
      </View>

      <Button
        label={
          draftSummary.enabledCount > 0
            ? `Commit All (${draftSummary.enabledCount} Item${draftSummary.enabledCount === 1 ? '' : 's'})`
            : 'Select at least 1 item'
        }
        onPress={handleCommit}
        disabled={isCommitting || draftSummary.enabledCount === 0}
        loading={isCommitting}
        fullWidth
        size="lg"
        haptic={false}
        leftIcon={<Check size={18} color={tokens.primaryForeground} strokeWidth={2.6} />}
        style={styles.commitBtn}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: SPACING.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sourceChip: {
    paddingVertical: 5,
  },
  expenseTotal: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  list: {
    gap: SPACING.sm + 2,
  },
  draftCard: {
    borderWidth: 1.5,
  },
  draftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md + 2,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: RADII.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftContent: {
    flex: 1,
    gap: 3,
  },
  domainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  domainText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  draftTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  draftSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  commitBtn: {
    marginTop: SPACING.xs,
  },
});
