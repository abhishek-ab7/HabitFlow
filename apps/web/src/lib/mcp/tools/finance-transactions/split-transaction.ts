import { getSupabaseAdmin } from '../../supabase-admin';
import { getInsertMetadata, getUpdateMetadata } from '../../sync-helpers';

interface NormalizedMcpSplitEntry {
  cleanFriendName: string;
  friendLower: string;
  friendShare: number;
  bucketType: 'everyday_split' | 'long_term_loan';
}

function roundTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

async function resolveDebtCategoryId(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  fallbackCategoryId: string
): Promise<string> {
  const { data: userCategories } = await supabase
    .from('finance_categories')
    .select('id, slug, name')
    .eq('user_id', userId)
    .is('deleted_at', null);

  const debtCat =
    (userCategories || []).find((c) => c.slug === 'emis-debt-repayment') ||
    (userCategories || []).find((c) => {
      const lower = String(c.name || '').toLowerCase();
      return lower.includes('debt') || lower.includes('emi');
    });

  return debtCat?.id || fallbackCategoryId;
}

function normalizeMcpSplitEntries(
  existingAmount: number,
  args: Record<string, any>
): { entries: NormalizedMcpSplitEntry[]; totalFriendShare: number } | { error: string } {
  const defaultBucket = (args.friendBucketType || 'everyday_split') as 'everyday_split' | 'long_term_loan';
  const rawList: Array<Record<string, any>> | null =
    Array.isArray(args.splits) && args.splits.length > 0
      ? args.splits
      : args.friendName && args.friendShareAmount !== undefined
        ? [{ friendName: args.friendName, friendShareAmount: args.friendShareAmount, friendBucketType: defaultBucket }]
        : null;

  if (!rawList) {
    return {
      error: 'Validation Error: Provide splits ([{ friendName, friendShareAmount }]) or friendName and friendShareAmount for split_with_friend.',
    };
  }

  const seen = new Set<string>();
  const entries: NormalizedMcpSplitEntry[] = [];
  for (const item of rawList) {
    const cleanFriendName = String(item.friendName || '').trim();
    if (!cleanFriendName) return { error: 'Validation Error: Each split entry requires a non-empty friendName.' };
    const friendLower = cleanFriendName.toLowerCase();
    if (seen.has(friendLower)) {
      return { error: `Validation Error: Duplicate friend in split: ${cleanFriendName}.` };
    }
    seen.add(friendLower);

    const friendShare = roundTwo(Number(item.friendShareAmount));
    if (!Number.isFinite(friendShare) || friendShare <= 0) {
      return { error: `Validation Error: friendShareAmount for ${cleanFriendName} must be greater than 0.` };
    }
    entries.push({
      cleanFriendName,
      friendLower,
      friendShare,
      bucketType: (item.friendBucketType || defaultBucket) as 'everyday_split' | 'long_term_loan',
    });
  }

  const totalFriendShare = roundTwo(entries.reduce((sum, e) => sum + e.friendShare, 0));
  if (totalFriendShare - roundTwo(existingAmount) > 0.001) {
    return { error: 'Friends\' shares exceed the total transaction amount.' };
  }

  return { entries, totalFriendShare };
}

async function upsertSplitDebtRecord(params: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  userId: string;
  existing: Record<string, any>;
  entry: NormalizedMcpSplitEntry;
}) {
  const { supabase, userId, existing, entry } = params;
  const { cleanFriendName, friendLower, friendShare, bucketType } = entry;
  const { data: existingDebts } = await supabase
    .from('debt_records')
    .select('*')
    .eq('user_id', userId)
    .eq('bucket_type', bucketType)
    .eq('direction', 'lent')
    .eq('status', 'active')
    .is('deleted_at', null);

  const matchingDebt = (existingDebts || []).find(
    (d) => String(d.person_name || '').trim().toLowerCase() === friendLower
  );

  if (matchingDebt) {
    const nextPrincipal = roundTwo(Number(matchingDebt.principal_amount || 0) + friendShare);
    const nextRemaining = roundTwo(Number(matchingDebt.remaining_amount || 0) + friendShare);
    const { data: toppedUp } = await supabase
      .from('debt_records')
      .update({
        principal_amount: nextPrincipal,
        remaining_amount: nextRemaining,
        notes: matchingDebt.notes
          ? `${matchingDebt.notes}\nSplit: ${existing.title} (+₹${friendShare})`
          : `Split: ${existing.title} (+₹${friendShare})`,
        ...getUpdateMetadata(matchingDebt),
      })
      .eq('id', matchingDebt.id)
      .select()
      .single();
    return toppedUp;
  }

  const { data: createdDebt } = await supabase
    .from('debt_records')
    .insert({
      user_id: userId,
      person_name: cleanFriendName,
      direction: 'lent',
      bucket_type: bucketType,
      title: `Everyday Split: ${existing.title}`,
      principal_amount: friendShare,
      total_repaid_amount: 0,
      remaining_amount: friendShare,
      start_date: existing.date,
      repayment_schedule: 'flexible',
      status: 'active',
      notes: `Split from transaction "${existing.title}" on ${existing.date}`,
      ...getInsertMetadata(),
    })
    .select()
    .single();
  return createdDebt;
}

