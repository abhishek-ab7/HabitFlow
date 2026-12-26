import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, Plus, Repeat, Split, Users, X } from 'lucide-react-native';
import {
  generateUuid,
  type DebtRecord,
  type FinanceAccount,
  type FinanceCategory,
  type FriendSplitRow,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { CategoryIcon } from '../CategoryIcon';
import { FriendSplitPanel } from '../FriendSplitPanel';
import { formatInr } from '../finance-format';
import type { SplitRow } from './tx-modal-helpers';

const CADENCE_OPTIONS: Array<{ value: 'monthly' | 'quarterly' | 'yearly'; label: string }> = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

export interface TxSplitAndRecurringSectionProps {
  isCategorySplitEnabled: boolean;
  onToggleCategorySplit: () => void;
  isSplitEnabled: boolean;
  onToggleFriendSplit: () => void;
  isRecurringEnabled: boolean;
  onToggleRecurring: () => void;
  splitRows: SplitRow[];
  onChangeSplitRows: React.Dispatch<React.SetStateAction<SplitRow[]>>;
  splitRemaining: number;
  activeCategories: FinanceCategory[];
  onPickSplitRowCategory: (rowId: string, currentCategoryId: string) => void;
  friendSplitRows: FriendSplitRow[];
  friendSplitIncludeMe: boolean;
  onAddFriendRow: (prefillName?: string) => void;
  onUpdateFriendName: (id: string, name: string) => void;
  onUpdateFriendAmount: (id: string, amountStr: string) => void;
  onRemoveFriendRow: (id: string) => void;
  onDistributeEqually: () => void;
  onToggleIncludeMe: () => void;
  activeDebts: DebtRecord[];
  numericAmount: number;
  categoryName: string;
  selectedAccount?: FinanceAccount;
  recurringCadence: 'monthly' | 'quarterly' | 'yearly';
  onChangeRecurringCadence: (c: 'monthly' | 'quarterly' | 'yearly') => void;
  recurringDueDay: string;
  onChangeRecurringDueDay: (d: string) => void;
}

export function TxSplitAndRecurringSection({
  isCategorySplitEnabled,
  onToggleCategorySplit,
  isSplitEnabled,
  onToggleFriendSplit,
  isRecurringEnabled,
  onToggleRecurring,
  splitRows,
  onChangeSplitRows,
  splitRemaining,
  activeCategories,
  onPickSplitRowCategory,
  friendSplitRows,
  friendSplitIncludeMe,
  onAddFriendRow,
  onUpdateFriendName,
  onUpdateFriendAmount,
  onRemoveFriendRow,
  onDistributeEqually,
  onToggleIncludeMe,
  activeDebts,
  numericAmount,
  categoryName,
  selectedAccount,
  recurringCadence,
  onChangeRecurringCadence,
  recurringDueDay,
  onChangeRecurringDueDay,
}: TxSplitAndRecurringSectionProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const isBalanced = Math.abs(splitRemaining) <= 0.01;
  const statusLabel = isBalanced
    ? 'Balanced ₹0'
    : splitRemaining > 0
      ? `Remaining ${formatInr(splitRemaining)}`
      : `Over by ${formatInr(Math.abs(splitRemaining))}`;

  return (
    <View style={styles.section}>
      <View style={styles.toggleRow}>
        <Pressable
          onPress={onToggleCategorySplit}
          accessibilityRole="button"
          accessibilityState={{ selected: isCategorySplitEnabled }}
          style={[
            styles.toggleBtn,
            {
              borderColor: isCategorySplitEnabled ? tokens.primary : tokens.border,
              backgroundColor: isCategorySplitEnabled ? `${tokens.primary}1A` : tokens.cardElevated,
            },
          ]}
        >
          <Split
            size={14}
            color={isCategorySplitEnabled ? tokens.primary : tokens.mutedForeground}
          />
          <Text
            style={[
              styles.toggleText,
              { color: isCategorySplitEnabled ? tokens.primary : tokens.foreground },
            ]}
            numberOfLines={1}
          >
            Split Cats
          </Text>
        </Pressable>

        <Pressable
          onPress={onToggleFriendSplit}
          accessibilityRole="button"
          accessibilityState={{ selected: isSplitEnabled }}
          style={[
            styles.toggleBtn,
            {
              borderColor: isSplitEnabled ? tokens.info : tokens.border,
              backgroundColor: isSplitEnabled ? `${tokens.info}1A` : tokens.cardElevated,
            },
          ]}
        >
          <Users size={14} color={isSplitEnabled ? tokens.info : tokens.mutedForeground} />
          <Text
            style={[
              styles.toggleText,
              { color: isSplitEnabled ? tokens.info : tokens.foreground },
            ]}
            numberOfLines={1}
          >
            Friend Split
          </Text>
        </Pressable>

        <Pressable
          onPress={onToggleRecurring}
          accessibilityRole="button"
          accessibilityState={{ selected: isRecurringEnabled }}
          style={[
            styles.toggleBtn,
            {
              borderColor: isRecurringEnabled ? tokens.success : tokens.border,
              backgroundColor: isRecurringEnabled ? `${tokens.success}1A` : tokens.cardElevated,
            },
          ]}
        >
          <Repeat
            size={14}
            color={isRecurringEnabled ? tokens.success : tokens.mutedForeground}
          />
          <Text
            style={[
              styles.toggleText,
              { color: isRecurringEnabled ? tokens.success : tokens.foreground },
            ]}
            numberOfLines={1}
          >
            Recurring
          </Text>
        </Pressable>
      </View>

      {isCategorySplitEnabled ? (
        <View
          style={[
            styles.drawerCard,
            { backgroundColor: tokens.card, borderColor: `${tokens.primary}55` },
          ]}
        >
          <View style={styles.drawerHeader}>
            <Text style={[styles.drawerTitle, { color: tokens.foreground }]}>
              Split across categories
            </Text>
            <Text
              style={[
                styles.statusBadge,
                { color: isBalanced ? tokens.success : tokens.warning },
              ]}
            >
              {statusLabel}
            </Text>
          </View>

          <View style={styles.rowsWrap}>
            {splitRows.map((row, idx) => {
              const cat = activeCategories.find((c) => c.id === row.categoryId);
              const catColor = cat?.color || '#64748b';
              return (
                <View key={row.id} style={styles.splitRow}>
                  <Pressable
                    onPress={() => onPickSplitRowCategory(row.id, row.categoryId)}
                    accessibilityRole="button"
                    accessibilityLabel={`Split category ${idx + 1}`}
                    style={[
                      styles.catPickerBtn,
                      {
                        backgroundColor: tokens.cardElevated,
                        borderColor: tokens.border,
                      },
                    ]}
                  >
                    <CategoryIcon name={cat?.icon} size={14} color={catColor} />
                    <Text
                      style={[styles.catPickerLabel, { color: tokens.foreground }]}
                      numberOfLines={1}
                    >
                      {cat?.name || 'Category'}
                    </Text>
                    <ChevronDown size={14} color={tokens.mutedForeground} />
                  </Pressable>

                  <TextInput
                    value={row.amountStr}
                    onChangeText={(val) =>
                      onChangeSplitRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, amountStr: val } : r))
                      )
                    }
                    keyboardType="decimal-pad"
                    placeholder="₹0"
                    placeholderTextColor={tokens.mutedForeground}
                    accessibilityLabel={`Split amount ${idx + 1}`}
                    style={[
                      styles.amountInput,
                      {
                        backgroundColor: tokens.cardElevated,
                        borderColor: tokens.border,
                        color: tokens.foreground,
                      },
                    ]}
                  />

                  <Pressable
                    disabled={splitRows.length <= 2}
                    onPress={() =>
                      onChangeSplitRows((prev) => prev.filter((r) => r.id !== row.id))
                    }
                    hitSlop={8}
                    accessibilityLabel="Remove split row"
                    style={[styles.removeBtn, splitRows.length <= 2 ? styles.disabled : null]}
                  >
                    <X size={16} color={tokens.mutedForeground} />
                  </Pressable>
                </View>
              );
            })}
          </View>

          <Pressable
            onPress={() =>
              onChangeSplitRows((prev) => [
                ...prev,
                {
                  id: generateUuid(),
                  categoryId: activeCategories[0]?.id || '',
                  amountStr: splitRemaining > 0 ? String(splitRemaining) : '',
                  note: '',
                },
              ])
            }
            style={styles.addRowBtn}
          >
            <Plus size={14} color={tokens.primary} />
            <Text style={[styles.addRowText, { color: tokens.primary }]}>Add category row</Text>
          </Pressable>
        </View>
      ) : null}

      {isSplitEnabled ? (
        <FriendSplitPanel
          friendSplitRows={friendSplitRows}
          friendSplitIncludeMe={friendSplitIncludeMe}
          onAddFriendRow={onAddFriendRow}
          onUpdateFriendName={onUpdateFriendName}
          onUpdateFriendAmount={onUpdateFriendAmount}
          onRemoveFriendRow={onRemoveFriendRow}
          onDistributeEqually={onDistributeEqually}
          onToggleIncludeMe={onToggleIncludeMe}
          activeDebts={activeDebts}
          numericAmount={numericAmount}
          categoryName={categoryName}
          isCreditCard={selectedAccount?.type === 'credit_card'}
        />
      ) : null}

      {isRecurringEnabled ? (
        <View
          style={[
            styles.drawerCard,
            { backgroundColor: tokens.card, borderColor: `${tokens.success}55` },
          ]}
        >
          <View style={styles.recGrid}>
            <View style={styles.cadenceCol}>
              <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>Cadence</Text>
              <View style={styles.cadenceRow}>
                {CADENCE_OPTIONS.map((opt) => {
                  const active = recurringCadence === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => onChangeRecurringCadence(opt.value)}
                      style={[
                        styles.cadenceChip,
                        {
                          backgroundColor: active ? tokens.success : tokens.cardElevated,
                          borderColor: active ? tokens.success : tokens.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cadenceText,
                          { color: active ? '#ffffff' : tokens.foreground },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.dueDayCol}>
              <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>
                Due Day (1–31)
              </Text>
              <TextInput
                value={recurringDueDay}
                onChangeText={onChangeRecurringDueDay}
                keyboardType="numeric"
                placeholder="1"
                placeholderTextColor={tokens.mutedForeground}
                style={[
                  styles.dueDayInput,
                  {
                    backgroundColor: tokens.cardElevated,
                    borderColor: tokens.border,
                    color: tokens.foreground,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  toggleBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADII.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  drawerCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  drawerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowsWrap: {
    gap: 8,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catPickerBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  catPickerLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  amountInput: {
    width: 88,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  removeBtn: {
    width: 28,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.3,
  },
  addRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  addRowText: {
    fontSize: 12,
    fontWeight: '700',
  },
  recGrid: {
    gap: SPACING.sm,
  },
  cadenceCol: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  cadenceRow: {
    flexDirection: 'row',
    gap: 6,
  },
  cadenceChip: {
    flex: 1,
    minHeight: 34,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cadenceText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dueDayCol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  dueDayInput: {
    width: 84,
    height: 38,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
});
