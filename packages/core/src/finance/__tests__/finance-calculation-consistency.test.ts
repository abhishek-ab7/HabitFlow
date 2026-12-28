import { describe, expect, it } from 'vitest';
import type { FinanceAccount, FinanceBudget, FinanceRecurringBill, FinanceSipPlan, FinanceTransaction } from '../../types';
import { calculateMonthlySummary, calculateNetWorthSummary, type MonthlySummaryInput } from '../shared-analytics';
import { recurringBillDueDate } from '../recurring-dates';

const date = '2026-12-22';
const monthKey = date.slice(0, 7);
const budget = { monthKey, totalBudget: 30_000, paydayOfMonth: 1, paydayConfirmed: true } as unknown as FinanceBudget;
const bank = { id: 'bank', type: 'bank', balance: 8_000, spendableBalanceConfirmed: true } as unknown as FinanceAccount;
const expense = { title: 'Expenses', type: 'expense', amount: 20_000, date, monthKey, tags: [] } as unknown as FinanceTransaction;
const bill = {
  id: 'bill', name: 'Utility bill', amount: 5_000, cadence: 'monthly', dueDayOfMonth: 25, isActive: true,
} as unknown as FinanceRecurringBill;
const input: MonthlySummaryInput = {
  monthKey, referenceDate: date, categories: [], budgets: [budget], accounts: [bank],
  transactions: [expense], recurringBills: [bill], sipPlans: [], emiTrackers: [],
  commitments: [], debtRecords: [], debtInstallments: [],
};

describe('financial calculation consistency', () => {
  it('uses the lower daily limit without counting linked UPI funds twice', () => {
    const upi = { ...bank, id: 'upi', type: 'upi' as const, linkedBankAccountId: bank.id };
    const summary = calculateMonthlySummary({ ...input, accounts: [bank, upi] });
    expect(summary.dailySpendLimit).toMatchObject({
      budgetDailyLimit: 500, cashDailyLimit: 300, cashThrough: '2027-01-01', status: 'combined',
    });
    expect(summary.safeToSpendDaily).toBe(300);
  });

  it('distinguishes a missing balance from a confirmed zero', () => {
    expect(calculateMonthlySummary({ ...input, accounts: [] }).dailySpendLimit.status).toBe('budget_estimate');
    const summary = calculateMonthlySummary({ ...input, accounts: [{ ...bank, balance: 0 }] });
    expect(summary.safeToSpendDaily).toBe(0);
    expect(summary.dailySpendLimit.shortfall).toBe(5_000);
  });

  it('keeps investments within the savings total and excludes transfers', () => {
    const tx = (type: FinanceTransaction['type'], amount: number) => ({ ...expense, type, amount });
    const summary = calculateMonthlySummary({ ...input, transactions: [
      tx('income', 50_000), tx('expense', 30_000), tx('investment', 10_000), tx('transfer', 2_000),
    ] });
    expect(summary).toMatchObject({ netSavings: 20_000, savingsRate: 40, cashSavings: 10_000,
      cashSavingsRate: 20, investmentRate: 20 });
  });

  it('uses losses and confirmed zero valuations and counts linked holdings once', () => {
    const sip = { id: 'sip', totalInvested: 10_000, currentValue: 8_000, isActive: false } as unknown as FinanceSipPlan;
    const investmentAccount = { ...bank, type: 'investment' as const, balance: 8_000 };
    const netWorth = (sipPlans: FinanceSipPlan[], accounts: FinanceAccount[] = []) =>
      calculateNetWorthSummary({ accounts, sipPlans, debtRecords: [], emiTrackers: [] });
    expect(netWorth([sip]).investmentAssets).toBe(8_000);
    expect(netWorth([{ ...sip, currentValue: 0, valuationDate: date }]).investmentAssets).toBe(0);
    expect(netWorth([{ ...sip, currentValue: 0 }])).toMatchObject({
      investmentAssets: 10_000, estimatedInvestmentCount: 1,
    });
    expect(netWorth([{ ...sip, holdingAccountId: bank.id }], [investmentAccount]).investmentAssets).toBe(8_000);
  });

  it('uses confirmed recurring schedules and clamps dates in short months', () => {
    const annual: FinanceRecurringBill = { ...bill, cadence: 'yearly', nextDueDate: '2026-09-15', dueDayOfMonth: 15 };
    expect(recurringBillDueDate(annual, '2027-08')).toBeUndefined();
    expect(recurringBillDueDate(annual, '2027-09')).toBe('2027-09-15');
    expect(recurringBillDueDate({ ...annual, nextDueDate: undefined }, '2026-09')).toBeUndefined();
    expect(recurringBillDueDate({ ...bill, dueDayOfMonth: 31 }, '2028-02')).toBe('2028-02-29');
  });
});
