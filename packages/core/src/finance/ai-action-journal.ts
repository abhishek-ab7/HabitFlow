import type { FinanceCategorizationRule, FinanceTransaction } from '../types';
import { evaluateSmartCaptureTransaction } from './smart-capture-rules';

export type AiFinanceMutationKind =
  | 'create_transaction'
  | 'update_transaction'
  | 'delete_transaction'
  | 'update_budget'
  | 'pay_bill'
  | 'pay_emi'
  | 'manage_debt'
  | 'transfer_savings';

export interface AiFinanceWriteProposal {
  id: string;
  kind: AiFinanceMutationKind;
  summary: string;
  payload: Record<string, unknown>;
  /** For transaction creation proposals */
  transactionPreview?: {
    title: string;
    amount: number;
    type: 'expense' | 'income' | 'transfer' | 'investment';
    date: string;
    categoryId?: string;
    accountId?: string;
  };
}

export interface AiFinanceWriteDecision {
  proposal: AiFinanceWriteProposal;
  executionMode: 'auto_approved_rule' | 'requires_confirmation';
  reason: string;
  matchedRuleId?: string;
}

export interface AiFinanceActionLogEntry {
  id: string;
  timestamp: string;
  kind: AiFinanceMutationKind;
  summary: string;
  executionMode: 'auto_approved_rule' | 'user_confirmed';
  status: 'applied' | 'undone';
  entityTable: string;
  entityId: string;
  beforeSnapshot?: Record<string, unknown> | null;
  afterSnapshot?: Record<string, unknown> | null;
  undoneAt?: string | null;
}

export const AI_FINANCE_ACTION_LOG_MAX = 100;

export function aiFinanceActionLogKey(owner: string): string {
  return `habitflow_ai_finance_action_log_${owner}`;
}

/**
 * Evaluates whether an AI-initiated financial write can run automatically
 * under a user-approved smart rule, or must pause for explicit user confirmation.
 *
 * Rules:
 * - Only `create_transaction` of type expense/income matching an approved rule within its amount limit can auto-execute.
 * - Budget changes, edits, deletions, bill/EMI payments, debts, transfers, and non-rule entries ALWAYS require confirmation.
 */
export function evaluateAiFinanceWrite(params: {
  proposal: AiFinanceWriteProposal;
  rules: FinanceCategorizationRule[];
  existingTransactions: FinanceTransaction[];
}): AiFinanceWriteDecision {
  const { proposal, rules, existingTransactions } = params;

  if (
    proposal.kind === 'create_transaction' &&
    proposal.transactionPreview &&
    (proposal.transactionPreview.type === 'expense' || proposal.transactionPreview.type === 'income')
  ) {
    const decision = evaluateSmartCaptureTransaction({
      candidate: {
        title: proposal.transactionPreview.title,
        rawMerchant: proposal.transactionPreview.title,
        amount: proposal.transactionPreview.amount,
        type: proposal.transactionPreview.type,
        date: proposal.transactionPreview.date,
        categoryId: proposal.transactionPreview.categoryId,
        accountId: proposal.transactionPreview.accountId,
        confidence: 95,
      },
      rules,
      existingTransactions,
    });

    if (decision.action === 'auto_record') {
      return {
        proposal,
        executionMode: 'auto_approved_rule',
        reason: `Matched approved rule "${decision.rule.cleanMerchantName}"`,
        matchedRuleId: decision.rule.id,
      };
    }

    if (decision.action === 'skip_duplicate') {
      return {
        proposal,
        executionMode: 'requires_confirmation',
        reason: 'Possible duplicate transaction detected — confirmation required.',
      };
    }
  }

  return {
    proposal,
    executionMode: 'requires_confirmation',
    reason:
      proposal.kind === 'create_transaction'
        ? 'No approved auto-record rule matched — confirmation required.'
        : 'Financial changes, payments, edits, and deletions always require confirmation.',
  };
}

export function appendAiFinanceActionLog(
  existing: AiFinanceActionLogEntry[],
  entry: AiFinanceActionLogEntry
): AiFinanceActionLogEntry[] {
  return [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, AI_FINANCE_ACTION_LOG_MAX);
}

export function markAiFinanceActionUndone(
  existing: AiFinanceActionLogEntry[],
  entryId: string,
  undoneAt: string
): AiFinanceActionLogEntry[] {
  return existing.map((item) =>
    item.id === entryId ? { ...item, status: 'undone', undoneAt } : item
  );
}
