import type { FinanceTransaction } from '../types';

export interface TransactionDedupInput {
  amount: number;
  date: string;
  merchant?: string;
  title?: string;
  referenceId?: string;
  type?: string;
}

function fnv1aHex(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function normalizeMerchantForDedup(value: string | undefined): string {
  if (!value) return 'unknown';
  const cleaned = value
    .toLowerCase()
    .replace(/\b(?:upi|imps|neft|pos|card|paid|to|at|via|gpay|phonepe|paytm|bhim)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'unknown';
}

export function extractReferenceTag(tags?: string[]): string | undefined {
  if (!Array.isArray(tags)) return undefined;
  const ref = tags.find((t) => typeof t === 'string' && t.toLowerCase().startsWith('ref:'));
  return ref ? ref.slice(4).trim() : undefined;
}

export function computeTransactionDedupKey(input: TransactionDedupInput): string {
  const amt = Number.isFinite(input.amount) ? Math.round(input.amount * 100) / 100 : 0;
  const datePart = (input.date || '').slice(0, 10).trim();
  const refPart = input.referenceId?.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const merchantBase = input.merchant || input.title;
  const idPart = refPart ? `ref:${refPart}` : `m:${normalizeMerchantForDedup(merchantBase)}`;
  const canonical = `${amt.toFixed(2)}|${datePart}|${idPart}|${(input.type || 'expense').toLowerCase()}`;
  return `txd_${fnv1aHex(canonical, 0x811c9dc5)}${fnv1aHex(canonical, 0x9e3779b9)}`;
}

function parseIsoDayNumber(dateStr: string): number {
  const clean = (dateStr || '').slice(0, 10);
  const ts = Date.parse(`${clean}T00:00:00Z`);
  return Number.isFinite(ts) ? Math.round(ts / 86_400_000) : NaN;
}

/**
 * Detects duplicate transactions across SMS, UPI notifications, CSV/manual imports,
 * and offline synchronization. Matches on:
 *  1) Exact `dedupKey` or exact UTR/reference ID (`ref:...` tag)
 *  2) Same amount + type within ±1 day AND overlapping normalized merchant name
 */
export function isDuplicateFinanceTransaction(
  candidate: TransactionDedupInput & { dedupKey?: string },
  existingTransactions: FinanceTransaction[]
): boolean {
  const candidateKey = candidate.dedupKey || computeTransactionDedupKey(candidate);
  const candidateRef = candidate.referenceId?.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const candidateAmt = Math.round((Number(candidate.amount) || 0) * 100) / 100;
  const candidateDay = parseIsoDayNumber(candidate.date);
  const candidateMerchant = normalizeMerchantForDedup(candidate.merchant || candidate.title);
  const candidateType = (candidate.type || 'expense').toLowerCase();

  for (const tx of existingTransactions) {
    if (tx.deletedAt) continue;
    if (tx.dedupKey && tx.dedupKey === candidateKey) return true;

    const existingRef = extractReferenceTag(tx.tags)?.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (candidateRef && existingRef && candidateRef === existingRef) return true;

    const txKey = computeTransactionDedupKey({
      amount: tx.amount,
      date: tx.date,
      merchant: tx.merchantName || tx.title,
      referenceId: existingRef,
      type: tx.type,
    });
    if (txKey === candidateKey) return true;

    const existingAmt = Math.round((Number(tx.amount) || 0) * 100) / 100;
    if (Math.abs(existingAmt - candidateAmt) > 0.01) continue;
    if ((tx.type || 'expense').toLowerCase() !== candidateType) continue;

    const existingDay = parseIsoDayNumber(tx.date);
    if (!Number.isFinite(candidateDay) || !Number.isFinite(existingDay)) continue;
    if (Math.abs(candidateDay - existingDay) > 1) continue;

    const existingMerchant = normalizeMerchantForDedup(tx.merchantName || tx.title);
    if (
      candidateMerchant !== 'unknown' &&
      existingMerchant !== 'unknown' &&
      (candidateMerchant === existingMerchant ||
        candidateMerchant.includes(existingMerchant) ||
        existingMerchant.includes(candidateMerchant))
    ) {
      return true;
    }
  }

  return false;
}
