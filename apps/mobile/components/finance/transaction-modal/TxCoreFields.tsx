import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChevronDown, MessageSquareText, X } from 'lucide-react-native';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransactionType,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { CategoryIcon } from '../CategoryIcon';

const TX_TYPES: Array<{ id: FinanceTransactionType; label: string }> = [
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'investment', label: 'Invest' },
  { id: 'transfer', label: 'Transfer' },
];

export interface TxModalHeaderProps {
  isEditing: boolean;
  type: FinanceTransactionType;
  onSelectType: (t: FinanceTransactionType) => void;
  onOpenSms: () => void;
  onClose: () => void;
}

export function TxModalHeader({
  isEditing,
  type,
  onSelectType,
  onOpenSms,
  onClose,
}: TxModalHeaderProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <View style={styles.headerRow}>
      <View style={[styles.segmentTrack, { backgroundColor: tokens.muted }]}>
        {TX_TYPES.map((t) => {
          const active = type === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => onSelectType(t.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[
                styles.segmentItem,
                active ? { backgroundColor: tokens.card } : null,
              ]}
            >
              <Text
                style={[
                  styles.segmentLabel,
                  {
                    color: active ? tokens.foreground : tokens.mutedForeground,
                    fontWeight: active ? '700' : '600',
                  },
                ]}
                numberOfLines={1}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {!isEditing ? (
        <Pressable
          onPress={onOpenSms}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Fetch from SMS or Notification"
          style={[
            styles.headerIconBtn,
            { backgroundColor: tokens.cardElevated, borderColor: tokens.border },
          ]}
        >
          <MessageSquareText size={17} color={tokens.primary} />
        </Pressable>
      ) : null}

      <Pressable
        onPress={onClose}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Close"
        style={[
          styles.closeBtn,
          { backgroundColor: tokens.muted },
        ]}
      >
        <X size={18} color={tokens.mutedForeground} />
      </Pressable>
    </View>
  );
}

export interface TxHeroAmountInputProps {
  amountStr: string;
  onChangeAmount: (next: string) => void;
  type: FinanceTransactionType;
  inputRef?: React.RefObject<TextInput | null>;
}

export function TxHeroAmountInput({
  amountStr,
  onChangeAmount,
  type,
  inputRef,
}: TxHeroAmountInputProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const amountColor =
    type === 'income'
      ? tokens.success
      : type === 'investment'
        ? '#7c3aed'
        : tokens.foreground;

  return (
    <Pressable
      onPress={() => inputRef?.current?.focus()}
      style={styles.heroWrap}
    >
      <View style={styles.heroInner}>
        <Text style={[styles.currencySymbol, { color: tokens.mutedForeground }]}>₹</Text>
        <TextInput
          ref={inputRef}
          value={amountStr}
          onChangeText={(raw) => {
            const normalized = raw.replace(',', '.');
            if (normalized === '' || /^\d*\.?\d{0,2}$/.test(normalized)) {
              onChangeAmount(normalized);
            }
          }}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={tokens.mutedForeground}
          accessibilityLabel="Transaction Amount in Rupees"
          style={[
            styles.heroInput,
            { color: amountColor, borderBottomColor: tokens.foreground },
          ]}
        />
      </View>
    </Pressable>
  );
}

export interface TxMerchantAndCategoryRowProps {
  type: FinanceTransactionType;
  title: string;
  onTitleChange: (val: string) => void;
  isCategorySplitEnabled: boolean;
  selectedCategory?: FinanceCategory;
  onOpenCategorySheet: () => void;
}

export function TxMerchantAndCategoryRow({
  type,
  title,
  onTitleChange,
  isCategorySplitEnabled,
  selectedCategory,
  onOpenCategorySheet,
}: TxMerchantAndCategoryRowProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const catColor = selectedCategory?.color || '#64748b';

  return (
    <View style={styles.merchantRow}>
      <View style={[styles.field, isCategorySplitEnabled ? styles.flexFull : styles.merchantCol]}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          Merchant or Description
        </Text>
        <TextInput
          value={title}
          onChangeText={onTitleChange}
          placeholder={type === 'investment' ? 'e.g. Nifty 50 Index SIP' : 'e.g. Swiggy, Uber, Grocery'}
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

      {!isCategorySplitEnabled ? (
        <View style={[styles.field, styles.categoryCol]}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Category</Text>
          <Pressable
            onPress={onOpenCategorySheet}
            accessibilityRole="button"
            accessibilityLabel={`Category: ${selectedCategory?.name || 'Select'}`}
            style={[
              styles.categoryBtn,
              {
                backgroundColor: tokens.cardElevated,
                borderColor: tokens.border,
              },
            ]}
          >
            <View style={styles.categoryLeft}>
              <View
                style={[
                  styles.categoryBadge,
                  {
                    borderColor: `${catColor}85`,
                    backgroundColor: `${catColor}18`,
                  },
                ]}
              >
                <CategoryIcon name={selectedCategory?.icon} size={13} color={catColor} />
              </View>
              <Text
                style={[styles.categoryName, { color: tokens.foreground }]}
                numberOfLines={1}
              >
                {selectedCategory?.name || 'Select'}
              </Text>
            </View>
            <ChevronDown size={15} color={tokens.mutedForeground} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export interface TxTransferFieldsProps {
  activeAccounts: FinanceAccount[];
  sourceAccountId: string;
  toAccountId: string;
  onSelectToAccount: (id: string) => void;
  title: string;
  onChangeTitle: (val: string) => void;
}

export function TxTransferFields({
  activeAccounts,
  sourceAccountId,
  toAccountId,
  onSelectToAccount,
  title,
  onChangeTitle,
}: TxTransferFieldsProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const destinations = activeAccounts.filter((a) => a.id !== sourceAccountId);

  return (
    <View style={styles.transferWrap}>
      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>To Account</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.transferRow}
        >
          {destinations.map((acc) => {
            const active = toAccountId === acc.id;
            return (
              <Pressable
                key={acc.id}
                onPress={() => onSelectToAccount(acc.id)}
                style={[
                  styles.transferChip,
                  {
                    backgroundColor: active ? tokens.primary : tokens.cardElevated,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.transferChipText,
                    { color: active ? tokens.primaryForeground : tokens.foreground },
                  ]}
                  numberOfLines={1}
                >
                  {acc.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <TextInput
        value={title}
        onChangeText={onChangeTitle}
        placeholder="Transfer note (optional)"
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
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  segmentTrack: {
    flex: 1,
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.lg,
    gap: 2,
  },
  segmentItem: {
    flex: 1,
    minHeight: 36,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  segmentLabel: {
    fontSize: 12,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  heroInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
  },
  currencySymbol: {
    fontSize: 28,
    fontWeight: '700',
  },
  heroInput: {
    minWidth: 140,
    maxWidth: 260,
    flex: 1,
    textAlign: 'center',
    fontSize: 38,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
    borderBottomWidth: 1.5,
  },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  flexFull: {
    flex: 1,
  },
  merchantCol: {
    flex: 1.35,
  },
  categoryCol: {
    flex: 1,
  },
  field: {
    gap: 5,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    fontSize: 13,
  },
  categoryBtn: {
    height: 44,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  categoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  categoryBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryName: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  transferWrap: {
    gap: SPACING.sm,
  },
  transferRow: {
    gap: SPACING.xs + 2,
  },
  transferChip: {
    minHeight: 38,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transferChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
