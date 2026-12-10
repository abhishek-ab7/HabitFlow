import { formatINR } from '@/lib/stores/finance-store';
import type { DebtRecord } from '@/lib/types';
import type { FriendSplitRow } from './tx-modal-types';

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

function roundTwo(val: number): number {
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
  const remainder = roundTwo(total - base * friendCount);
  return Array.from({ length: friendCount }, (_, idx) =>
    idx === 0 ? roundTwo(base + remainder) : base
  );
}

export function getUniqueFriendNames(activeDebts: DebtRecord[]): string[] {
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
      partialRowError = `Enter a friend's name for ${formatINR(roundTwo(parsed))}, or remove that row.`;
    }

    if (hasPositiveAmount) {
      const rounded = roundTwo(parsed);
      sumShares = roundTwo(sumShares + rounded);
      if (cleanName) {
        validEntries.push({ friendName: cleanName, friendShareAmount: rounded });
      }
    }
  }

  const totalOutflow = roundTwo(Math.max(0, totalAmount));
  const totalFriendsShare = roundTwo(sumShares);
  const myShare = roundTwo(totalOutflow - totalFriendsShare);
  const isOverAllocated = myShare < -0.001;
  const overBy = isOverAllocated ? roundTwo(Math.abs(myShare)) : 0;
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
