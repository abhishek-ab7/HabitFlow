import type { KeyValueStorageAdapter } from '@habitflow/core';

export interface FinanceSummaryPreferences {
  home: boolean;
  budgetProgress: boolean;
  widget: boolean;
  reminders: boolean;
  quickExpense: boolean;
  aiFinanceOptIn: boolean;
  pinHash?: string | null;
  pinSalt?: string | null;
}

export function financeSummaryPreferencesKey(owner: string): string {
  return 'habitflow_finance_summary_preferences_' + owner;
}

export async function readFinanceSummaryPreferences(
  kv: KeyValueStorageAdapter | null | undefined,
  owner: string
): Promise<FinanceSummaryPreferences> {
  const defaults: FinanceSummaryPreferences = {
    home: false,
    budgetProgress: false,
    widget: false,
    reminders: false,
    quickExpense: true,
    aiFinanceOptIn: false,
    pinHash: null,
    pinSalt: null,
  };
  try {
    const raw = await kv?.getItem(financeSummaryPreferencesKey(owner));
    const saved = raw ? (JSON.parse(raw) as Partial<FinanceSummaryPreferences>) : {};
    return {
      home: saved.home === true,
      budgetProgress: saved.budgetProgress === true,
      widget: saved.widget === true,
      reminders: saved.reminders === true,
      quickExpense: saved.quickExpense !== false,
      aiFinanceOptIn: saved.aiFinanceOptIn === true,
      pinHash: typeof saved.pinHash === 'string' && saved.pinHash.length > 0 ? saved.pinHash : null,
      pinSalt: typeof saved.pinSalt === 'string' && saved.pinSalt.length > 0 ? saved.pinSalt : null,
    };
  } catch {
    return { ...defaults, quickExpense: false };
  }
}
