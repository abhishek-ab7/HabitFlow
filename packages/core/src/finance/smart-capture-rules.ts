import type { FinanceCategorizationRule, FinanceTransaction } from '../types';
import { computeTransactionDedupKey, isDuplicateFinanceTransaction } from './dedup';

export interface IncomingCaptureCandidate {
  title: string;
  rawMerchant?: string;
  amount: number;
  type: 'expense' | 'income';
  date: string;
  referenceId?: string;
  categoryId?: string;
  accountId?: string;
  confidence?: number;
  rawText?: string;
  source?: string;
}

export type SmartCaptureDecision =
  | {
      action: 'skip_duplicate';
      dedupKey: string;
      reason: 'duplicate_detected';
    }
  | {
      action: 'auto_record';
      dedupKey: string;
      rule: FinanceCategorizationRule;
      cleanMerchantName: string;
      categoryId: string;
      accountId?: string;
      subcategory?: string;
      tags: string[];
    }
  | {
      action: 'review_queue';
      dedupKey: string;
      reason: 'unfamiliar_merchant' | 'rule_not_approved' | 'exceeds_rule_amount_limit' | 'low_confidence';
      matchedRule?: FinanceCategorizationRule;
    };

export interface UserCorrectionEvent {
  rawMerchant: string;
  cleanMerchantName: string;
  categoryId: string;
  accountId?: string;
  amount: number;
  date: string;
}

export interface SuggestedCaptureRule {
  id: string;
  matchPattern: string;
  cleanMerchantName: string;
  categoryId: string;
  accountId?: string;
  suggestedMaxAutoAmount: number;
  correctionCount: number;
  sampleAmounts: number[];
}

function normalizeMatchText(value: string | undefined): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function findMatchingCategorizationRule(
  candidate: Pick<IncomingCaptureCandidate, 'title' | 'rawMerchant' | 'rawText'>,
  rules: FinanceCategorizationRule[]
): FinanceCategorizationRule | undefined {
  const haystack = normalizeMatchText(
    [candidate.rawMerchant, candidate.title, candidate.rawText].filter(Boolean).join(' ')
  );
  if (!haystack) return undefined;

  return rules.find((rule) => {
    if (!rule.isActive || rule.deletedAt) return false;
    const pattern = normalizeMatchText(rule.matchPattern);
    return pattern.length >= 2 && haystack.includes(pattern);
  });
}

/**
 * Evaluates a captured SMS/UPI/AI transaction against user-approved rules:
 * - Duplicate across SMS/UPI/existing ledger -> skip_duplicate
 * - Matches an explicitly approved rule within its amount limit -> auto_record
 * - Unfamiliar merchant, unapproved rule, or amount above limit -> review_queue
 */
export function evaluateSmartCaptureTransaction(params: {
  candidate: IncomingCaptureCandidate;
  rules: FinanceCategorizationRule[];
  existingTransactions: FinanceTransaction[];
}): SmartCaptureDecision {
  const { candidate, rules, existingTransactions } = params;
  const dedupKey = computeTransactionDedupKey({
    amount: candidate.amount,
    date: candidate.date,
    merchant: candidate.rawMerchant || candidate.title,
    referenceId: candidate.referenceId,
    type: candidate.type,
  });

  if (
    isDuplicateFinanceTransaction(
      {
        amount: candidate.amount,
        date: candidate.date,
        merchant: candidate.rawMerchant || candidate.title,
        referenceId: candidate.referenceId,
        type: candidate.type,
        dedupKey,
      },
      existingTransactions
    )
  ) {
    return { action: 'skip_duplicate', dedupKey, reason: 'duplicate_detected' };
  }

  const matchedRule = findMatchingCategorizationRule(candidate, rules);
  if (!matchedRule) {
    return { action: 'review_queue', dedupKey, reason: 'unfamiliar_merchant' };
  }

  if (!matchedRule.autoApprove || !matchedRule.approvedAt) {
    return { action: 'review_queue', dedupKey, reason: 'rule_not_approved', matchedRule };
  }

  if (
    typeof matchedRule.maxAutoAmount === 'number' &&
    matchedRule.maxAutoAmount > 0 &&
    candidate.amount > matchedRule.maxAutoAmount
  ) {
    return { action: 'review_queue', dedupKey, reason: 'exceeds_rule_amount_limit', matchedRule };
  }

  if (typeof candidate.confidence === 'number' && candidate.confidence < 60) {
    return { action: 'review_queue', dedupKey, reason: 'low_confidence', matchedRule };
  }

  const tags = Array.from(
    new Set([
      ...(matchedRule.defaultTags ?? []),
      'auto-rule',
      ...(candidate.referenceId ? [`ref:${candidate.referenceId}`] : []),
    ])
  );

  return {
    action: 'auto_record',
    dedupKey,
    rule: matchedRule,
    cleanMerchantName: matchedRule.cleanMerchantName || candidate.title,
    categoryId: matchedRule.categoryId || candidate.categoryId || '',
    accountId: matchedRule.accountId || candidate.accountId,
    subcategory: matchedRule.subcategory,
    tags,
  };
}

/**
 * Learns from user transaction corrections/approvals and suggests smart rules
 * that require explicit user approval before auto-recording future matches.
 */
export function suggestRulesFromCorrections(params: {
  corrections: UserCorrectionEvent[];
  existingRules: FinanceCategorizationRule[];
  minOccurrences?: number;
}): SuggestedCaptureRule[] {
  const { corrections, existingRules, minOccurrences = 2 } = params;
  const existingPatterns = new Set(
    existingRules
      .filter((r) => !r.deletedAt)
      .map((r) => normalizeMatchText(r.matchPattern))
  );

  const buckets = new Map<
    string,
    {
      cleanMerchantName: string;
      categoryId: string;
      accountId?: string;
      amounts: number[];
    }
  >();

  for (const event of corrections) {
    const pattern = normalizeMatchText(event.rawMerchant || event.cleanMerchantName);
    if (pattern.length < 3 || existingPatterns.has(pattern) || !event.categoryId) continue;
    const key = `${pattern}|${event.categoryId}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.amounts.push(event.amount);
      if (event.accountId && !existing.accountId) existing.accountId = event.accountId;
    } else {
      buckets.set(key, {
        cleanMerchantName: event.cleanMerchantName.trim() || event.rawMerchant.trim(),
        categoryId: event.categoryId,
        accountId: event.accountId,
        amounts: [event.amount],
      });
    }
  }

  const suggestions: SuggestedCaptureRule[] = [];
  for (const [key, data] of buckets.entries()) {
    if (data.amounts.length < minOccurrences) continue;
    const [matchPattern] = key.split('|');
    const maxSeen = Math.max(...data.amounts);
    // Suggest a safe upper bound (~1.5x max seen, rounded up to nearest ₹500, minimum ₹1,000)
    const suggestedMaxAutoAmount = Math.max(1000, Math.ceil((maxSeen * 1.5) / 500) * 500);
    suggestions.push({
      id: `suggest_${matchPattern.replace(/\s+/g, '_')}_${data.categoryId}`,
      matchPattern,
      cleanMerchantName: data.cleanMerchantName,
      categoryId: data.categoryId,
      accountId: data.accountId,
      suggestedMaxAutoAmount,
      correctionCount: data.amounts.length,
      sampleAmounts: data.amounts.slice(-5),
    });
  }

  return suggestions.sort((a, b) => b.correctionCount - a.correctionCount);
}
