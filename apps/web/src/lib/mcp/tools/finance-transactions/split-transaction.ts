import {
  generateUuid,
  getNowIso,
  planFriendSplit,
  type DebtBucketType,
  type FriendSplitEntryInput,
} from '@habitflow/core';
import {
  mapDebtToLocal,
  mapDebtToRemote,
  mapInstallmentToRemote,
  mapTransactionToLocal,
  mapTransactionToRemote,
} from '@habitflow/sync-engine';
import type { getSupabaseAdmin } from '../../supabase-admin';

interface McpSplitEntry {
  friendName: string;
  friendShareAmount: number;
  friendBucketType?: DebtBucketType;
}

export async function splitTransactionWithFriend(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  existing: Record<string, any>,
  args: Record<string, any>
) {
  const raw: McpSplitEntry[] = args.splits ?? [args];
  const splits: FriendSplitEntryInput[] = raw.map((item) => ({
    friendName: item.friendName,
    friendShareAmount: item.friendShareAmount,
    bucketType: item.friendBucketType ?? args.friendBucketType ?? 'everyday_split',
  }));
  if (splits.some((s) => !(s.friendShareAmount > 0))) {
    return { error: 'Validation Error: friendShareAmount must be greater than 0.' };
  }
  const names = splits.map((s) => String(s.friendName ?? '').trim());
  const [debts, categories] = await Promise.all([
    supabase.rpc('friend_split_debts', { p_user: userId, p_names: names }),
    supabase.from('finance_categories').select('id, slug, name').eq('user_id', userId).is('deleted_at', null),
  ]);
  if (debts.error || categories.error) return { error: (debts.error ?? categories.error)!.message };

  const original = mapTransactionToLocal(existing, undefined);
  const snapshot: Record<string, any>[] = debts.data;
  const plan = planFriendSplit(
    { txData: original, splits },
    {
      original,
      userId,
      debtRecords: snapshot.map(mapDebtToLocal),
      categories: categories.data ?? [],
      now: getNowIso(),
      newId: generateUuid,
    }
  );
  const transactions = plan.transactions.map((t) => mapTransactionToRemote(t, userId));
  const debtWrites = plan.debtWrites.map((d) => mapDebtToRemote(d, userId));
  const installments = plan.installments.map((i) => mapInstallmentToRemote(i, userId));
  const { error } = await supabase.rpc('commit_friend_split', {
    p_user: userId,
    p_original_id: original.id,
    p_generation: original.generationCounter,
    p_names: names,
    p_expected_debts: snapshot,
    p_transactions: transactions,
    p_debts: debtWrites,
    p_installments: installments,
  });
  if (error) return { error: error.message };
  const friendTransactions = plan.userShare === 0 ? transactions : transactions.slice(1);
  const createdDebtRecords = plan.debts.map((d) => mapDebtToRemote(d, userId));
  return {
    payload: {
      action: 'split_completed',
      userShare: plan.userShare,
      friendShare: plan.friendShare,
      splitGroupId: plan.splitGroupId,
      updatedTransaction: transactions[0],
      friendTransaction: friendTransactions[0] ?? null,
      friendTransactions,
      createdDebtRecord: createdDebtRecords[0] ?? null,
      createdDebtRecords,
    },
  };
}
