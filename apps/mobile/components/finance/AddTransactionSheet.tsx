import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import {
  analyzeFriendSplitRows,
  classifyCategoryBridgeKind,
  estimateDietBridgePreview,
  findMatchingSupplementId,
  getIstIsoDate,
  isFitnessModuleEnabled,
  type CommitmentContributionType,
  type FinanceAccount,
  type FinanceTransaction,
  type FinanceTransactionType,
} from '@habitflow/core';
import {
  useFinanceStore,
  useFitnessStore,
  useFriendSplitDraft,
  useUserSettingsStore,
} from '@habitflow/controllers';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { SmsImportSheet } from '../sms-capture/SmsImportSheet';
import { Button, ModalSheet } from '../ui';
import { CategoryPickerSheet } from './CategoryPickerSheet';
import { formatInr } from './finance-format';
import { TxAccountSelector, TxTagsPicker } from './transaction-modal/TxAccountAndTagsSection';
import {
  TxHeroAmountInput,
  TxMerchantAndCategoryRow,
  TxModalHeader,
  TxTransferFields,
} from './transaction-modal/TxCoreFields';
import { TxFitnessBridgePanel } from './transaction-modal/TxFitnessBridgePanel';
import { TxMoreOptionsDrawer } from './transaction-modal/TxMoreOptionsDrawer';
import {
  computeHalfSplitRows,
  computeSuggestedTags,
  executeMobileFitnessBridge,
  resolveAutoTitle,
  type SplitRow,
} from './transaction-modal/tx-modal-helpers';
import {
  TxSmartCaptureBar,
  type SmartCaptureApplyPayload,
} from './transaction-modal/TxSmartCaptureBar';
import { TxSplitAndRecurringSection } from './transaction-modal/TxSplitAndRecurringSection';

export interface AddTransactionSheetProps {
  visible: boolean;
  onClose: () => void;
  editingTransaction?: FinanceTransaction | null;
  defaultType?: FinanceTransactionType;
  defaultCommitmentId?: string | null;
  defaultDebtId?: string | null;
  onOpenSmsImport?: () => void;
}

type CategoryPickerTarget =
  | { kind: 'main' }
  | { kind: 'split'; rowId: string }
  | null;

