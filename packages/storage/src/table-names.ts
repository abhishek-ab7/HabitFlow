/**
 * Canonical 28-table definitions shared across Web (Dexie v22),
 * Android (Expo SQLite / Drizzle), and Supabase PostgreSQL.
 */

export const SYNC_TABLE_NAMES = [
  'habits',
  'completions',
  'goals',
  'milestones',
  'userSettings',
  'tasks',
  'moodLogs',
  'financeCategories',
  'financeAccounts',
  'financeTransactions',
  'financeBudgets',
  'monthlyCommitments',
  'debtRecords',
  'debtInstallments',
  'emiTrackers',
  'financeSipPlans',
  'financeCategorizationRules',
  'financeRecurringBills',
  'financeNetWorthSnapshots',
  'creditCardStatements',
  'fitnessProfiles',
  'fitnessDailyLogs',
  'mealTemplates',
  'mealLogs',
  'workoutSessions',
  'workoutTemplates',
  'supplementInventory',
  'supplementLogs',
] as const;

export type SyncTableName = (typeof SYNC_TABLE_NAMES)[number];

export const DEXIE_TO_SUPABASE_TABLE = {
  habits: 'habits',
  completions: 'completions',
  goals: 'goals',
  milestones: 'milestones',
  userSettings: 'user_settings',
  tasks: 'tasks',
  moodLogs: 'mood_logs',
  financeCategories: 'finance_categories',
  financeAccounts: 'finance_accounts',
  financeTransactions: 'finance_transactions',
  financeBudgets: 'finance_budgets',
  monthlyCommitments: 'monthly_commitments',
  debtRecords: 'debt_records',
  debtInstallments: 'debt_installments',
  emiTrackers: 'emi_trackers',
  financeSipPlans: 'finance_sip_plans',
  financeCategorizationRules: 'finance_categorization_rules',
  financeRecurringBills: 'finance_recurring_bills',
  financeNetWorthSnapshots: 'finance_net_worth_snapshots',
  creditCardStatements: 'credit_card_statements',
  fitnessProfiles: 'fitness_profiles',
  fitnessDailyLogs: 'fitness_daily_logs',
  mealTemplates: 'meal_templates',
  mealLogs: 'meal_logs',
  workoutSessions: 'workout_sessions',
  workoutTemplates: 'workout_templates',
  supplementInventory: 'supplement_inventory',
  supplementLogs: 'supplement_logs',
} as const satisfies Record<SyncTableName, string>;

export type SupabaseTableName = (typeof DEXIE_TO_SUPABASE_TABLE)[SyncTableName];

export const SUPABASE_TO_DEXIE_TABLE: Readonly<Record<SupabaseTableName, SyncTableName>> =
  Object.fromEntries(
    (Object.entries(DEXIE_TO_SUPABASE_TABLE) as [SyncTableName, SupabaseTableName][]).map(
      ([dexieName, supabaseName]) => [supabaseName, dexieName]
    )
  ) as Record<SupabaseTableName, SyncTableName>;

export const FINANCE_TABLE_NAMES: readonly SyncTableName[] = [
  'financeCategories',
  'financeAccounts',
  'financeTransactions',
  'financeBudgets',
  'monthlyCommitments',
  'debtRecords',
  'debtInstallments',
  'emiTrackers',
  'financeSipPlans',
  'financeCategorizationRules',
  'financeRecurringBills',
  'financeNetWorthSnapshots',
  'creditCardStatements',
];

export const FITNESS_TABLES: readonly SyncTableName[] = [
  'fitnessProfiles', 'fitnessDailyLogs', 'mealTemplates', 'mealLogs',
  'workoutSessions', 'workoutTemplates', 'supplementInventory', 'supplementLogs',
];
