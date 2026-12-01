import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { CreditCardCycleSummary, FinanceAccount } from '@habitflow/core';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Chip, ModalSheet } from '../ui';
import { formatInr } from './finance-format';

export interface PayCreditCardSheetProps {
  payingCard: { account: FinanceAccount; summary: CreditCardCycleSummary } | null;
  standardAccounts: FinanceAccount[];
  sourceAccountId: string;
  onSelectSourceAccount: (id: string) => void;
  payAmount: string;
  onChangePayAmount: (val: string) => void;
  isPaying: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function PayCreditCardSheet({
  payingCard,
  standardAccounts,
  sourceAccountId,
  onSelectSourceAccount,
  payAmount,
  onChangePayAmount,
  isPaying,
  onClose,
  onConfirm,
}: PayCreditCardSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <ModalSheet
      visible={payingCard !== null}
      onClose={onClose}
      title={`Pay ${payingCard?.account.name ?? 'Credit Card'}`}
      subtitle={
        payingCard
          ? `Billed due: ${formatInr(payingCard.summary.billedDueTotal)} · Total outstanding: ${formatInr(payingCard.summary.totalOutstanding)}`
          : undefined
      }
      footer={
        <Button
          label={isPaying ? 'Recording Payment...' : 'Confirm Card Payment'}
          onPress={onConfirm}
          loading={isPaying}
          disabled={!sourceAccountId || !(Number.parseFloat(payAmount) > 0)}
          fullWidth
        />
      }
    >
      <View style={styles.modalBody}>
        <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>Amount (₹)</Text>
        <TextInput
          value={payAmount}
          onChangeText={onChangePayAmount}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.amountInput,
            { backgroundColor: tokens.background, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />

        <Text style={[styles.fieldLabel, { color: tokens.mutedForeground }]}>Pay From Account</Text>
        <View style={styles.chipWrap}>
          {standardAccounts.map((acc) => (
            <Chip
              key={acc.id}
              label={`${acc.name} (${formatInr(acc.balance)})`}
              selected={sourceAccountId === acc.id}
              onPress={() => onSelectSourceAccount(acc.id)}
            />
          ))}
        </View>
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  modalBody: { gap: SPACING.md },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  amountInput: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    paddingHorizontal: SPACING.md,
    height: 48,
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
});
