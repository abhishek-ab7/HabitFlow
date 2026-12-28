import { calculateMonthlySummary, getIstIsoDate } from '@habitflow/core';
import type { FinanceStore } from '../helpers';

export function computeMonthlySummary(state: FinanceStore, monthKey: string) {
  const { accounts, transactions, categories, budgets, commitments, emiTrackers,
    debtRecords, debtInstallments, recurringBills, sipPlans, creditCardStatements } = state;
  return calculateMonthlySummary({
    monthKey, referenceDate: getIstIsoDate(), accounts, transactions, categories,
    budgets, commitments, emiTrackers, debtRecords, debtInstallments, recurringBills,
    sipPlans, creditCardStatements,
  });
}
