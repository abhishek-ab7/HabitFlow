import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CreditCard, Star, Tag, X } from 'lucide-react-native';
import {
  formatShortDate,
  getCycleWindowForMonth,
  getIstIsoDate,
  resolveTransactionCycle,
  type FinanceAccount,
  type FinanceTransactionType,
} from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';

export interface TxAccountSelectorProps {
  type: FinanceTransactionType;
  accountId: string;
  onSelectAccount: (id: string) => void;
  activeAccounts: FinanceAccount[];
  date: string;
  onSetDefaultAccount: (acc: FinanceAccount) => void;
}

function CreditCardCycleNotice({
  selectedAcc,
  date,
}: {
  selectedAcc?: FinanceAccount;
  date: string;
}): React.JSX.Element | null {
  const { tokens } = useAppTheme();
  if (selectedAcc?.type !== 'credit_card') return null;

  const bDay = selectedAcc.billingDay ?? selectedAcc.statementDay ?? 1;
  const dDay = selectedAcc.dueDay ?? 20;
  const txDate = date.trim() || getIstIsoDate();
  const cycleKey = resolveTransactionCycle(txDate, bDay, dDay);
  const [y, m] = cycleKey.split('-').map(Number);
  const cycleWin = getCycleWindowForMonth(bDay, dDay, y, m - 1, selectedAcc.gracePeriodDays);

  return (
    <View
      style={[
        styles.cycleBanner,
        {
          backgroundColor: `${tokens.primary}14`,
          borderColor: `${tokens.primary}38`,
        },
      ]}
    >
      <CreditCard size={14} color={tokens.primary} />
      <Text style={[styles.cycleText, { color: tokens.mutedForeground }]}>
        Bill Cycle:{' '}
        <Text style={[styles.cycleBold, { color: tokens.foreground }]}>
          {formatShortDate(cycleWin.periodEnd)}
        </Text>
        {' · Due on '}
        <Text style={[styles.cycleBold, { color: tokens.warning }]}>
          {formatShortDate(cycleWin.dueDate)}
        </Text>
      </Text>
    </View>
  );
}

export function TxAccountSelector({
  type,
  accountId,
  onSelectAccount,
  activeAccounts,
  date,
  onSetDefaultAccount,
}: TxAccountSelectorProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const selectedAcc = activeAccounts.find((a) => a.id === accountId);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          {type === 'transfer' ? 'From Account' : 'Paid via'}
        </Text>
        {type !== 'transfer' && selectedAcc ? (
          selectedAcc.isDefault ? (
            <View style={styles.defaultBadge}>
              <Star size={12} color={tokens.primary} fill={tokens.primary} />
              <Text style={[styles.defaultBadgeText, { color: tokens.primary }]}>
                Default payment method
              </Text>
            </View>
          ) : (
            <Pressable
              onPress={() => onSetDefaultAccount(selectedAcc)}
              hitSlop={6}
              accessibilityRole="button"
              style={styles.defaultBadge}
            >
              <Star size={12} color={tokens.primary} />
              <Text style={[styles.defaultActionText, { color: tokens.primary }]}>
                Set {selectedAcc.name} as default
              </Text>
            </Pressable>
          )
        ) : null}
      </View>

      <View style={styles.accountGrid}>
        {activeAccounts.map((acc) => {
          const isSelected = accountId === acc.id;
          return (
            <View key={acc.id} style={styles.accountCell}>
              <Pressable
                onPress={() => onSelectAccount(acc.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.accountBtn,
                  {
                    backgroundColor: isSelected ? tokens.foreground : tokens.cardElevated,
                    borderColor: isSelected ? tokens.foreground : tokens.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.accountName,
                    { color: isSelected ? tokens.background : tokens.foreground },
                  ]}
                  numberOfLines={1}
                >
                  {acc.name}
                </Text>
                {acc.isDefault ? (
                  <Star
                    size={12}
                    color={isSelected ? tokens.background : tokens.primary}
                    fill={isSelected ? tokens.background : tokens.primary}
                  />
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>

      <CreditCardCycleNotice selectedAcc={selectedAcc} date={date} />
    </View>
  );
}

export interface TxTagsPickerProps {
  tags: string[];
  tagInput: string;
  onChangeTagInput: (val: string) => void;
  suggestedTags: string[];
  onAddTag: (raw: string) => void;
  onRemoveTag: (tag: string) => void;
}

export function TxTagsPicker({
  tags,
  tagInput,
  onChangeTagInput,
  suggestedTags,
  onAddTag,
  onRemoveTag,
}: TxTagsPickerProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const visibleSuggestions = suggestedTags.filter((t) => !tags.includes(t)).slice(0, 5);

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <View style={styles.tagTitleRow}>
          <Tag size={12} color={tokens.mutedForeground} />
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>Tags</Text>
        </View>
        {tags.length > 0 ? (
          <Text style={[styles.tagCount, { color: tokens.mutedForeground }]}>
            {tags.length} added
          </Text>
        ) : null}
      </View>

      <View style={styles.tagWrap}>
        {tags.map((tag) => (
          <Pressable
            key={tag}
            onPress={() => onRemoveTag(tag)}
            accessibilityRole="button"
            accessibilityLabel={`Remove tag ${tag}`}
            style={[
              styles.activeTagChip,
              {
                backgroundColor: `${tokens.primary}1A`,
                borderColor: `${tokens.primary}40`,
              },
            ]}
          >
            <Text style={[styles.activeTagText, { color: tokens.primary }]}>#{tag}</Text>
            <X size={12} color={tokens.primary} />
          </Pressable>
        ))}

        <View style={styles.tagInputGroup}>
          <TextInput
            value={tagInput}
            onChangeText={(val) => {
              if (val.endsWith(',')) {
                onAddTag(val.slice(0, -1));
              } else {
                onChangeTagInput(val);
              }
            }}
            onSubmitEditing={() => onAddTag(tagInput)}
            returnKeyType="done"
            placeholder="+ Add tag"
            placeholderTextColor={tokens.mutedForeground}
            accessibilityLabel="Add tag"
            style={[
              styles.tagInput,
              {
                backgroundColor: tokens.cardElevated,
                borderColor: tokens.border,
                color: tokens.foreground,
              },
            ]}
          />
          {tagInput.trim() ? (
            <Pressable
              onPress={() => onAddTag(tagInput)}
              style={[styles.tagAddBtn, { backgroundColor: tokens.muted }]}
            >
              <Text style={[styles.tagAddBtnText, { color: tokens.foreground }]}>Add</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {visibleSuggestions.length > 0 ? (
        <View style={styles.tagWrap}>
          {visibleSuggestions.map((sugg) => (
            <Pressable
              key={sugg}
              onPress={() => onAddTag(sugg)}
              style={[
                styles.suggChip,
                {
                  backgroundColor: tokens.muted,
                  borderColor: tokens.border,
                },
              ]}
            >
              <Text style={[styles.suggChipText, { color: tokens.mutedForeground }]}>
                +{sugg}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 7,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  defaultBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  defaultActionText: {
    fontSize: 11,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  accountGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  accountCell: {
    width: '50%',
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  accountBtn: {
    minHeight: 42,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  accountName: {
    fontSize: 13,
    fontWeight: '600',
  },
  cycleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cycleText: {
    fontSize: 12,
    flex: 1,
  },
  cycleBold: {
    fontWeight: '700',
  },
  tagTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tagCount: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  activeTagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: RADII.full,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  tagInputGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tagInput: {
    height: 30,
    minWidth: 94,
    paddingHorizontal: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    fontSize: 12,
  },
  tagAddBtn: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagAddBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  suggChip: {
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  suggChipText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
