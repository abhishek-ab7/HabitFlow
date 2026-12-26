import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HandCoins, HeartHandshake, Pencil, Share2 } from 'lucide-react-native';
import {
  calculateCommitmentLedger,
  type DebtRecord,
  type FriendLedgerGroup,
  type MonthlyCommitment,
} from '@habitflow/core';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button, Card, EmptyState, ProgressBar } from '../ui';
import { formatInr } from './finance-format';

type CommitmentLedgerItem = ReturnType<typeof calculateCommitmentLedger>;

export function CommitmentsTrackerList({
  ledgers,
  onEditCommitment,
  onLogCommitmentPayment,
}: {
  ledgers: CommitmentLedgerItem[];
  onEditCommitment?: (commitment: MonthlyCommitment) => void;
  onLogCommitmentPayment?: (commitmentId: string) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  if (ledgers.length === 0) {
    return (
      <EmptyState
        icon={<HeartHandshake size={26} color={tokens.primary} />}
        title="No monthly commitments"
        subtitle="Track family support, allowances, or shared household targets."
      />
    );
  }

  return (
    <>
      {ledgers.map((ledger) => (
        <Card key={ledger.commitment.id} style={styles.itemCard}>
          <View style={styles.row}>
            <View style={styles.metaCol}>
              <Text style={[styles.title, { color: tokens.foreground }]}>
                {ledger.commitment.title}
              </Text>
              <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                {ledger.commitment.recipientName} · Due day {ledger.commitment.dueDayOfMonth}
              </Text>
            </View>
            <Text style={[styles.amount, { color: tokens.foreground }]}>
              {formatInr(ledger.totalFulfilledAmount)} / {formatInr(ledger.effectiveTargetAmount)}
            </Text>
            {onEditCommitment ? (
              <Pressable onPress={() => onEditCommitment(ledger.commitment)} hitSlop={8}>
                <Pencil size={15} color={tokens.primary} />
              </Pressable>
            ) : null}
          </View>
          <ProgressBar
            progress={ledger.progressPercentage}
            tone={ledger.status === 'settled' || ledger.status === 'overpaid' ? 'success' : 'primary'}
            height={7}
            label={`Remaining: ${formatInr(ledger.remainingBalance)}`}
            showPercentage
          />
          {onLogCommitmentPayment ? (
            <Button
              label="Log Payment"
              size="sm"
              variant="secondary"
              onPress={() => onLogCommitmentPayment(ledger.commitment.id)}
            />
          ) : null}
        </Card>
      ))}
    </>
  );
}

export function FriendsDebtTrackerList({
  friendGroups,
  onShareUpiSettlement,
  onEditDebtRecord,
  onLogDebtPayment,
}: {
  friendGroups: FriendLedgerGroup[];
  onShareUpiSettlement: (group: FriendLedgerGroup) => void;
  onEditDebtRecord?: (record: DebtRecord) => void;
  onLogDebtPayment?: (debtId: string) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  if (friendGroups.length === 0) {
    return (
      <EmptyState
        icon={<HandCoins size={26} color={tokens.primary} />}
        title="No friend ledger entries"
        subtitle="Split bills, everyday IOUs, and friend loans will be summarized per friend."
      />
    );
  }

  return (
    <>
      {friendGroups.map((group) => {
        const net = group.everydayNet + group.longTermNetPosition;
        const netColor =
          net > 0 ? tokens.success : net < 0 ? tokens.destructive : tokens.mutedForeground;
        const netLabel =
          net > 0
            ? `Owes you ${formatInr(net)}`
            : net < 0
              ? `You owe ${formatInr(Math.abs(net))}`
              : 'Settled';
        return (
          <Card key={group.friendKey} style={styles.itemCard}>
            <View style={styles.row}>
              <View style={styles.metaCol}>
                <Text style={[styles.title, { color: tokens.foreground }]}>{group.friendName}</Text>
                <Text style={[styles.sub, { color: tokens.mutedForeground }]}>
                  Splits: {formatInr(group.everydayNet)} · Loans:{' '}
                  {formatInr(group.longTermNetPosition)}
                </Text>
              </View>
              <Text style={[styles.amount, { color: netColor }]}>{netLabel}</Text>
              {onEditDebtRecord && (group.everydayRecords[0] || group.longTermLoans[0]) ? (
                <Pressable
                  onPress={() =>
                    onEditDebtRecord((group.everydayRecords[0] ?? group.longTermLoans[0])!)
                  }
                  hitSlop={8}
                >
                  <Pencil size={15} color={tokens.primary} />
                </Pressable>
              ) : null}
            </View>
            <View style={styles.actionsRow}>
              {onLogDebtPayment && (group.everydayRecords[0] || group.longTermLoans[0]) ? (
                <View style={styles.flexBtn}>
                  <Button
                    label="Log Payment"
                    size="sm"
                    variant="primary"
                    onPress={() =>
                      onLogDebtPayment((group.everydayRecords[0] ?? group.longTermLoans[0])!.id)
                    }
                    fullWidth
                  />
                </View>
              ) : null}
              <View style={styles.flexBtn}>
                <Button
                  label="Share UPI Settlement"
                  size="sm"
                  variant="secondary"
                  leftIcon={<Share2 size={14} color={tokens.foreground} />}
                  onPress={() => onShareUpiSettlement(group)}
                  fullWidth
                />
              </View>
            </View>
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  itemCard: { gap: SPACING.sm + 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING.sm },
  metaCol: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '700' },
  sub: { fontSize: 12 },
  amount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actionsRow: { flexDirection: 'row', gap: SPACING.sm },
  flexBtn: { flex: 1 },
});
