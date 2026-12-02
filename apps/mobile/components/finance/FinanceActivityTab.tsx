import React, { useMemo, useState } from 'react';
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
import { ReceiptText, Search, Trash2, X } from 'lucide-react-native';
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceTransaction,
  FinanceTransactionType,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, EmptyState } from '../ui';
import { ActivityTxRow } from './ActivityTxRow';

type TypeFilter = 'all' | FinanceTransactionType;

const TYPE_FILTERS: Array<{ id: TypeFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Expense' },
  { id: 'income', label: 'Income' },
  { id: 'investment', label: 'Investment' },
  { id: 'transfer', label: 'Transfer' },
];

export interface FinanceActivityTabProps {
  selectedMonthKey: string;
  transactions: FinanceTransaction[];
  categories: FinanceCategory[];
  accounts: FinanceAccount[];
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const bulkMode = selectedIds.length > 0;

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
  }, [transactions, selectedMonthKey, typeFilter, accountFilter, searchQuery, categoryMap]);

  const listHeader = (
    <View style={styles.filtersWrap}>
      <View
        style={[
          styles.searchBar,
          { backgroundColor: tokens.card, borderColor: tokens.border },
        ]}
      >
        <Search size={16} color={tokens.mutedForeground} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search merchant, title, category..."
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.searchInput, { color: tokens.foreground }]}
        />
        {searchQuery.length > 0 ? (
          <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
            <X size={16} color={tokens.mutedForeground} />
          </Pressable>
        ) : null}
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

      {activeAccounts.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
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
        </ScrollView>
      ) : null}

      <Text style={[styles.countLabel, { color: tokens.mutedForeground }]}>
        {filteredTransactions.length} transaction{filteredTransactions.length === 1 ? '' : 's'} · Tap to edit · Hold to select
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
              searchQuery || typeFilter !== 'all' || accountFilter !== 'all'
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
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filtersWrap: { gap: SPACING.sm, marginBottom: SPACING.sm },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 14 },
  chipRow: { gap: SPACING.xs + 2, paddingVertical: 2 },
  countLabel: { fontSize: 12, fontWeight: '600' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: RADII.xl,
    borderWidth: 1,
    marginBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  txInfo: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  txTitle: { fontSize: 14, fontWeight: '700', flexShrink: 1 },
  reviewPill: {
    borderRadius: RADII.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  reviewText: { fontSize: 10, fontWeight: '800', color: '#09090B' },
  txMeta: { fontSize: 12 },
  txAmount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  bulkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: RADII.lg,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bulkCount: { fontSize: 13, fontWeight: '800' },
  bulkActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
