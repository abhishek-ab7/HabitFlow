import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2, Users } from 'lucide-react-native';
import {
  analyzeFriendSplitRows,
  distributeEqualFriendShares,
  generateUuid,
  getIstIsoDate,
  type FinanceTransaction,
  type FinanceTransactionType,
  type FriendSplitRow,
} from '@habitflow/core';
import { useFinanceStore } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';
import { FriendSplitPanel } from './FriendSplitPanel';
import { NlpQuickParseBar, type ParsedExpenseApplyPayload } from './NlpQuickParseBar';

const TX_TYPES: Array<{ value: FinanceTransactionType; label: string }> = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'investment', label: 'Investment' },
  { value: 'transfer', label: 'Transfer' },
];

export interface AddTransactionSheetProps {
  visible: boolean;
  onClose: () => void;
  editingTransaction?: FinanceTransaction | null;
  defaultType?: FinanceTransactionType;
}

export function AddTransactionSheet({
  visible,
  onClose,
  editingTransaction,
  defaultType = 'expense',
}: AddTransactionSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const createTransaction = useFinanceStore((s) => s.createTransaction);
  const splitTransactionWithFriend = useFinanceStore((s) => s.splitTransactionWithFriend);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );
  const activeCategories = useMemo(
    () => categories.filter((c) => !c.archived && !c.deletedAt),
    [categories]
  );
  const activeDebts = useMemo(
    () => debtRecords.filter((d) => d.status === 'active' && !d.deletedAt),
    [debtRecords]
  );

  const [amount, setAmount] = useState('');
  const [type, setType] = useState<FinanceTransactionType>('expense');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(getIstIsoDate());
  const [notes, setNotes] = useState('');
  const [isSplitEnabled, setIsSplitEnabled] = useState(false);
  const [friendSplitRows, setFriendSplitRows] = useState<FriendSplitRow[]>([]);
  const [friendSplitIncludeMe, setFriendSplitIncludeMe] = useState(true);
  const [friendSplitAutoEqual, setFriendSplitAutoEqual] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const numericAmount = useMemo(() => {
    const parsed = Number.parseFloat(amount);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amount]);

  useEffect(() => {
    if (!visible) return;
    setIsSplitEnabled(false);
    setFriendSplitRows([]);
    setFriendSplitIncludeMe(true);
    setFriendSplitAutoEqual(true);
    if (editingTransaction) {
      setAmount(String(editingTransaction.amount));
      setType(editingTransaction.type);
      setTitle(editingTransaction.title);
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId ?? '');
      setDate(editingTransaction.date);
      setNotes(editingTransaction.notes ?? '');
      return;
    }

    const defaultAcc =
      activeAccounts.find((a) => a.isDefault)?.id ?? activeAccounts[0]?.id ?? '';
    const defaultCat = activeCategories[0]?.id ?? '';
    setAmount('');
    setType(defaultType);
    setTitle('');
    setCategoryId(defaultCat);
    setAccountId(defaultAcc);
    setToAccountId('');
    setDate(getIstIsoDate());
    setNotes('');
  }, [visible, editingTransaction, defaultType, activeAccounts, activeCategories]);

  useEffect(() => {
    if (!isSplitEnabled || !friendSplitAutoEqual || friendSplitRows.length === 0) return;
    const expected = distributeEqualFriendShares(
      numericAmount,
      friendSplitRows.length,
      friendSplitIncludeMe
    );
    const hasMismatch = friendSplitRows.some((r, idx) => {
      const targetStr = numericAmount > 0 ? String(expected[idx]) : '';
      return r.amountStr !== targetStr;
    });
    if (!hasMismatch) return;
    setFriendSplitRows((prev) =>
      prev.map((r, idx) => ({
        ...r,
        amountStr: numericAmount > 0 ? String(expected[idx]) : '',
      }))
    );
  }, [numericAmount, isSplitEnabled, friendSplitAutoEqual, friendSplitIncludeMe, friendSplitRows]);

  const applyEqualSharesToRows = (rows: FriendSplitRow[], includeMe: boolean): FriendSplitRow[] => {
    if (rows.length === 0) return rows;
    if (numericAmount <= 0) return rows.map((r) => ({ ...r, amountStr: '' }));
    const shares = distributeEqualFriendShares(numericAmount, rows.length, includeMe);
    return rows.map((r, idx) => ({ ...r, amountStr: String(shares[idx]) }));
  };

  const toggleFriendSplit = () => {
    const next = !isSplitEnabled;
    setIsSplitEnabled(next);
    if (!next) {
      setFriendSplitRows([]);
      setFriendSplitAutoEqual(true);
      setFriendSplitIncludeMe(true);
      return;
    }
    setFriendSplitAutoEqual(true);
    setFriendSplitIncludeMe(true);
    setFriendSplitRows(
      applyEqualSharesToRows([{ id: generateUuid(), friendName: '', amountStr: '' }], true)
    );
  };

  const addFriendSplitRow = (prefillName = '') => {
    setFriendSplitRows((prev) => {
      const cleanPrefill = prefillName.trim();
      const emptyIdx = cleanPrefill ? prev.findIndex((r) => !r.friendName.trim()) : -1;
      if (cleanPrefill && emptyIdx >= 0) {
        const updated = prev.map((r, i) =>
          i === emptyIdx ? { ...r, friendName: cleanPrefill } : r
        );
        return friendSplitAutoEqual ? applyEqualSharesToRows(updated, friendSplitIncludeMe) : updated;
      }
      const nextRows = [...prev, { id: generateUuid(), friendName: cleanPrefill, amountStr: '' }];
      return friendSplitAutoEqual ? applyEqualSharesToRows(nextRows, friendSplitIncludeMe) : nextRows;
    });
  };

  const updateFriendSplitName = (id: string, name: string) => {
    setFriendSplitRows((prev) => prev.map((r) => (r.id === id ? { ...r, friendName: name } : r)));
  };

  const updateFriendSplitAmount = (id: string, val: string) => {
    setFriendSplitAutoEqual(false);
    setFriendSplitRows((prev) => prev.map((r) => (r.id === id ? { ...r, amountStr: val } : r)));
  };

  const removeFriendSplitRow = (id: string) => {
    setFriendSplitRows((prev) => {
      if (prev.length <= 1) {
        const cleared = [{ id: prev[0]?.id || generateUuid(), friendName: '', amountStr: '' }];
        return friendSplitAutoEqual ? applyEqualSharesToRows(cleared, friendSplitIncludeMe) : cleared;
      }
      const filtered = prev.filter((r) => r.id !== id);
      return friendSplitAutoEqual ? applyEqualSharesToRows(filtered, friendSplitIncludeMe) : filtered;
    });
  };

  const distributeFriendSplitsEqually = () => {
    setFriendSplitAutoEqual(true);
    setFriendSplitRows((prev) => applyEqualSharesToRows(prev, friendSplitIncludeMe));
  };

  const toggleFriendSplitIncludeMe = () => {
    const nextInclude = !friendSplitIncludeMe;
    setFriendSplitIncludeMe(nextInclude);
    setFriendSplitAutoEqual(true);
    setFriendSplitRows((prev) => applyEqualSharesToRows(prev, nextInclude));
  };

  const handleApplyParsed = (payload: ParsedExpenseApplyPayload) => {
    if (payload.amount) setAmount(payload.amount);
    if (payload.title) setTitle(payload.title);
    if (payload.type) {
      setType(payload.type);
      if (payload.type !== 'expense') {
        setIsSplitEnabled(false);
        setFriendSplitRows([]);
      }
    }
    if (payload.date) setDate(payload.date);
    if (payload.categoryId) setCategoryId(payload.categoryId);
    if (payload.accountId) setAccountId(payload.accountId);
  };

  const handleSave = async () => {
    const numericAmount = Number.parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !title.trim()) return;

    const resolvedAccountId = accountId || activeAccounts[0]?.id || 'default';
    const resolvedCategoryId = categoryId || activeCategories[0]?.id || 'other';
    const resolvedDate = date.trim() || getIstIsoDate();
    const isSplitFlow = !editingTransaction && type === 'expense' && isSplitEnabled;

    if (isSplitFlow) {
      const analysis = analyzeFriendSplitRows(friendSplitRows, numericAmount);
      if (!analysis.isValidToSubmit) {
        Alert.alert('Check Friend Split', analysis.validationError || 'Please review split amounts.');
        return;
      }
      setIsSaving(true);
      try {
        await splitTransactionWithFriend({
          txData: {
            title: title.trim(),
            amount: numericAmount,
            type: 'expense',
            categoryId: resolvedCategoryId,
            accountId: resolvedAccountId,
            date: resolvedDate,
            notes: notes.trim() || undefined,
          },
          splits: analysis.validEntries,
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        onClose();
      } catch (err) {
        Alert.alert('Split Error', err instanceof Error ? err.message : 'Failed to split expense');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          title: title.trim(),
          amount: numericAmount,
          type,
          categoryId: resolvedCategoryId,
          accountId: resolvedAccountId,
          toAccountId: type === 'transfer' && toAccountId ? toAccountId : undefined,
          date: resolvedDate,
          monthKey: resolvedDate.slice(0, 7),
          notes: notes.trim() || undefined,
        });
      } else {
        await createTransaction({
          title: title.trim(),
          amount: numericAmount,
          type,
          categoryId: resolvedCategoryId,
          accountId: resolvedAccountId,
          toAccountId: type === 'transfer' && toAccountId ? toAccountId : undefined,
          date: resolvedDate,
          notes: notes.trim() || undefined,
        });
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (!editingTransaction) return;
    Alert.alert('Delete Transaction', `Remove "${editingTransaction.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteTransaction(editingTransaction.id).then(() => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
              () => undefined
            );
            onClose();
          });
        },
      },
    ]);
  };

  const splitAnalysis = useMemo(
    () => analyzeFriendSplitRows(friendSplitRows, numericAmount),
    [friendSplitRows, numericAmount]
  );
  const isNewExpense = !editingTransaction && type === 'expense';
  const canSave =
    numericAmount > 0 &&
    title.trim().length > 0 &&
    (!isNewExpense || !isSplitEnabled || splitAnalysis.isValidToSubmit);
  const namedSplitCount = friendSplitRows.filter((r) => r.friendName.trim()).length;
  const submitLabel = editingTransaction
    ? 'Save Changes'
    : isNewExpense && isSplitEnabled && namedSplitCount > 1
      ? `Save & Split (${namedSplitCount} Friends)`
      : isNewExpense && isSplitEnabled && namedSplitCount === 1
        ? 'Save & Split with Friend'
        : 'Add Transaction';
  const selectedCategory = activeCategories.find((c) => c.id === categoryId) || activeCategories[0];
  const selectedAccount = activeAccounts.find((a) => a.id === accountId) || activeAccounts[0];
  const inputThemeStyle = {
    backgroundColor: tokens.cardElevated,
    borderColor: tokens.border,
    color: tokens.foreground,
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
      subtitle="Fast ₹ entry with 1-tap AI quick parse"
      footer={
        <View style={styles.footerRow}>
          {editingTransaction ? (
            <Button
              label="Delete"
              variant="destructive"
              leftIcon={<Trash2 size={15} color="#ffffff" />}
              onPress={handleDelete}
            />
          ) : null}
          <View style={styles.flex}>
            <Button
              label={submitLabel}
              onPress={() => void handleSave()}
              loading={isSaving}
              disabled={!canSave}
              fullWidth
            />
          </View>
        </View>
      }
    >
      {!editingTransaction ? (
        <NlpQuickParseBar
          activeCategories={activeCategories}
          activeAccounts={activeAccounts}
          commitments={commitments}
          debtRecords={debtRecords}
          onApplyParsed={handleApplyParsed}
        />
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Amount (₹)</Text>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.amountInput, inputThemeStyle]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Type</Text>
        <View style={styles.chipWrap}>
          {TX_TYPES.map((t) => (
            <Chip
              key={t.value}
              label={t.label}
              selected={type === t.value}
              onPress={() => {
                setType(t.value);
                if (t.value !== 'expense') {
                  setIsSplitEnabled(false);
                  setFriendSplitRows([]);
                }
              }}
            />
          ))}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Title / Merchant</Text>
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Swiggy, Uber, Salary, Rent..."
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, inputThemeStyle]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Category</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {activeCategories.map((cat) => (
            <Chip
              key={cat.id}
              label={cat.name}
              selected={categoryId === cat.id}
              onPress={() => setCategoryId(cat.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Account</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {activeAccounts.map((acc) => (
            <Chip
              key={acc.id}
              label={acc.name}
              selected={accountId === acc.id}
              onPress={() => setAccountId(acc.id)}
            />
          ))}
        </ScrollView>
      </View>

      {type === 'transfer' ? (
        <View style={styles.field}>
          <Text style={[styles.label, { color: tokens.mutedForeground }]}>To Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {activeAccounts
              .filter((a) => a.id !== accountId)
              .map((acc) => (
                <Chip
                  key={acc.id}
                  label={acc.name}
                  selected={toAccountId === acc.id}
                  onPress={() => setToAccountId(acc.id)}
                />
              ))}
          </ScrollView>
        </View>
      ) : null}

      {isNewExpense ? (
        <View style={styles.field}>
          <Chip
            label="Friend Split"
            icon={
              <Users
                size={14}
                color={isSplitEnabled ? tokens.primaryForeground : tokens.foreground}
              />
            }
            selected={isSplitEnabled}
            onPress={toggleFriendSplit}
          />
          {isSplitEnabled ? (
            <FriendSplitPanel
              friendSplitRows={friendSplitRows}
              friendSplitIncludeMe={friendSplitIncludeMe}
              onAddFriendRow={addFriendSplitRow}
              onUpdateFriendName={updateFriendSplitName}
              onUpdateFriendAmount={updateFriendSplitAmount}
              onRemoveFriendRow={removeFriendSplitRow}
              onDistributeEqually={distributeFriendSplitsEqually}
              onToggleIncludeMe={toggleFriendSplitIncludeMe}
              activeDebts={activeDebts}
              numericAmount={numericAmount}
              categoryName={selectedCategory?.name || 'Category'}
              isCreditCard={selectedAccount?.type === 'credit_card'}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Date (YYYY-MM-DD)</Text>
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="2026-01-15"
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, inputThemeStyle]}
        />
      </View>

      <View style={styles.field}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="UPI ref, split note, remarks..."
          placeholderTextColor={tokens.mutedForeground}
          style={[styles.input, inputThemeStyle]}
        />
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  amountInput: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 54,
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  input: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 44,
    fontSize: 14,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.xs + 2 },
  chipRow: { gap: SPACING.xs + 2 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
