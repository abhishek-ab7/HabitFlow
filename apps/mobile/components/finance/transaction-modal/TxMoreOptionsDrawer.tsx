import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import {
  getIstIsoDate,
  type CommitmentContributionType,
  type DebtRecord,
  type FinanceTransactionType,
  type MonthlyCommitment,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { shiftIsoDate } from './tx-modal-helpers';

export interface TxMoreOptionsDrawerProps {
  showMoreOptions: boolean;
  onToggleShowMore: () => void;
  date: string;
  onChangeDate: (d: string) => void;
  notes: string;
  onChangeNotes: (n: string) => void;
  type: FinanceTransactionType;
  activeCommitments: MonthlyCommitment[];
  linkedCommitmentId: string;
  onChangeLinkedCommitmentId: (id: string) => void;
  commitmentContributionType: CommitmentContributionType;
  onChangeCommitmentContributionType: (t: CommitmentContributionType) => void;
  activeDebts: DebtRecord[];
  linkedDebtId: string;
  onChangeLinkedDebtId: (id: string) => void;
}

export function TxMoreOptionsDrawer({
  showMoreOptions,
  onToggleShowMore,
  date,
  onChangeDate,
  notes,
  onChangeNotes,
  type,
  activeCommitments,
  linkedCommitmentId,
  onChangeLinkedCommitmentId,
  commitmentContributionType,
  onChangeCommitmentContributionType,
  activeDebts,
  linkedDebtId,
  onChangeLinkedDebtId,
}: TxMoreOptionsDrawerProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const today = getIstIsoDate();
  const yesterday = shiftIsoDate(today, -1);
  const hasConfigured =
    linkedCommitmentId !== 'none' || linkedDebtId !== 'none' || Boolean(notes.trim());

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={onToggleShowMore}
        accessibilityRole="button"
        accessibilityState={{ expanded: showMoreOptions }}
        style={[
          styles.headerToggle,
          {
            backgroundColor: tokens.muted,
            borderColor: tokens.border,
          },
        ]}
      >
        <Text
          style={[
            styles.headerToggleText,
            { color: hasConfigured ? tokens.foreground : tokens.mutedForeground },
          ]}
        >
          {hasConfigured
            ? 'Date, Notes & Links · Configured'
            : 'Date, Notes, Commitment or Friend Link'}
        </Text>
        {showMoreOptions ? (
          <ChevronUp size={16} color={tokens.mutedForeground} />
        ) : (
          <ChevronDown size={16} color={tokens.mutedForeground} />
        )}
      </Pressable>

      {showMoreOptions ? (
        <View
          style={[
            styles.body,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.border,
            },
          ]}
        >
          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Date</Text>
            <View style={styles.dateQuickRow}>
              <Pressable
                onPress={() => onChangeDate(today)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor: date === today ? tokens.primary : tokens.cardElevated,
                    borderColor: date === today ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: date === today ? tokens.primaryForeground : tokens.foreground },
                  ]}
                >
                  Today
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onChangeDate(yesterday)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor: date === yesterday ? tokens.primary : tokens.cardElevated,
                    borderColor: date === yesterday ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    { color: date === yesterday ? tokens.primaryForeground : tokens.foreground },
                  ]}
                >
                  Yesterday
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onChangeDate(shiftIsoDate(date || today, -1))}
                style={[
                  styles.stepBtn,
                  { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: tokens.foreground }]}>−1d</Text>
              </Pressable>
              <Pressable
                onPress={() => onChangeDate(shiftIsoDate(date || today, 1))}
                style={[
                  styles.stepBtn,
                  { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
                ]}
              >
                <Text style={[styles.stepBtnText, { color: tokens.foreground }]}>+1d</Text>
              </Pressable>
            </View>
            <TextInput
              value={date}
              onChangeText={onChangeDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={tokens.mutedForeground}
              style={[
                styles.input,
                styles.monoInput,
                {
                  backgroundColor: tokens.cardElevated,
                  borderColor: tokens.border,
                  color: tokens.foreground,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: tokens.mutedForeground }]}>Notes</Text>
            <TextInput
              value={notes}
              onChangeText={onChangeNotes}
              placeholder="Optional memo"
              placeholderTextColor={tokens.mutedForeground}
              style={[
                styles.input,
                {
                  backgroundColor: tokens.cardElevated,
                  borderColor: tokens.border,
                  color: tokens.foreground,
                },
              ]}
            />
          </View>

          {type === 'expense' && activeCommitments.length > 0 ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: tokens.mutedForeground }]}>
                Deduct from Monthly Commitment
              </Text>
              <View style={styles.pillsWrap}>
                <Pressable
                  onPress={() => onChangeLinkedCommitmentId('none')}
                  style={[
                    styles.selectPill,
                    {
                      backgroundColor:
                        linkedCommitmentId === 'none' ? tokens.primary : tokens.cardElevated,
                      borderColor:
                        linkedCommitmentId === 'none' ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.selectPillText,
                      {
                        color:
                          linkedCommitmentId === 'none'
                            ? tokens.primaryForeground
                            : tokens.foreground,
                      },
                    ]}
                  >
                    None
                  </Text>
                </Pressable>
                {activeCommitments.map((c) => {
                  const active = linkedCommitmentId === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => onChangeLinkedCommitmentId(c.id)}
                      style={[
                        styles.selectPill,
                        {
                          backgroundColor: active ? tokens.primary : tokens.cardElevated,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.selectPillText,
                          { color: active ? tokens.primaryForeground : tokens.foreground },
                        ]}
                      >
                        {c.title} ({c.recipientName})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {linkedCommitmentId !== 'none' ? (
                <View style={styles.contribRow}>
                  <Pressable
                    onPress={() => onChangeCommitmentContributionType('offset_expense')}
                    style={[
                      styles.contribBtn,
                      {
                        backgroundColor:
                          commitmentContributionType === 'offset_expense'
                            ? tokens.primary
                            : tokens.cardElevated,
                        borderColor:
                          commitmentContributionType === 'offset_expense'
                            ? tokens.primary
                            : tokens.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.contribText,
                        {
                          color:
                            commitmentContributionType === 'offset_expense'
                              ? tokens.primaryForeground
                              : tokens.foreground,
                        },
                      ]}
                    >
                      Offset Purchase
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onChangeCommitmentContributionType('direct_payment')}
                    style={[
                      styles.contribBtn,
                      {
                        backgroundColor:
                          commitmentContributionType === 'direct_payment'
                            ? tokens.primary
                            : tokens.cardElevated,
                        borderColor:
                          commitmentContributionType === 'direct_payment'
                            ? tokens.primary
                            : tokens.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.contribText,
                        {
                          color:
                            commitmentContributionType === 'direct_payment'
                              ? tokens.primaryForeground
                              : tokens.foreground,
                        },
                      ]}
                    >
                      Direct Transfer
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          {activeDebts.length > 0 ? (
            <View style={styles.field}>
              <Text style={[styles.label, { color: tokens.mutedForeground }]}>
                Link to Friend Debt
              </Text>
              <View style={styles.pillsWrap}>
                <Pressable
                  onPress={() => onChangeLinkedDebtId('none')}
                  style={[
                    styles.selectPill,
                    {
                      backgroundColor:
                        linkedDebtId === 'none' ? tokens.primary : tokens.cardElevated,
                      borderColor: linkedDebtId === 'none' ? tokens.primary : tokens.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.selectPillText,
                      {
                        color:
                          linkedDebtId === 'none'
                            ? tokens.primaryForeground
                            : tokens.foreground,
                      },
                    ]}
                  >
                    None
                  </Text>
                </Pressable>
                {activeDebts.map((d) => {
                  const active = linkedDebtId === d.id;
                  const bucketLabel = d.bucketType === 'everyday_split' ? 'Everyday' : 'Loan';
                  const dirLabel = d.direction === 'borrowed' ? 'I owe' : 'Owes me';
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() => onChangeLinkedDebtId(d.id)}
                      style={[
                        styles.selectPill,
                        {
                          backgroundColor: active ? tokens.primary : tokens.cardElevated,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.selectPillText,
                          { color: active ? tokens.primaryForeground : tokens.foreground },
                        ]}
                      >
                        {d.personName} - {d.title} [{bucketLabel}] ({dirLabel})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  headerToggle: {
    minHeight: 42,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerToggleText: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  body: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateQuickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  stepBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  stepBtnText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  input: {
    height: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  monoInput: {
    fontVariant: ['tabular-nums'],
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  selectPill: {
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  selectPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  contribRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  contribBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  contribText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
