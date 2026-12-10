import type { DebtBucketType, DebtDirection, DebtStatus } from '../types/finance-trackers';
import { formatINR } from './format-helpers';

export interface FriendSplitRow {
  id: string;
  friendName: string;
  amountStr: string;
}

export interface FriendSplitEntryInput {
  friendName: string;
  friendShareAmount: number;
  existingDebtId?: string;
  bucketType?: DebtBucketType;
}

export interface NormalizedFriendSplitEntry {
  cleanFriendName: string;
  friendLower: string;
  roundedShare: number;
  existingDebtId?: string;
  bucketType: DebtBucketType;
}

export interface ValidFriendSplitEntry {
  friendName: string;
  friendShareAmount: number;
}

export interface FriendSplitAnalysis {
  validEntries: ValidFriendSplitEntry[];
  duplicateNamesLower: Set<string>;
  hasPartialRow: boolean;
  partialRowError: string | null;
  totalFriendsShare: number;
  myShare: number;
  isOverAllocated: boolean;
  overBy: number;
  isValidToSubmit: boolean;
  validationError: string | null;
}

export interface FriendSplitDebtCandidate {
  id: string;
  personName: string;
  direction: DebtDirection;
  status: DebtStatus;
  bucketType?: DebtBucketType;
}

export interface FriendSplitCategoryCandidate {
  id: string;
  slug?: string;
  name: string;
}

export function roundSplitAmount(val: number): number {
  return Math.round(val * 100) / 100;
}

export function distributeEqualFriendShares(
  total: number,
  friendCount: number,
  includeMe: boolean
): number[] {
  if (friendCount <= 0 || total <= 0) {
    return Array(Math.max(0, friendCount)).fill(0);
  }
  const divisor = includeMe ? friendCount + 1 : friendCount;
  const base = Math.floor(total / divisor);
  if (includeMe) {
    return Array(friendCount).fill(base);
  }
  const remainder = roundSplitAmount(total - base * friendCount);
  return Array.from({ length: friendCount }, (_, idx) =>
    idx === 0 ? roundSplitAmount(base + remainder) : base
  );
}

export function getUniqueFriendNames(
  activeDebts: Array<Pick<FriendSplitDebtCandidate, 'personName' | 'bucketType'>>
): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  const sorted = [...activeDebts].sort((a, b) => {
    if (a.bucketType === 'everyday_split' && b.bucketType !== 'everyday_split') return -1;
    if (a.bucketType !== 'everyday_split' && b.bucketType === 'everyday_split') return 1;
    return 0;
  });

  for (const d of sorted) {
    const clean = d.personName.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    names.push(clean);
  }
  return names;
}

export function analyzeFriendSplitRows(
  rows: FriendSplitRow[],
  totalAmount: number
): FriendSplitAnalysis {
  const nameCounts = new Map<string, number>();
  for (const r of rows) {
    const clean = r.friendName.trim().toLowerCase();
    if (clean) nameCounts.set(clean, (nameCounts.get(clean) || 0) + 1);
  }

  const duplicateNamesLower = new Set<string>();
  for (const [name, count] of nameCounts.entries()) {
    if (count > 1) duplicateNamesLower.add(name);
  }

  const validEntries: ValidFriendSplitEntry[] = [];
  let partialRowError: string | null = null;
  let sumShares = 0;

  for (const r of rows) {
    const cleanName = r.friendName.trim();
    const parsed = parseFloat(r.amountStr);
    const hasPositiveAmount = !Number.isNaN(parsed) && parsed > 0;
    const isNegativeAmount = !Number.isNaN(parsed) && parsed < 0;

    if (isNegativeAmount && !partialRowError) {
      partialRowError = `Share amount for ${cleanName || 'friend'} cannot be negative.`;
    } else if (cleanName && !hasPositiveAmount && !partialRowError) {
      partialRowError = `Enter a share amount for ${cleanName}, or remove that row.`;
    } else if (!cleanName && hasPositiveAmount && !partialRowError) {
      partialRowError = `Enter a friend's name for ${formatINR(roundSplitAmount(parsed))}, or remove that row.`;
    }

    if (hasPositiveAmount) {
      const rounded = roundSplitAmount(parsed);
      sumShares = roundSplitAmount(sumShares + rounded);
      if (cleanName) {
        validEntries.push({ friendName: cleanName, friendShareAmount: rounded });
      }
    }
  }

  const totalOutflow = roundSplitAmount(Math.max(0, totalAmount));
  const totalFriendsShare = roundSplitAmount(sumShares);
  const myShare = roundSplitAmount(totalOutflow - totalFriendsShare);
  const isOverAllocated = myShare < -0.001;
  const overBy = isOverAllocated ? roundSplitAmount(Math.abs(myShare)) : 0;
  const hasPartialRow = Boolean(partialRowError);

  let validationError: string | null = null;
  if (rows.length === 0 || (validEntries.length === 0 && !hasPartialRow)) {
    validationError = 'Add at least one friend to split with, or turn off Friend Split.';
  } else if (duplicateNamesLower.size > 0) {
    validationError = 'Duplicate friend in split — combine into one row.';
  } else if (partialRowError) {
    validationError = partialRowError;
  } else if (isOverAllocated) {
    validationError = `Friends' shares exceed ${formatINR(totalOutflow)} (over by ${formatINR(overBy)}).`;
  }

  const isValidToSubmit =
    validEntries.length >= 1 &&
    duplicateNamesLower.size === 0 &&
    !hasPartialRow &&
    !isOverAllocated;

  return {
    validEntries,
    duplicateNamesLower,
    hasPartialRow,
    partialRowError,
    totalFriendsShare,
    myShare: Math.max(0, myShare),
    isOverAllocated,
    overBy,
    isValidToSubmit,
    validationError,
  };
}

