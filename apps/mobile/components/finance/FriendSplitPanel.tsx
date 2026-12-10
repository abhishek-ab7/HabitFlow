import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Plus, X } from 'lucide-react-native';
import {
  analyzeFriendSplitRows,
  getUniqueFriendNames,
  type DebtRecord,
  type FriendSplitRow,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { formatInr } from './finance-format';

export interface FriendSplitPanelProps {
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
  isCreditCard: boolean;
}

export function FriendSplitPanel({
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
  isCreditCard,
}: FriendSplitPanelProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const uniqueFriendNames = useMemo(() => getUniqueFriendNames(activeDebts), [activeDebts]);
  const selectedLowerSet = useMemo(
    () => new Set(friendSplitRows.map((r) => r.friendName.trim().toLowerCase()).filter(Boolean)),
    [friendSplitRows]
  );
  const availableFriendChips = useMemo(
    () => uniqueFriendNames.filter((name) => !selectedLowerSet.has(name.toLowerCase())),
    [uniqueFriendNames, selectedLowerSet]
  );
  const analysis = useMemo(
    () => analyzeFriendSplitRows(friendSplitRows, numericAmount),
    [friendSplitRows, numericAmount]
  );

  const hasNamedMissingAmount = friendSplitRows.some(
    (r) => Boolean(r.friendName.trim()) && (Number.parseFloat(r.amountStr) || 0) <= 0
  );
  const hasUnnamedExtraAmount =
    friendSplitRows.length > 1 &&
    friendSplitRows.some((r) => !r.friendName.trim() && (Number.parseFloat(r.amountStr) || 0) > 0);
  const showInlineError =
    analysis.isOverAllocated ||
    analysis.duplicateNamesLower.size > 0 ||
    hasNamedMissingAmount ||
    hasUnnamedExtraAmount;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: tokens.card, borderColor: tokens.info },
      ]}
    >
      <View style={styles.headerRow}>
        <Text style={[styles.headerTitle, { color: tokens.foreground }]}>
          Split with friends
        </Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={onToggleIncludeMe}
            accessibilityRole="button"
            accessibilityState={{ selected: friendSplitIncludeMe }}
            style={[
              styles.pillBtn,
              {
                borderColor: friendSplitIncludeMe ? tokens.info : tokens.border,
                backgroundColor: friendSplitIncludeMe ? tokens.cardElevated : tokens.background,
              },
            ]}
          >
            <Text
              style={[
                styles.pillText,
                { color: friendSplitIncludeMe ? tokens.info : tokens.mutedForeground },
              ]}
            >
              {friendSplitIncludeMe ? 'Include me' : 'Exclude me (₹0)'}
            </Text>
          </Pressable>
          <Pressable
            onPress={onDistributeEqually}
            accessibilityRole="button"
            style={[
              styles.pillBtn,
              { borderColor: tokens.border, backgroundColor: tokens.background },
            ]}
          >
            <Text style={[styles.pillText, { color: tokens.primary }]}>Split equally</Text>
          </Pressable>
        </View>
      </View>

      {availableFriendChips.length > 0 ? (
        <View style={styles.chipsWrap}>
          {availableFriendChips.map((name) => (
            <Pressable
              key={name}
              onPress={() => onAddFriendRow(name)}
              style={[
                styles.quickChip,
                { borderColor: tokens.border, backgroundColor: tokens.cardElevated },
              ]}
            >
              <Text style={[styles.quickChipText, { color: tokens.foreground }]}>
                + {name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.rowsWrap}>
        {friendSplitRows.map((row, idx) => {
          const cleanLower = row.friendName.trim().toLowerCase();
          const isDuplicate = Boolean(cleanLower && analysis.duplicateNamesLower.has(cleanLower));
          return (
            <View key={row.id} style={styles.splitRow}>
              <TextInput
                value={row.friendName}
                onChangeText={(val) => onUpdateFriendName(row.id, val)}
                placeholder={`Friend ${idx + 1} (e.g. Rahul)`}
                placeholderTextColor={tokens.mutedForeground}
                accessibilityLabel={`Friend name ${idx + 1}`}
                style={[
                  styles.nameInput,
                  {
                    backgroundColor: tokens.cardElevated,
                    borderColor: isDuplicate ? tokens.destructive : tokens.border,
                    color: tokens.foreground,
                  },
                ]}
              />
              <TextInput
                value={row.amountStr}
                onChangeText={(val) => onUpdateFriendAmount(row.id, val)}
                keyboardType="decimal-pad"
                placeholder="Owes ₹"
                placeholderTextColor={tokens.mutedForeground}
                accessibilityLabel={`Friend share ${idx + 1}`}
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
                onPress={() => onRemoveFriendRow(row.id)}
                accessibilityLabel={`Remove friend ${idx + 1}`}
                hitSlop={8}
                style={styles.removeBtn}
              >
                <X size={16} color={tokens.mutedForeground} />
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={styles.footerMetaRow}>
        <Pressable onPress={() => onAddFriendRow()} style={styles.addBtn}>
          <Plus size={14} color={tokens.primary} />
          <Text style={[styles.addBtnText, { color: tokens.primary }]}>Add friend</Text>
        </Pressable>
        <Text
          style={[
            styles.statusText,
            { color: analysis.isOverAllocated ? tokens.destructive : tokens.mutedForeground },
          ]}
        >
          {analysis.isOverAllocated
            ? `Over by ${formatInr(analysis.overBy)}`
            : `${analysis.validEntries.length} friend${analysis.validEntries.length === 1 ? '' : 's'} · ${formatInr(analysis.totalFriendsShare)}`}
        </Text>
      </View>

      {showInlineError ? (
        <Text style={[styles.errorText, { color: tokens.destructive }]}>
          {analysis.validationError}
        </Text>
      ) : (
        <Text style={[styles.summaryText, { color: tokens.mutedForeground }]}>
          You pay{' '}
          <Text style={[styles.summaryBold, { color: tokens.foreground }]}>
            {formatInr(analysis.myShare)}
          </Text>{' '}
          ({categoryName}),{' '}
          {analysis.validEntries.length <= 1
            ? 'Friend owes'
            : `${analysis.validEntries.length} friends owe`}{' '}
          <Text style={[styles.summaryBold, { color: tokens.info }]}>
            {formatInr(analysis.totalFriendsShare)}
          </Text>
          {isCreditCard ? ` (Card swipe: ${formatInr(numericAmount)})` : ''}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillBtn: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  rowsWrap: {
    gap: 8,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nameInput: {
    flex: 1,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  amountInput: {
    width: 92,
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
  footerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  addBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  summaryText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    lineHeight: 17,
  },
  summaryBold: {
    fontWeight: '800',
  },
});