async function insertFriendShareLeg(params: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  userId: string;
  existing: Record<string, any>;
  entry: NormalizedMcpSplitEntry;
  debtCatId: string;
  splitGroupId: string;
  existingTags: string[];
}) {
  const { existing, entry } = params;
  const { data } = await params.supabase
    .from('finance_transactions')
    .insert({
      user_id: params.userId,
      title: `${entry.cleanFriendName}'s Share: ${existing.title}`,
      merchant_name: existing.merchant_name || null,
      raw_merchant: existing.raw_merchant || null,
      amount: entry.friendShare,
      type: 'expense',
      category_id: params.debtCatId,
      subcategory: 'Friend Split',
      account_id: existing.account_id,
      date: existing.date,
      month_key: existing.month_key || String(existing.date).slice(0, 7),
      notes: `Friend split portion for ${entry.cleanFriendName} · ${existing.title}`,
      tags: Array.from(new Set([...params.existingTags, 'split', entry.friendLower, 'friend-share'])),
      is_recurring: false,
      needs_review: false,
      split_group_id: params.splitGroupId,
      statement_cycle_key: existing.statement_cycle_key ?? null,
      is_credit_card_payment: false,
      ...getInsertMetadata(),
    })
    .select()
    .single();
  return data;
}

function formatMcpSplitNotes(
  existingNotes: string | null | undefined,
  entries: NormalizedMcpSplitEntry[],
  userShare: number
): string {
  const prefix = existingNotes ? `${existingNotes} · ` : '';
  if (entries.length === 1) {
    const f = entries[0];
    return `${prefix}Split with ${f.cleanFriendName} (Your share: ₹${userShare}, ${f.cleanFriendName} owes: ₹${f.friendShare})`.trim();
  }
  const names = entries.map((e) => e.cleanFriendName).join(', ');
  const shares = entries.map((e) => `${e.cleanFriendName} owes: ₹${e.friendShare}`).join(', ');
  return `${prefix}Split with ${names} (Your share: ₹${userShare}, ${shares})`.trim();
}

async function convertOriginalToFriendLeg(params: {
  supabase: ReturnType<typeof getSupabaseAdmin>;
  existing: Record<string, any>;
  entry: NormalizedMcpSplitEntry;
  debtCatId: string;
  splitGroupId: string;
  existingTags: string[];
}) {
  const { supabase, existing, entry, debtCatId, splitGroupId, existingTags } = params;
  const { data } = await supabase
    .from('finance_transactions')
    .update({
      title: `${entry.cleanFriendName}'s Share: ${existing.title}`,
      amount: entry.friendShare,
      category_id: debtCatId,
      subcategory: 'Friend Split',
      split_group_id: splitGroupId,
      tags: Array.from(new Set([...existingTags, 'split', entry.friendLower, 'friend-share'])),
      notes: `Friend split portion for ${entry.cleanFriendName} · ${existing.title}`,
      ...getUpdateMetadata(existing),
    })
    .eq('id', existing.id)
    .select()
    .single();
  return data;
}

export async function splitTransactionWithFriend(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  userId: string,
  existing: Record<string, any>,
  args: Record<string, any>
) {
  if (existing.type && existing.type !== 'expense') {
    return { error: 'Only expense transactions can be split with friends.' };
  }

  const originalAmount = roundTwo(Number(existing.amount));
  const parsed = normalizeMcpSplitEntries(originalAmount, args);
  if ('error' in parsed) return parsed;

  const { entries, totalFriendShare } = parsed;
  const userShare = roundTwo(Math.max(0, originalAmount - totalFriendShare));
  const splitGroupId = existing.split_group_id || crypto.randomUUID();
  const existingTags = Array.isArray(existing.tags) ? existing.tags : [];
  const debtCatId = await resolveDebtCategoryId(supabase, userId, existing.category_id);

  let updatedOriginal: Record<string, any> | null = null;
  const friendTransactions: Array<Record<string, any>> = [];
  const legsToInsert = userShare > 0 ? entries : entries.slice(1);

  if (userShare > 0) {
    const { data } = await supabase
      .from('finance_transactions')
      .update({
        amount: userShare,
        split_group_id: splitGroupId,
        tags: Array.from(new Set([...existingTags, 'split', ...entries.map((e) => e.friendLower)])),
        notes: formatMcpSplitNotes(existing.notes, entries, userShare),
        ...getUpdateMetadata(existing),
      })
      .eq('id', existing.id)
      .select()
      .single();
    updatedOriginal = data;
  } else {
    const convertedLeg = await convertOriginalToFriendLeg({
      supabase,
      existing,
      entry: entries[0],
      debtCatId,
      splitGroupId,
      existingTags,
    });
    updatedOriginal = convertedLeg;
    if (convertedLeg) friendTransactions.push(convertedLeg);
  }

  for (const entry of legsToInsert) {
    const leg = await insertFriendShareLeg({
      supabase,
      userId,
      existing,
      entry,
      debtCatId,
      splitGroupId,
      existingTags,
    });
    if (leg) friendTransactions.push(leg);
  }

  const createdDebtRecords: Array<Record<string, any>> = [];
  for (const entry of entries) {
    const debt = await upsertSplitDebtRecord({ supabase, userId, existing, entry });
    if (debt) createdDebtRecords.push(debt);
  }

  return {
    payload: {
      action: 'split_completed',
      userShare,
      friendShare: totalFriendShare,
      splitGroupId,
      updatedTransaction: updatedOriginal,
      friendTransaction: friendTransactions[0] ?? null,
      friendTransactions,
      createdDebtRecord: createdDebtRecords[0] ?? null,
      createdDebtRecords,
    },
  };
}