export function findFriendSplitDebtCategory<T extends FriendSplitCategoryCandidate>(
  categories: T[]
): T | undefined {
  return (
    categories.find((c) => c.slug === 'emis-debt-repayment') ||
    categories.find(
      (c) => c.name.toLowerCase().includes('debt') || c.name.toLowerCase().includes('emi')
    ) ||
    categories[0]
  );
}

export function findMatchingFriendSplitDebt<T extends FriendSplitDebtCandidate>(
  debtRecords: T[],
  cleanFriendName: string,
  bucketType: DebtBucketType,
  existingDebtId?: string
): T | undefined {
  if (existingDebtId) return debtRecords.find((d) => d.id === existingDebtId);
  const target = cleanFriendName.toLowerCase();
  return debtRecords.find(
    (d) =>
      d.bucketType === bucketType &&
      d.status === 'active' &&
      d.personName.trim().toLowerCase() === target
  );
}

export function normalizeFriendSplitEntries(params: {
  rawEntries: FriendSplitEntryInput[];
  isMulti: boolean;
  totalOutflow: number;
  debtRecords: FriendSplitDebtCandidate[];
  existingDebtId?: string;
}): NormalizedFriendSplitEntry[] {
  const { rawEntries, isMulti, totalOutflow, debtRecords, existingDebtId } = params;
  if (rawEntries.length === 0) {
    throw new Error('Add at least one friend to split with.');
  }

  const topLevelDebt = existingDebtId
    ? debtRecords.find((d) => d.id === existingDebtId)
    : undefined;
  const topLevelPersonLower = topLevelDebt?.personName.trim().toLowerCase();

  const seenNames = new Set<string>();
  const normalized: NormalizedFriendSplitEntry[] = [];

  for (const raw of rawEntries) {
    const cleanFriendName = String(raw.friendName || '').trim();
    if (!cleanFriendName) throw new Error('Friend name is required for split.');
    const friendLower = cleanFriendName.toLowerCase();
    if (seenNames.has(friendLower)) {
      throw new Error(`Duplicate friend in split: ${cleanFriendName}`);
    }
    seenNames.add(friendLower);

    const numericShare = Number(raw.friendShareAmount);
    if (!Number.isFinite(numericShare) || numericShare < 0) {
      throw new Error(`Invalid split share for ${cleanFriendName}.`);
    }

    const matchedTopDebtId =
      !isMulti || (topLevelPersonLower && topLevelPersonLower === friendLower)
        ? existingDebtId
        : undefined;

    normalized.push({
      cleanFriendName,
      friendLower,
      roundedShare: roundSplitAmount(numericShare),
      existingDebtId: raw.existingDebtId || matchedTopDebtId,
      bucketType: raw.bucketType || 'everyday_split',
    });
  }

  const totalFriendPortion = roundSplitAmount(
    normalized.reduce((sum, e) => sum + e.roundedShare, 0)
  );
  if (totalFriendPortion - totalOutflow > 0.001) {
    throw new Error(
      `Friends' shares (${formatINR(totalFriendPortion)}) exceed total amount (${formatINR(totalOutflow)}).`
    );
  }

  return normalized;
}

export function formatUserSplitNotes(
  baseNotes: string | undefined,
  entries: NormalizedFriendSplitEntry[],
  roundedMyShare: number
): string {
  const prefix = baseNotes ? `${baseNotes} · ` : '';
  if (entries.length === 1) {
    const single = entries[0];
    return `${prefix}Split with ${single.cleanFriendName} (Your share: ${formatINR(
      roundedMyShare
    )}, ${single.cleanFriendName} owes: ${formatINR(single.roundedShare)})`;
  }
  const names = entries.map((e) => e.cleanFriendName).join(', ');
  const shares = entries
    .map((e) => `${e.cleanFriendName} owes: ${formatINR(e.roundedShare)}`)
    .join(', ');
  return `${prefix}Split with ${names} (Your share: ${formatINR(roundedMyShare)}, ${shares})`;
}
