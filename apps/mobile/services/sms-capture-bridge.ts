import {
  computeTransactionDedupKey,
  evaluateSmartCaptureTransaction,
  isDuplicateFinanceTransaction,
  isLikelyOtpOrNonTransaction,
  parseSingleSmsOrNotification,
  type FinanceAccount,
  type FinanceCategorizationRule,
  type FinanceCategory,
  type FinanceTransaction,
  type KeyValueStorageAdapter,
  type ParsedSmsExpense,
} from '@habitflow/core';
import type { LocalDatabaseAdapter } from '@habitflow/storage';
import type { CaptureEventSource } from '../native-modules/android-sms-capture';
import {
  UPI_CONFIRM_CHANNEL_ID,
  type AlertNotificationsAdapter,
} from './alert-notifications';
import { recordBackgroundTransaction } from './notification-actions';

export const SMS_CAPTURE_SEEN_KEYS_STORAGE_KEY = 'habitflow_sms_seen_keys_v1';
export const MAX_SEEN_CAPTURE_KEYS = 1000;

export interface RawCaptureMessage {
  id?: string;
  source: CaptureEventSource;
  sender?: string;
  packageName?: string;
  title?: string;
  body: string;
  receivedAtMs?: number;
}

export interface StagedCaptureDraft extends ParsedSmsExpense {
  dedupKey: string;
  source: CaptureEventSource;
  sender?: string;
  packageName?: string;
  receivedAtMs?: number;
  needsReview: true;
}

export interface IngestCaptureParams {
  messages: RawCaptureMessage[];
  background?: boolean;
  kv: KeyValueStorageAdapter;
  existingTransactions?: FinanceTransaction[];
  categories?: FinanceCategory[];
  accounts?: FinanceAccount[];
  rules?: FinanceCategorizationRule[];
}

export interface IngestCaptureResult {
  drafts: StagedCaptureDraft[];
  skippedOtpOrNoiseCount: number;
  duplicateCount: number;
  totalScanned: number;
}

export interface DedupKeyInput {
  amount: number;
  date: string;
  merchant?: string;
  referenceId?: string;
  type?: string;
}

const EXPLICIT_DATE_REGEX =
  /\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|\d{1,2}[\s-]*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[\s,-]*\d{2,4}|20\d{2}-\d{2}-\d{2})\b/i;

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
  const cleaned = value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || 'unknown';
}

export function computeCaptureDedupKey(input: DedupKeyInput): string {
  const amt = Number.isFinite(input.amount) ? Math.round(input.amount * 100) / 100 : 0;
  const datePart = (input.date || '').trim();
  const refPart = input.referenceId?.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const idPart = refPart ? `ref:${refPart}` : `m:${normalizeMerchantForDedup(input.merchant)}`;
  const canonical = `${amt.toFixed(2)}|${datePart}|${idPart}|${(input.type || 'expense').toLowerCase()}`;
  return `cap_${fnv1aHex(canonical, 0x811c9dc5)}${fnv1aHex(canonical, 0x9e3779b9)}`;
}

export async function readSeenCaptureKeys(kv: KeyValueStorageAdapter): Promise<string[]> {
  try {
    const raw = await kv.getItem(SMS_CAPTURE_SEEN_KEYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)
      : [];
  } catch {
    return [];
  }
}

export async function markCaptureKeysCommitted(
  keys: string[],
  kv: KeyValueStorageAdapter
): Promise<string[]> {
  const validNew = keys.map((k) => k.trim()).filter((k) => k.length > 0);
  const existing = await readSeenCaptureKeys(kv);
  if (validNew.length === 0) return existing;

  const ordered = new Set<string>(existing);
  for (const key of validNew) {
    ordered.delete(key);
    ordered.add(key);
  }
  const bounded = Array.from(ordered).slice(-MAX_SEEN_CAPTURE_KEYS);
  await kv.setItem(SMS_CAPTURE_SEEN_KEYS_STORAGE_KEY, JSON.stringify(bounded));
  return bounded;
}

