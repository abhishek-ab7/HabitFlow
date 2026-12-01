import {
  completionsTable,
  goalsTable,
  habitsTable,
  milestonesTable,
  moodLogsTable,
  tasksTable,
  userSettingsTable,
} from './schema-core';
import {
  creditCardStatementsTable,
  debtInstallmentsTable,
  debtRecordsTable,
  emiTrackersTable,
  financeAccountsTable,
  financeBudgetsTable,
  financeCategoriesTable,
  financeCategorizationRulesTable,
  financeNetWorthSnapshotsTable,
  financeRecurringBillsTable,
  financeSipPlansTable,
  financeTransactionsTable,
  monthlyCommitmentsTable,
} from './schema-finance';
import {
  fitnessDailyLogsTable,
  fitnessProfilesTable,
  mealLogsTable,
  mealTemplatesTable,
  supplementInventoryTable,
  supplementLogsTable,
  workoutSessionsTable,
} from './schema-fitness';
import { kvMetaTable, syncOutboxTable } from './schema-meta';

export * from './schema-core';
export * from './schema-finance';
export * from './schema-fitness';
export * from './schema-meta';

/**
 * Canonical registry of all 27 synced Drizzle SQLite tables plus the 2 internal
 * mobile metadata tables (`_sync_outbox`, `_kv_meta`).
 */
export const ALL_SQLITE_TABLES = {
  // Core (7)
  habits: habitsTable,
  completions: completionsTable,
  goals: goalsTable,
  milestones: milestonesTable,
  userSettings: userSettingsTable,
  tasks: tasksTable,
  moodLogs: moodLogsTable,
  // Finance (13)
  financeCategories: financeCategoriesTable,
  financeAccounts: financeAccountsTable,
  financeTransactions: financeTransactionsTable,
  financeBudgets: financeBudgetsTable,
  monthlyCommitments: monthlyCommitmentsTable,
  debtRecords: debtRecordsTable,
  debtInstallments: debtInstallmentsTable,
  emiTrackers: emiTrackersTable,
  financeSipPlans: financeSipPlansTable,
  financeCategorizationRules: financeCategorizationRulesTable,
  financeRecurringBills: financeRecurringBillsTable,
  financeNetWorthSnapshots: financeNetWorthSnapshotsTable,
  creditCardStatements: creditCardStatementsTable,
  // Fitness (7)
  fitnessProfiles: fitnessProfilesTable,
  fitnessDailyLogs: fitnessDailyLogsTable,
  mealTemplates: mealTemplatesTable,
  mealLogs: mealLogsTable,
  workoutSessions: workoutSessionsTable,
  supplementInventory: supplementInventoryTable,
  supplementLogs: supplementLogsTable,
  // Internal meta (2)
  _sync_outbox: syncOutboxTable,
  _kv_meta: kvMetaTable,
} as const;

export type AllSqliteTables = typeof ALL_SQLITE_TABLES;
