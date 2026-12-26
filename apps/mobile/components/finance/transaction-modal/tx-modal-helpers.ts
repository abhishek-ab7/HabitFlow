import {
  estimateDietBridgePreview,
  generateUuid,
  inferSupplementCategoryFromTitle,
  type FinanceBridgeKind,
  type FinanceCategory,
  type FinanceTransaction,
  type FinanceTransactionType,
} from '@habitflow/core';
import { useFitnessStore } from '@habitflow/controllers';

export interface SplitRow {
  id: string;
  categoryId: string;
  amountStr: string;
  note: string;
}

export interface ScannedDraftItem {
  id: string;
  selected: boolean;
  title: string;
  merchantName: string;
  amount: number;
  type: 'expense' | 'income' | 'investment';
  categoryId: string;
  accountId: string;
  date: string;
  notes?: string;
  tags?: string[];
  fileName?: string;
}

function roundTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

function isIgnorableTag(clean: string): boolean {
  if (!clean) return true;
  if (clean.startsWith('ref:')) return true;
  return clean === 'sms-import';
}

export function computeSuggestedTags(transactions: FinanceTransaction[]): string[] {
  const counts = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.deletedAt || !tx.tags) continue;
    for (const raw of tx.tags) {
      const clean = raw.trim().toLowerCase();
      if (!isIgnorableTag(clean)) {
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
  }
  for (const d of ['work', 'reimbursable', 'travel', 'family', 'self-care']) {
    if (!counts.has(d)) counts.set(d, 0);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([tag]) => tag);
}

const AUTO_TITLE_DEFAULTS: Partial<Record<FinanceTransactionType, string>> = {
  transfer: 'Account Transfer',
  income: 'Income',
  investment: 'Investment / SIP',
};

export function resolveAutoTitle(
  title: string,
  type: FinanceTransactionType,
  categoryName?: string
): string {
  const trimmed = title.trim();
  if (trimmed) return trimmed;
  return AUTO_TITLE_DEFAULTS[type] || categoryName || 'Expense';
}

export function computeHalfSplitRows(params: {
  catId: string;
  activeCategories: FinanceCategory[];
  numericAmount: number;
}): SplitRow[] {
  const { catId, activeCategories, numericAmount } = params;
  const cat1 = catId || activeCategories[0]?.id || '';
  const cat2 = activeCategories.find((c) => c.id !== cat1)?.id || cat1;
  const safeAmount = Math.max(0, Number.isFinite(numericAmount) ? numericAmount : 0);
  const half = roundTwo(safeAmount / 2);
  const rest = roundTwo(Math.max(0, safeAmount - half));
  return [
    { id: generateUuid(), categoryId: cat1, amountStr: half > 0 ? String(half) : '', note: '' },
    { id: generateUuid(), categoryId: cat2, amountStr: rest > 0 ? String(rest) : '', note: '' },
  ];
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  const base = match
    ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : Date.now();
  const next = new Date(base + deltaDays * 86_400_000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface MobileFitnessBridgeParams {
  bridgeKind: FinanceBridgeKind;
  transaction: Pick<FinanceTransaction, 'id' | 'title' | 'amount' | 'date' | 'type'>;
  alsoLogToDiet: boolean;
  dietCaloriesOverride: string;
  dietProteinOverride: string;
  restockSupplementEnabled: boolean;
  selectedSupplementId: string;
  restockServingsStr: string;
  newSupplementName?: string;
}

export async function executeMobileFitnessBridge(
  params: MobileFitnessBridgeParams
): Promise<{ dietLogged?: boolean; supplementRestocked?: string }> {
  const { bridgeKind, transaction } = params;
  if (transaction.type !== 'expense' || bridgeKind === 'none') return {};

  const fitness = useFitnessStore.getState();

  if (bridgeKind === 'junk') {
    const preview = estimateDietBridgePreview(transaction.title, transaction.amount, true);
    await fitness.logMeal({
      date: transaction.date,
      name: preview.name,
      calories: preview.calories,
      proteinG: preview.proteinG,
      carbsG: preview.carbsG,
      fatG: preview.fatG,
      mealType: preview.mealType,
      isJunk: true,
      linkedTransactionId: transaction.id,
      source: 'finance_bridge',
      notes: `Auto-logged from ₹${transaction.amount} Junk Food expense`,
    });
    return { dietLogged: true };
  }

  if (bridgeKind === 'food_dining' && params.alsoLogToDiet) {
    const preview = estimateDietBridgePreview(transaction.title, transaction.amount, false);
    const parsedCal = Number(params.dietCaloriesOverride);
    const parsedProt = Number(params.dietProteinOverride);
    const calories = Number.isFinite(parsedCal) && parsedCal > 0 ? Math.round(parsedCal) : preview.calories;
    const proteinG =
      params.dietProteinOverride.trim() !== '' && Number.isFinite(parsedProt) && parsedProt >= 0
        ? parsedProt
        : preview.proteinG;

    await fitness.logMeal({
      date: transaction.date,
      name: preview.name,
      calories,
      proteinG,
      carbsG: preview.carbsG,
      fatG: preview.fatG,
      mealType: preview.mealType,
      isJunk: false,
      linkedTransactionId: transaction.id,
      source: 'finance_bridge',
      notes: `Linked from ₹${transaction.amount} Food & Dining expense`,
    });
    return { dietLogged: true };
  }

  if (bridgeKind === 'health_supplements' && params.restockSupplementEnabled) {
    const servings = Math.max(1, Math.round(Number(params.restockServingsStr) || 30));
    const chosenId = params.selectedSupplementId || '__new__';

    if (chosenId !== '__new__') {
      const updated = await fitness.restockSupplement(chosenId, {
        servingsAdded: servings,
        costInr: transaction.amount,
        linkedTransactionId: transaction.id,
        date: transaction.date,
      });
      if (updated) return { supplementRestocked: updated.name };
    }

    const name = (params.newSupplementName || transaction.title || 'Supplement').trim() || 'Supplement';
    const category = inferSupplementCategoryFromTitle(name);
    const created = await fitness.addSupplement({
      name,
      category,
      totalServings: servings,
      costInr: transaction.amount,
      proteinPerServingG: category === 'protein' ? 24 : null,
      linkedTransactionId: transaction.id,
      lastRestockedAt: transaction.date,
    });
    return { supplementRestocked: created.name };
  }

  return {};
}
