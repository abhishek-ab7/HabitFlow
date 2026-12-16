import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  type RefreshControlProps,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ReceiptText, Search, SlidersHorizontal, Trash2, X } from 'lucide-react-native';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionType,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, EmptyState, ModalSheet } from '../ui';
import { ActivityTxRow } from './ActivityTxRow';

type TypeFilter = 'all' | FinanceTransactionType;

const TYPE_FILTERS: Array<{ id: TypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'investment', label: 'Invest' },
  { id: 'transfer', label: 'Transfer' },
];

export interface FinanceActivityTabProps {
  selectedMonthKey: string;
  transactions: FinanceTransaction[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
  reviewFilterSignal?: number;
  onSelectTransaction: (tx: FinanceTransaction) => void;
  onAddTransaction: () => void;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  bottomPadding?: number;
}

export function FinanceActivityTab({
  selectedMonthKey,
  transactions,
  categories,
  accounts,
  reviewFilterSignal = 0,
  onSelectTransaction,
  onAddTransaction,
  refreshControl,
  bottomPadding = 96,
}: FinanceActivityTabProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [onlyNeedsReview, setOnlyNeedsReview] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (reviewFilterSignal > 0) {
      setOnlyNeedsReview(true);
    }
  }, [reviewFilterSignal]);

  const bulkMode = selectedIds.length > 0;
  const secondaryFilterCount = (accountFilter !== 'all' ? 1 : 0) + (onlyNeedsReview ? 1 : 0);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDelete = () => {
    Alert.alert('Delete Selected', `Delete ${selectedIds.length} transaction(s)?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void Promise.all(selectedIds.map((id) => deleteTransaction(id))).then(() =>
            setSelectedIds([])
          );
        },
      },
    ]);
  };

  const handleBulkApprove = () => {
    void Promise.all(selectedIds.map((id) => updateTransaction(id, { needsReview: false }))).then(
      () => setSelectedIds([])
    );
  };

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (tx.deletedAt) return false;
        if (tx.monthKey !== selectedMonthKey) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (onlyNeedsReview && !tx.needsReview) return false;
        if (
          accountFilter !== 'all' &&
          tx.accountId !== accountFilter &&
          tx.toAccountId !== accountFilter
        ) {
          return false;
        }
        if (!q) return true;
        const catName = (categoryMap.get(tx.categoryId) ?? '').toLowerCase();
        return (
          tx.title.toLowerCase().includes(q) ||
          (tx.merchantName ?? '').toLowerCase().includes(q) ||
          (tx.notes ?? '').toLowerCase().includes(q) ||
          catName.includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [
    transactions,
    selectedMonthKey,
    typeFilter,
    onlyNeedsReview,
    accountFilter,
    searchQuery,
    categoryMap,
  ]);

  const resetSecondaryFilters = () => {
    setAccountFilter('all');
    setOnlyNeedsReview(false);
  };

  const listHeader = (
    <View style={styles.filtersWrap}>
      <View style={styles.searchRow}>
        <View
          style={[
            styles.searchBar,
            { backgroundColor: tokens.card, borderColor: tokens.border },
          ]}
        >
          <Search size={15} color={tokens.mutedForeground} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search merchant, title, category..."
            placeholderTextColor={tokens.mutedForeground}
            style={[styles.searchInput, { color: tokens.foreground }]}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <X size={15} color={tokens.mutedForeground} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => setFiltersOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Activity filters"
          style={[
            styles.filterBtn,
            {
              backgroundColor: secondaryFilterCount > 0 ? `${tokens.primary}14` : tokens.card,
              borderColor: secondaryFilterCount > 0 ? tokens.primary : tokens.border,
            },
          ]}
        >
          <SlidersHorizontal
            size={15}
            color={secondaryFilterCount > 0 ? tokens.primary : tokens.foreground}
          />
          {secondaryFilterCount > 0 ? (
            <View style={[styles.filterBadge, { backgroundColor: tokens.primary }]}>
              <Text style={[styles.filterBadgeText, { color: tokens.primaryForeground }]}>
                {secondaryFilterCount}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {TYPE_FILTERS.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            selected={typeFilter === f.id}
            onPress={() => setTypeFilter(f.id)}
          />
        ))}
      </ScrollView>

      {secondaryFilterCount > 0 ? (
        <View style={styles.activeChipsRow}>
          {accountFilter !== 'all' ? (
            <Pressable
              onPress={() => setAccountFilter('all')}
              style={[styles.activePill, { backgroundColor: tokens.muted }]}
            >
              <Text style={[styles.activePillText, { color: tokens.foreground }]}>
                {accountMap.get(accountFilter) ?? 'Account'}
              </Text>
              <X size={12} color={tokens.mutedForeground} />
            </Pressable>
          ) : null}
          {onlyNeedsReview ? (
            <Pressable
              onPress={() => setOnlyNeedsReview(false)}
              style={[styles.activePill, { backgroundColor: `${tokens.warning}20` }]}
            >
              <Text style={[styles.activePillText, { color: tokens.warning }]}>Needs Review</Text>
              <X size={12} color={tokens.warning} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Text style={[styles.countLabel, { color: tokens.mutedForeground }]}>
        {filteredTransactions.length} {filteredTransactions.length === 1 ? 'entry' : 'entries'} · Hold to select
      </Text>

      {bulkMode ? (
        <View style={[styles.bulkBar, { backgroundColor: tokens.card, borderColor: tokens.primary }]}>
          <Text style={[styles.bulkCount, { color: tokens.foreground }]}>
            {selectedIds.length} selected
          </Text>
          <View style={styles.bulkActions}>
            <Button label="Approve" size="sm" variant="secondary" onPress={handleBulkApprove} />
            <Button
              label="Delete"
              size="sm"
              variant="secondary"
              leftIcon={<Trash2 size={13} color={tokens.destructive} />}
              onPress={handleBulkDelete}
            />
            <Pressable onPress={() => setSelectedIds([])} hitSlop={8}>
              <X size={16} color={tokens.mutedForeground} />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.flex}>
      <FlashList
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        refreshControl={refreshControl}
        contentContainerStyle={{
          paddingHorizontal: SPACING.pagePadding,
          paddingBottom: bottomPadding,
        }}
        ListEmptyComponent={
          <EmptyState
            icon={<ReceiptText size={26} color={tokens.primary} />}
            title="No transactions found"
            subtitle={
              searchQuery || typeFilter !== 'all' || secondaryFilterCount > 0
                ? 'Try clearing your search or filters.'
                : `No entries recorded for ${selectedMonthKey} yet.`
            }
            ctaLabel="+ Add Transaction"
            onCtaPress={onAddTransaction}
          />
        }
        renderItem={({ item }) => (
          <ActivityTxRow
            item={item}
            categoryLabel={categoryMap.get(item.categoryId) ?? 'Other'}
            accountLabel={accountMap.get(item.accountId) ?? 'Account'}
            bulkMode={bulkMode}
            isSelected={selectedIds.includes(item.id)}
            onPress={() => (bulkMode ? toggleSelect(item.id) : onSelectTransaction(item))}
            onLongPress={() => toggleSelect(item.id)}
            onApprove={() => void updateTransaction(item.id, { needsReview: false })}
          />
        )}
      />

      <ModalSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter Activity"
        footer={
          <View style={styles.sheetFooter}>
            <Button label="Reset" variant="ghost" size="sm" onPress={resetSecondaryFilters} />
            <Button label="Done" variant="primary" size="sm" onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <View style={styles.sheetBody}>
          <Pressable
            onPress={() => setOnlyNeedsReview((v) => !v)}
            style={[
              styles.reviewToggleRow,
              {
                borderColor: onlyNeedsReview ? tokens.primary : tokens.border,
                backgroundColor: onlyNeedsReview ? `${tokens.primary}10` : tokens.card,
              },
            ]}
          >
            <Text style={[styles.sheetLabel, { color: tokens.foreground }]}>
              Only entries needing review
            </Text>
            <View
              style={[
                styles.switchTrack,
                { backgroundColor: onlyNeedsReview ? tokens.primary : tokens.muted },
              ]}
            >
              <View
                style={[
                  styles.switchThumb,
                  {
                    backgroundColor: tokens.background,
                    transform: [{ translateX: onlyNeedsReview ? 16 : 0 }],
                  },
                ]}
              />
            </View>
          </Pressable>

          <View style={styles.accountFilterGroup}>
            <Text style={[styles.sheetSectionTitle, { color: tokens.mutedForeground }]}>
              Account
            </Text>
            <View style={styles.accountChipsWrap}>
              <Chip
                label="All Accounts"
                selected={accountFilter === 'all'}
                onPress={() => setAccountFilter('all')}
              />
              {activeAccounts.map((acc) => (
                <Chip
                  key={acc.id}
                  label={acc.name}
                  selected={accountFilter === acc.id}
                  onPress={() => setAccountFilter(acc.id)}
                />
              ))}
            </View>
          </View>
        </View>
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filtersWrap: { gap: SPACING.xs + 2, marginBottom: SPACING.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs + 2 },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.md,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterBtn: {
    height: 40,
    minWidth: 40,
    paddingHorizontal: 10,
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  filterBadge: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: { fontSize: 10, fontWeight: '700' },
  chipRow: { gap: SPACING.xs + 2, paddingVertical: 2 },
  activeChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  activePillText: { fontSize: 12, fontWeight: '600' },
  countLabel: { fontSize: 12, fontWeight: '500' },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bulkCount: { fontSize: 13, fontWeight: '700' },
  bulkActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetBody: { gap: SPACING.md },
  reviewToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: RADII.lg,
    borderWidth: 1,
  },
  sheetLabel: { fontSize: 14, fontWeight: '600' },
  switchTrack: {
    width: 38,
    height: 22,
    borderRadius: 11,
    padding: 2,
  },
  switchThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  accountFilterGroup: { gap: SPACING.xs + 2 },
  sheetSectionTitle: { fontSize: 12, fontWeight: '600' },
  accountChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs + 2 },
});