export function AddTransactionSheet({
  visible,
  onClose,
  editingTransaction,
  defaultType = 'expense',
  defaultCommitmentId = null,
  defaultDebtId = null,
  onOpenSmsImport,
}: AddTransactionSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const createTransaction = useFinanceStore((s) => s.createTransaction);
  const addSplitTransactions = useFinanceStore((s) => s.addSplitTransactions);
  const splitTransactionWithFriend = useFinanceStore((s) => s.splitTransactionWithFriend);
  const updateTransaction = useFinanceStore((s) => s.updateTransaction);
  const deleteTransaction = useFinanceStore((s) => s.deleteTransaction);
  const createRecurringBill = useFinanceStore((s) => s.createRecurringBill);
  const setDefaultAccount = useFinanceStore((s) => s.setDefaultAccount);
  const applyCategorizationRules = useFinanceStore((s) => s.applyCategorizationRules);

  const supplementInventory = useFitnessStore((s) => s.supplementInventory);
  const loadFitness = useFitnessStore((s) => s.loadFitness);
  const userSettings = useUserSettingsStore((s) => s.settings);
  const isFitnessEnabled = isFitnessModuleEnabled(userSettings);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.archived && !a.deletedAt),
    [accounts]
  );
  const activeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.archived && !c.deletedAt)
        .sort((a, b) => a.order - b.order),
    [categories]
  );
  const activeCommitments = useMemo(
    () => commitments.filter((c) => c.isActive && !c.deletedAt),
    [commitments]
  );
  const activeDebts = useMemo(
    () => debtRecords.filter((d) => d.status === 'active' && !d.deletedAt),
    [debtRecords]
  );
  const activeSupplements = useMemo(
    () => supplementInventory.filter((s) => !s.deletedAt && s.isActive),
    [supplementInventory]
  );
  const suggestedTags = useMemo(() => computeSuggestedTags(transactions), [transactions]);

  const [type, setType] = useState<FinanceTransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(getIstIsoDate());
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [linkedCommitmentId, setLinkedCommitmentId] = useState('none');
  const [commitmentContributionType, setCommitmentContributionType] =
    useState<CommitmentContributionType>('offset_expense');
  const [linkedDebtId, setLinkedDebtId] = useState('none');
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const [isCategorySplitEnabled, setIsCategorySplitEnabled] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitRow[]>([]);
  const [isRecurringEnabled, setIsRecurringEnabled] = useState(false);
  const [recurringCadence, setRecurringCadence] = useState<'monthly' | 'quarterly' | 'yearly'>(
    'monthly'
  );
  const [recurringDueDay, setRecurringDueDay] = useState('1');

  const [alsoLogToDiet, setAlsoLogToDiet] = useState(false);
  const [dietCaloriesOverride, setDietCaloriesOverride] = useState('');
  const [dietProteinOverride, setDietProteinOverride] = useState('');
  const [restockSupplementEnabled, setRestockSupplementEnabled] = useState(false);
  const [selectedSupplementId, setSelectedSupplementId] = useState('__new__');
  const [restockServingsStr, setRestockServingsStr] = useState('30');

  const [categoryPickerTarget, setCategoryPickerTarget] = useState<CategoryPickerTarget>(null);
  const [localSmsOpen, setLocalSmsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const amountInputRef = useRef<TextInput | null>(null);
  const initializedSessionRef = useRef<string | null>(null);
  const hasManuallyPickedSupplementRef = useRef(false);

  const numericAmount = useMemo(() => {
    const parsed = Number.parseFloat(amountStr);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountStr]);

  const {
    isSplitEnabled,
    setIsSplitEnabled,
    friendSplitRows,
    friendSplitIncludeMe,
    addFriendSplitRow,
    updateFriendSplitName,
    updateFriendSplitAmount,
    removeFriendSplitRow,
    distributeFriendSplitsEqually,
    toggleFriendSplitIncludeMe,
  } = useFriendSplitDraft(numericAmount);

  useEffect(() => {
    if (visible && isFitnessEnabled && supplementInventory.length === 0) {
      void loadFitness().catch(() => undefined);
    }
  }, [visible, isFitnessEnabled, supplementInventory.length, loadFitness]);

  useEffect(() => {
    if (!visible) {
      initializedSessionRef.current = null;
      setCategoryPickerTarget(null);
      return;
    }
    const sessionKey =
      editingTransaction?.id ||
      `new:${defaultType}:${defaultCommitmentId || ''}:${defaultDebtId || ''}`;
    if (initializedSessionRef.current === sessionKey) return;
    initializedSessionRef.current = sessionKey;

    const today = getIstIsoDate();
    setIsSplitEnabled(false);
    setIsCategorySplitEnabled(false);
    setSplitRows([]);
    setIsRecurringEnabled(false);
    setRecurringCadence('monthly');
    setRecurringDueDay(String(new Date().getDate()));
    setTagInput('');
    setAlsoLogToDiet(false);
    setDietCaloriesOverride('');
    setDietProteinOverride('');
    setRestockSupplementEnabled(false);
    setSelectedSupplementId('__new__');
    setRestockServingsStr('30');
    hasManuallyPickedSupplementRef.current = false;

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountStr(String(editingTransaction.amount));
      setTitle(editingTransaction.title);
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setToAccountId(editingTransaction.toAccountId ?? '');
      setDate(editingTransaction.date);
      setNotes(editingTransaction.notes ?? '');
      setTags(editingTransaction.tags ?? []);
      setLinkedCommitmentId(editingTransaction.linkedCommitmentId || 'none');
      setCommitmentContributionType(
        editingTransaction.commitmentContributionType || 'offset_expense'
      );
      setLinkedDebtId(editingTransaction.linkedDebtId || 'none');
      setShowMoreOptions(
        Boolean(
          editingTransaction.linkedCommitmentId ||
            editingTransaction.linkedDebtId ||
            editingTransaction.notes
        )
      );
      return;
    }

    const defaultAcc =
      activeAccounts.find((a) => a.isDefault) ?? activeAccounts[0];
    const secondAcc =
      activeAccounts.find((a) => a.id !== defaultAcc?.id) ?? activeAccounts[0];
    const defaultCat = activeCategories[0];

    setType(defaultType);
    setAmountStr('');
    setTitle('');
    setCategoryId(defaultCat?.id ?? '');
    setAccountId(defaultAcc?.id ?? '');
    setToAccountId(secondAcc?.id ?? '');
    setDate(today);
    setNotes('');
    setTags([]);
    setLinkedCommitmentId(defaultCommitmentId || 'none');
    setCommitmentContributionType('offset_expense');
    setLinkedDebtId(defaultDebtId || 'none');
    setShowMoreOptions(Boolean(defaultCommitmentId || defaultDebtId));

    const timer = setTimeout(() => amountInputRef.current?.focus(), 120);
    return () => clearTimeout(timer);
  }, [
    visible,
    editingTransaction,
    defaultType,
    defaultCommitmentId,
    defaultDebtId,
    activeAccounts,
    activeCategories,
  ]);

  const isEditing = Boolean(editingTransaction);
  const selectedCategory =
    activeCategories.find((c) => c.id === categoryId) ?? activeCategories[0];
  const selectedAccount =
    activeAccounts.find((a) => a.id === accountId) ?? activeAccounts[0];
  const isNewExpense = !isEditing && type === 'expense';
  const bridgeKind =
    isFitnessEnabled && isNewExpense && !isCategorySplitEnabled
      ? classifyCategoryBridgeKind(selectedCategory)
      : 'none';
  const dietPreview = useMemo(
    () => estimateDietBridgePreview(title, numericAmount, bridgeKind === 'junk'),
    [title, numericAmount, bridgeKind]
  );

  useEffect(() => {
    if (bridgeKind === 'health_supplements' && !hasManuallyPickedSupplementRef.current) {
      setSelectedSupplementId(findMatchingSupplementId(title, supplementInventory));
    }
  }, [bridgeKind, title, supplementInventory]);

  const splitSum = useMemo(
    () => splitRows.reduce((acc, r) => acc + (Number.parseFloat(r.amountStr) || 0), 0),
    [splitRows]
  );
  const splitRemaining = Math.round((numericAmount - splitSum) * 100) / 100;

  const handleSelectType = (nextType: FinanceTransactionType) => {
    setType(nextType);
    if (nextType !== 'expense') {
      setIsCategorySplitEnabled(false);
      setSplitRows([]);
      setIsSplitEnabled(false);
      setIsRecurringEnabled(false);
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isEditing && val.trim().length >= 3) {
      const matched = applyCategorizationRules(val);
      if (matched.categoryId) setCategoryId(matched.categoryId);
      if (matched.tags?.length) {
        setTags((prev) => Array.from(new Set([...prev, ...matched.tags!])));
      }
    }
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().toLowerCase().replace(/^#/, '');
    if (!clean) return;
    if (!tags.includes(clean)) setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleApplyParsed = (payload: SmartCaptureApplyPayload) => {
    if (payload.amount) setAmountStr(payload.amount);
    if (payload.title) setTitle(payload.title);
    if (payload.type) handleSelectType(payload.type);
    if (payload.date) setDate(payload.date);
    if (payload.categoryId) setCategoryId(payload.categoryId);
    if (payload.accountId) setAccountId(payload.accountId);
    if (payload.notes) setNotes(payload.notes);
    if (payload.openMoreOptions) setShowMoreOptions(true);
    if (payload.tags?.length) {
      setTags((prev) => Array.from(new Set([...prev, ...payload.tags!])));
    }
  };

  const toggleCategorySplit = () => {
    const next = !isCategorySplitEnabled;
    setIsCategorySplitEnabled(next);
    if (!next) {
      setSplitRows([]);
      return;
    }
    setIsSplitEnabled(false);
    setSplitRows(computeHalfSplitRows({ catId: categoryId, activeCategories, numericAmount }));
  };

  const toggleFriendSplit = () => {
    const next = !isSplitEnabled;
    setIsSplitEnabled(next);
    if (next) {
      setIsCategorySplitEnabled(false);
      setSplitRows([]);
    }
  };

  const handleSetDefaultAccount = async (acc: FinanceAccount) => {
    await setDefaultAccount(acc.id);
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const maybeCreateRecurringBill = async (
    autoTitle: string,
    resolvedCategoryId: string,
    resolvedAccountId: string
  ) => {
    if (!isRecurringEnabled) return;
    const dueDay = Math.min(31, Math.max(1, Number.parseInt(recurringDueDay, 10) || 1));
    await createRecurringBill({
      name: autoTitle,
      amount: numericAmount,
      categoryId: resolvedCategoryId,
      accountId: resolvedAccountId,
      cadence: recurringCadence,
      dueDayOfMonth: dueDay,
      autoLog: false,
      isActive: true,
      color: '#06b6d4',
      icon: 'Repeat',
    });
  };

  const handleSave = async () => {
    if (numericAmount <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than ₹0.');
      return;
    }

    const fallbackCat = activeCategories[0]?.id || 'uncategorized';
    const fallbackAcc = activeAccounts[0]?.id || 'default';
    const resolvedCategoryId = categoryId || fallbackCat;
    const resolvedAccountId = accountId || fallbackAcc;
    const resolvedDate = date.trim() || getIstIsoDate();
    const autoTitle = resolveAutoTitle(title, type, selectedCategory?.name);
    const hasCommitment = linkedCommitmentId !== 'none';
    const optionalFields = {
      merchantName: title.trim() || undefined,
      notes: notes.trim() || undefined,
      tags: tags.length > 0 ? tags : undefined,
    };

    if (isNewExpense && isCategorySplitEnabled) {
      const validRows = splitRows.filter((r) => (Number.parseFloat(r.amountStr) || 0) > 0);
      if (validRows.length < 2) {
        Alert.alert('Category Split', 'Add at least 2 category rows with valid amounts.');
        return;
      }
      if (Math.abs(splitRemaining) > 0.01) {
        const dir = splitRemaining > 0 ? 'remaining' : 'over';
        Alert.alert(
          'Split Not Balanced',
          `Split amounts must equal ${formatInr(numericAmount)} (${formatInr(Math.abs(splitRemaining))} ${dir}).`
        );
        return;
      }
      setIsSaving(true);
      try {
        await maybeCreateRecurringBill(autoTitle, resolvedCategoryId, resolvedAccountId);
        await addSplitTransactions({
          base: {
            title: autoTitle,
            type: 'expense',
            accountId: resolvedAccountId,
            date: resolvedDate,
            needsReview: false,
            ...optionalFields,
          },
          splits: validRows.map((r) => ({
            categoryId: r.categoryId || fallbackCat,
            amount: Number.parseFloat(r.amountStr),
            note: r.note.trim() || undefined,
          })),
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
        onClose();
      } catch (err) {
        Alert.alert('Save Error', err instanceof Error ? err.message : 'Failed to save split.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    if (isNewExpense && isSplitEnabled) {
      const analysis = analyzeFriendSplitRows(friendSplitRows, numericAmount);
      if (!analysis.isValidToSubmit) {
        Alert.alert(
          'Check Friend Split',
          analysis.validationError || 'Please review split amounts.'
        );
        return;
      }
      setIsSaving(true);
      try {
        await splitTransactionWithFriend({
          txData: {
            title: autoTitle,
            amount: numericAmount,
            type: 'expense',
            categoryId: resolvedCategoryId,
            accountId: resolvedAccountId,
            date: resolvedDate,
            ...optionalFields,
          },
          splits: analysis.validEntries,
          existingDebtId: linkedDebtId !== 'none' ? linkedDebtId : undefined,
        });
        await maybeCreateRecurringBill(autoTitle, resolvedCategoryId, resolvedAccountId);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined
        );
        onClose();
      } catch (err) {
        Alert.alert('Split Error', err instanceof Error ? err.message : 'Failed to split expense.');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        title: autoTitle,
        amount: numericAmount,
        type,
        categoryId: resolvedCategoryId,
        accountId: resolvedAccountId,
        toAccountId: type === 'transfer' && toAccountId ? toAccountId : undefined,
        date: resolvedDate,
        monthKey: resolvedDate.slice(0, 7),
        needsReview: false,
        linkedCommitmentId: hasCommitment ? linkedCommitmentId : null,
        commitmentContributionType: hasCommitment ? commitmentContributionType : null,
        linkedDebtId: linkedDebtId !== 'none' ? linkedDebtId : null,
        ...optionalFields,
      };

      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, payload);
      } else {
        await maybeCreateRecurringBill(autoTitle, resolvedCategoryId, resolvedAccountId);
        const createdTx = await createTransaction(payload);
        await executeMobileFitnessBridge({
          bridgeKind,
          transaction: createdTx,
          alsoLogToDiet,
          dietCaloriesOverride,
          dietProteinOverride,
          restockSupplementEnabled,
          selectedSupplementId,
          restockServingsStr,
          newSupplementName: title.trim() || undefined,
        }).catch(() => undefined);
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      onClose();
    } catch (err) {
      Alert.alert(
        'Save Error',
        err instanceof Error ? err.message : 'Failed to save transaction.'
      );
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

  const handleOpenSms = () => {
    if (onOpenSmsImport) {
      onOpenSmsImport();
      return;
    }
    onClose();
    setLocalSmsOpen(true);
  };

  const splitAnalysis = useMemo(
    () => analyzeFriendSplitRows(friendSplitRows, numericAmount),
    [friendSplitRows, numericAmount]
  );

  const canSave =
    numericAmount > 0 &&
    (!isNewExpense || !isSplitEnabled || splitAnalysis.isValidToSubmit) &&
    (!isNewExpense ||
      !isCategorySplitEnabled ||
      (splitRows.filter((r) => (Number.parseFloat(r.amountStr) || 0) > 0).length >= 2 &&
        Math.abs(splitRemaining) <= 0.01));

  const namedSplitCount = friendSplitRows.filter((r) => r.friendName.trim()).length;
  const submitLabel = isSaving
    ? 'Saving...'
    : isEditing
      ? 'Update Entry'
      : isNewExpense && isCategorySplitEnabled
        ? `Save ${splitRows.length}-Way Category Split`
        : isNewExpense && isSplitEnabled && namedSplitCount > 1
          ? `Save & Split (${namedSplitCount} Friends)`
          : isNewExpense && isSplitEnabled && namedSplitCount === 1
            ? 'Save & Split with Friend'
            : isNewExpense && isRecurringEnabled
              ? 'Save Entry & Recurring Bill'
              : 'Save Entry';

  const pickerSelectedId =
    categoryPickerTarget?.kind === 'split'
      ? splitRows.find((r) => r.id === categoryPickerTarget.rowId)?.categoryId || ''
      : categoryId || selectedCategory?.id || '';

  return (
    <>
      <ModalSheet
        visible={visible}
        onClose={onClose}
        maxHeightPercent="92%"
        header={
          <TxModalHeader
            isEditing={isEditing}
            type={type}
            onSelectType={handleSelectType}
            onOpenSms={handleOpenSms}
            onClose={onClose}
          />
        }
        footer={
          <View style={styles.footerRow}>
            {isEditing ? (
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
        {!isEditing ? (
          <TxSmartCaptureBar
            activeCategories={activeCategories}
            activeAccounts={activeAccounts}
            commitments={commitments}
            debtRecords={debtRecords}
            recentTransactions={transactions}
            onApplyParsed={handleApplyParsed}
            onBatchSaved={onClose}
          />
        ) : null}

        <TxHeroAmountInput
          amountStr={amountStr}
          onChangeAmount={setAmountStr}
          type={type}
          inputRef={amountInputRef}
        />

        {type !== 'transfer' ? (
          <View style={styles.primaryGroup}>
            <TxMerchantAndCategoryRow
              type={type}
              title={title}
              onTitleChange={handleTitleChange}
              isCategorySplitEnabled={isCategorySplitEnabled}
              selectedCategory={selectedCategory}
              onOpenCategorySheet={() => setCategoryPickerTarget({ kind: 'main' })}
            />
            <TxFitnessBridgePanel
              bridgeKind={bridgeKind}
              dietPreview={dietPreview}
              alsoLogToDiet={alsoLogToDiet}
              onToggleAlsoLogToDiet={() => setAlsoLogToDiet((v) => !v)}
              dietCaloriesOverride={dietCaloriesOverride}
              onChangeDietCalories={setDietCaloriesOverride}
              dietProteinOverride={dietProteinOverride}
              onChangeDietProtein={setDietProteinOverride}
              restockSupplementEnabled={restockSupplementEnabled}
              onToggleRestockSupplement={() => setRestockSupplementEnabled((v) => !v)}
              selectedSupplementId={selectedSupplementId}
              onSelectSupplement={(id) => {
                hasManuallyPickedSupplementRef.current = true;
                setSelectedSupplementId(id);
              }}
              activeSupplements={activeSupplements}
              title={title}
              restockServingsStr={restockServingsStr}
              onChangeRestockServings={setRestockServingsStr}
            />
          </View>
        ) : (
          <TxTransferFields
            activeAccounts={activeAccounts}
            sourceAccountId={accountId}
            toAccountId={toAccountId}
            onSelectToAccount={setToAccountId}
            title={title}
            onChangeTitle={setTitle}
          />
        )}

        <TxAccountSelector
          type={type}
          accountId={accountId}
          onSelectAccount={setAccountId}
          activeAccounts={activeAccounts}
          date={date}
          onSetDefaultAccount={(acc) => void handleSetDefaultAccount(acc)}
        />

        <TxTagsPicker
          tags={tags}
          tagInput={tagInput}
          onChangeTagInput={setTagInput}
          suggestedTags={suggestedTags}
          onAddTag={handleAddTag}
          onRemoveTag={(tag) => setTags((prev) => prev.filter((t) => t !== tag))}
        />

        {isNewExpense ? (
          <TxSplitAndRecurringSection
            isCategorySplitEnabled={isCategorySplitEnabled}
            onToggleCategorySplit={toggleCategorySplit}
            isSplitEnabled={isSplitEnabled}
            onToggleFriendSplit={toggleFriendSplit}
            isRecurringEnabled={isRecurringEnabled}
            onToggleRecurring={() => setIsRecurringEnabled((v) => !v)}
            splitRows={splitRows}
            onChangeSplitRows={setSplitRows}
            splitRemaining={splitRemaining}
            activeCategories={activeCategories}
            onPickSplitRowCategory={(rowId) => setCategoryPickerTarget({ kind: 'split', rowId })}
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
            selectedAccount={selectedAccount}
            recurringCadence={recurringCadence}
            onChangeRecurringCadence={setRecurringCadence}
            recurringDueDay={recurringDueDay}
            onChangeRecurringDueDay={setRecurringDueDay}
          />
        ) : null}

        <TxMoreOptionsDrawer
          showMoreOptions={showMoreOptions}
          onToggleShowMore={() => setShowMoreOptions((v) => !v)}
          date={date}
          onChangeDate={setDate}
          notes={notes}
          onChangeNotes={setNotes}
          type={type}
          activeCommitments={activeCommitments}
          linkedCommitmentId={linkedCommitmentId}
          onChangeLinkedCommitmentId={setLinkedCommitmentId}
          commitmentContributionType={commitmentContributionType}
          onChangeCommitmentContributionType={setCommitmentContributionType}
          activeDebts={activeDebts}
          linkedDebtId={linkedDebtId}
          onChangeLinkedDebtId={setLinkedDebtId}
        />
      </ModalSheet>

      <CategoryPickerSheet
        visible={categoryPickerTarget !== null}
        onClose={() => setCategoryPickerTarget(null)}
        selectedCategoryId={pickerSelectedId}
        onSelectCategory={(nextCatId) => {
          if (categoryPickerTarget?.kind === 'split') {
            const targetRowId = categoryPickerTarget.rowId;
            setSplitRows((prev) =>
              prev.map((r) => (r.id === targetRowId ? { ...r, categoryId: nextCatId } : r))
            );
          } else {
            hasManuallyPickedSupplementRef.current = false;
            setCategoryId(nextCatId);
          }
        }}
      />

      {!onOpenSmsImport && localSmsOpen ? (
        <SmsImportSheet visible={localSmsOpen} onClose={() => setLocalSmsOpen(false)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  primaryGroup: { gap: SPACING.sm },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
});