function formatEpochToIsoDate(epochMs: number): string {
  const d = new Date(epochMs);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function buildCombinedCaptureText(message: RawCaptureMessage): string {
  const title = message.title?.trim() ?? '';
  const body = (message.body ?? '').trim();
  if (!title) return body;
  if (!body) return title;
  return body.toLowerCase().includes(title.toLowerCase()) ? body : `${title} - ${body}`;
}

function normalizeCurrencyForCoreParser(text: string): string {
  return text.replace(/₹\s*/g, 'Rs. ');
}

export async function ingestRawCaptureMessages(
  params: IngestCaptureParams
): Promise<IngestCaptureResult> {
  const { messages, kv, existingTransactions = [], categories = [], accounts = [], rules = [] } = params;
  const activeExisting = existingTransactions.filter((tx) => !tx.deletedAt);
  const persistedSeen = new Set<string>(await readSeenCaptureKeys(kv));
  const existingKeys = new Set<string>(
    activeExisting.map((tx) =>
      computeCaptureDedupKey({ amount: tx.amount, date: tx.date, merchant: tx.title, type: tx.type })
    )
  );
  const batchSeen = new Set<string>();
  const drafts: StagedCaptureDraft[] = [];
  let skippedOtpOrNoiseCount = 0;
  let duplicateCount = 0;

  for (const msg of messages) {
    const combinedRaw = buildCombinedCaptureText(msg);
    const normalizedText = normalizeCurrencyForCoreParser(combinedRaw);
    if (!normalizedText || isLikelyOtpOrNonTransaction(normalizedText)) {
      skippedOtpOrNoiseCount += 1;
      continue;
    }

    const parsed = parseSingleSmsOrNotification(
      normalizedText,
      categories,
      accounts,
      activeExisting,
      rules
    );
    if (!parsed) {
      skippedOtpOrNoiseCount += 1;
      continue;
    }

    const resolvedDate =
      !EXPLICIT_DATE_REGEX.test(normalizedText) &&
      typeof msg.receivedAtMs === 'number' &&
      Number.isFinite(msg.receivedAtMs) &&
      msg.receivedAtMs > 0
        ? formatEpochToIsoDate(msg.receivedAtMs)
        : parsed.date;

    const fingerprint = computeCaptureDedupKey({
      amount: parsed.amount,
      date: resolvedDate,
      merchant: parsed.title,
      referenceId: parsed.referenceId,
      type: parsed.type,
    });

    // Similarity alone cannot prove a duplicate. Only a stable source ID or
    // bank reference can suppress a background event without asking.
    const dedupKey = params.background && !parsed.referenceId && msg.id
      ? 'event:' + msg.id : fingerprint;
    if (persistedSeen.has(dedupKey) || batchSeen.has(dedupKey) || (params.background
      ? Boolean(parsed.referenceId && activeExisting.some(t => t.tags?.some(tag =>
          tag.toLowerCase() === 'ref:' + parsed.referenceId?.toLowerCase())))
      : (parsed.isDuplicate ||
      existingKeys.has(dedupKey) ||
      isDuplicateFinanceTransaction(
        {
          amount: parsed.amount,
          date: resolvedDate,
          merchant: parsed.title,
          referenceId: parsed.referenceId,
          type: parsed.type,
          dedupKey: computeTransactionDedupKey({
            amount: parsed.amount,
            date: resolvedDate,
            merchant: parsed.title,
            referenceId: parsed.referenceId,
            type: parsed.type,
          }),
        },
        activeExisting
      )))
    ) {
      duplicateCount += 1;
      continue;
    }

    batchSeen.add(dedupKey);
    drafts.push({
      ...parsed,
      rawText: combinedRaw,
      date: resolvedDate,
      dedupKey,
      source: msg.source,
      sender: msg.sender,
      packageName: msg.packageName,
      receivedAtMs: msg.receivedAtMs,
      needsReview: true,
      selected: true,
    });
  }

  return { drafts, skippedOtpOrNoiseCount, duplicateCount, totalScanned: messages.length };
}

export function splitManualCaptureText(rawText: string): RawCaptureMessage[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  const blocks = trimmed.split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  const chunks =
    blocks.length === 1 && blocks[0].includes('\n')
      ? blocks[0].split('\n').map((l) => l.trim()).filter(Boolean)
      : blocks;
  return chunks.map((body, idx) => ({ id: `manual_${idx}`, source: 'manual', body }));
}

export interface ProcessSmartBackgroundCaptureParams {
  messages: RawCaptureMessage[];
  db: LocalDatabaseAdapter;
  kv: KeyValueStorageAdapter;
  userId?: string | null;
  notificationsImpl?: AlertNotificationsAdapter | null;
}

export interface ProcessSmartBackgroundCaptureResult {
  autoRecordedCount: number;
  queuedForReviewCount: number;
  duplicateCount: number;
  skippedNoiseCount: number;
  discreetNotificationSent: boolean;
}

/**
 * Smart background tracking for authorized SMS & UPI capture:
 * - Continues running even when Finance is hidden or locked.
 * - Automatically records transactions matching user-approved rules within their amount limits.
 * - Routes uncertain/unfamiliar/over-limit transactions to the private review queue outside the ledger
 *   and sends a discreet notification that never leaks merchant names or amounts.
 */
async function processBatch(
  params: ProcessSmartBackgroundCaptureParams
): Promise<ProcessSmartBackgroundCaptureResult> {
  const { messages, db, kv, userId, notificationsImpl } = params;
  if (!userId) throw new Error('Sign in to run automatic capture');
  const ownership = { includeUnowned: false };
  const scoped = scopedCaptureStorage(kv, userId);
  const queue = await readPendingPayments(kv, userId);
  const [existingTransactions, categories, accounts, rules] = await Promise.all([
    db.getTable<FinanceTransaction>('financeTransactions').getActive(userId, ownership),
    db.getTable<FinanceCategory>('financeCategories').getActive(userId, ownership),
    db.getTable<FinanceAccount>('financeAccounts').getActive(userId, ownership),
    db.getTable<FinanceCategorizationRule>('financeCategorizationRules').getActive(userId, ownership),
  ]);

  const ingested = await ingestRawCaptureMessages({
    messages,
    background: true,
    kv: scoped,
    existingTransactions,
    categories,
    accounts,
    rules,
  });

  let autoRecordedCount = 0;
  let queuedForReviewCount = 0;
  let duplicateCount = ingested.duplicateCount;
  const committedKeys: string[] = [];
  const runtimeTxs = [...existingTransactions];

  for (const draft of ingested.drafts) {
    const captureType: 'expense' | 'income' = draft.type === 'income' ? 'income' : 'expense';
    const decision = evaluateSmartCaptureTransaction({
      candidate: {
        title: draft.title,
        rawMerchant: draft.rawMerchant,
        amount: draft.amount,
        type: captureType,
        date: draft.date,
        referenceId: draft.referenceId,
        categoryId: draft.categoryId,
        accountId: draft.accountId,
        confidence: draft.confidence,
        rawText: draft.rawText,
        source: draft.source,
      },
      rules,
      existingTransactions: runtimeTxs,
    });

    const exact = draft.referenceId && (runtimeTxs.some(t => t.tags?.some(
      tag => tag.toLowerCase() === 'ref:' + draft.referenceId?.toLowerCase())) ||
      queue.some(p => p.referenceId?.toLowerCase() === draft.referenceId?.toLowerCase()));
    if (exact || queue.some(p => p.id === draft.dedupKey)) {
      duplicateCount += 1;
      continue;
    }

    // The native listener only accepts payment apps. A personal SMS number
    // or a manual paste must not be able to authorize an automatic entry.
    const eligibleSource = draft.source === 'notification' ? !!draft.packageName :
      draft.source === 'sms' && /^(?:[a-z]{2}-)?[a-z]{5,8}(?:-[a-z])?$/i.test(draft.sender?.trim() ?? '');
    if (eligibleSource && decision.action === 'auto_record' && draft.referenceId &&
        decision.rule.categoryId && (decision.rule.maxAutoAmount ?? 0) > 0 &&
        (decision.rule.accountId || accounts.filter(a => !a.archived).length === 1) &&
        accounts.some(a => !a.archived && a.id === decision.accountId) &&
        categories.some(c => !c.archived && c.type === captureType && c.id === decision.categoryId)) {
      const saved = await recordBackgroundTransaction({
        db,
        userId,
        title: decision.cleanMerchantName,
        type: captureType,
        amount: draft.amount,
        date: draft.date,
        categoryId: decision.categoryId,
        accountId: decision.accountId,
        dedupKey: decision.dedupKey,
        referenceId: draft.referenceId,
        tags: decision.tags,
        needsReview: false,
        notes: `Auto-recorded by rule (${decision.rule.cleanMerchantName})`,
      });
      if (saved.created) {
        autoRecordedCount += 1;
        committedKeys.push(draft.dedupKey);
        runtimeTxs.push({
          id: saved.transactionId || draft.id,
          userId: userId ?? 'local-user',
          title: decision.cleanMerchantName,
          merchantName: decision.cleanMerchantName,
          amount: draft.amount,
          type: captureType,
          categoryId: decision.categoryId,
          accountId: decision.accountId || '',
          date: draft.date,
          monthKey: draft.date.slice(0, 7),
          tags: decision.tags,
          isRecurring: false,
          needsReview: false,
          dedupKey: decision.dedupKey,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        duplicateCount += 1;
      }
      continue;
    }

    queue.push({
      id: draft.dedupKey, title: draft.title, type: captureType, amount: draft.amount,
      date: draft.date, accountId: draft.accountId, categoryId: draft.categoryId,
      referenceId: draft.referenceId,
      reason: decision.action === 'skip_duplicate' ? 'Possible duplicate' :
        decision.action === 'review_queue' ? decision.reason.replace(/_/g, ' ') : 'Verify account or reference',
    });
    queuedForReviewCount++;
    committedKeys.push(draft.dedupKey);
  }

  if (committedKeys.length > 0) {
    if (queuedForReviewCount) await kv.setItem(queueKey(userId), JSON.stringify(queue));
    await markCaptureKeysCommitted(committedKeys, scoped);
  }

  let discreetNotificationSent = false;
  if (queuedForReviewCount > 0 && notificationsImpl?.scheduleNotificationAsync) {
    try {
      await notificationsImpl.scheduleNotificationAsync({
        content: {
          title: 'Private review queue updated',
          body:
            queuedForReviewCount === 1
              ? '1 captured transaction is ready for your private review.'
              : `${queuedForReviewCount} captured transactions are ready for your private review.`,
          sound: true,
          data: { href: '/daily-brief?mode=evening' },
        },
        trigger: { channelId: UPI_CONFIRM_CHANNEL_ID },
      });
      discreetNotificationSent = true;
    } catch {
      // Non-blocking
    }
  }

  return {
    autoRecordedCount,
    queuedForReviewCount,
    duplicateCount,
    skippedNoiseCount: ingested.skippedOtpOrNoiseCount,
    discreetNotificationSent,
  };
}

export interface PendingPayment {
  id: string;
  title: string;
  date: string;
  amount: number;
  type: 'expense' | 'income';
  accountId: string;
  categoryId: string;
  referenceId?: string;
  reason: string;
}
const queueKey = (owner: string) => 'pending-payments:' + owner;
function scopedCaptureStorage(kv: KeyValueStorageAdapter, owner: string): KeyValueStorageAdapter {
  return {
    getItem: key => kv.getItem(owner + ':' + key),
    setItem: (key, value) => kv.setItem(owner + ':' + key, value),
    removeItem: key => kv.removeItem(owner + ':' + key),
  };
}
export async function readPendingPayments(kv: KeyValueStorageAdapter, owner: string): Promise<PendingPayment[]> {
  const raw = await kv.getItem(queueKey(owner));
  return raw ? JSON.parse(raw) : [];
}

let tail = Promise.resolve();
function serialize<T>(fn: () => Promise<T>) {
  const next = tail.then(fn);
  tail = next.then(() => undefined, () => undefined);
  return next;
}
export function processSmartBackgroundCapture(params: ProcessSmartBackgroundCaptureParams) {
  return serialize(() => processBatch(params));
}

export function resolvePendingPayment(db: LocalDatabaseAdapter, kv: KeyValueStorageAdapter,
  owner: string, id: string, approve: boolean, accountId?: string) {
  return serialize(async () => {
    const rows = await readPendingPayments(kv, owner);
    const draft = rows.find(row => row.id === id);
    if (!draft) return;
    if (approve) {
      const marker = 'capture:' + id;
      await recordBackgroundTransaction({
        ...draft, accountId: accountId ?? draft.accountId, db, userId: owner, notes: marker, marker, confirmedCapture: true,
        tags: draft.referenceId ? ['ref:' + draft.referenceId] : [],
      });
    }
    await markCaptureKeysCommitted([id], scopedCaptureStorage(kv, owner));
    await kv.setItem(queueKey(owner), JSON.stringify(rows.filter(row => row.id !== id)));
  });
}
