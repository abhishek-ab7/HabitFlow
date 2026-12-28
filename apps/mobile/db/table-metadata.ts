import { DEXIE_TO_SUPABASE_TABLE, type SyncTableName } from '@habitflow/storage';

export type SqlColumnKind = 'TEXT' | 'INTEGER' | 'REAL' | 'BOOLEAN';

export interface IndexedColumnDef {
  /** Property name on the JS StorageRecord (camelCase) */
  prop: string;
  /** Column name in SQLite (snake_case) */
  col: string;
  /** SQLite storage affinity & JS conversion kind */
  kind: SqlColumnKind;
}

export interface TableSqlSpec {
  readonly syncName: SyncTableName;
  readonly sqlTable: string;
  readonly columns: readonly IndexedColumnDef[];
  readonly indexes: readonly (readonly string[])[];
}

const SYNC_TAIL: readonly IndexedColumnDef[] = [
  { prop: 'deletedAt', col: 'deleted_at', kind: 'TEXT' },
  { prop: 'updatedAt', col: 'updated_at', kind: 'TEXT' },
  { prop: 'isDirty', col: 'is_dirty', kind: 'BOOLEAN' },
  { prop: 'generationCounter', col: 'generation_counter', kind: 'INTEGER' },
];

const USER_ID_COL: IndexedColumnDef = { prop: 'userId', col: 'user_id', kind: 'TEXT' };

function defineSpec(
  syncName: SyncTableName,
  extraCols: readonly IndexedColumnDef[],
  extraIndexes: readonly (readonly string[])[] = [],
  includeDeletedAt = true
): TableSqlSpec {
  const tail = includeDeletedAt ? SYNC_TAIL : SYNC_TAIL.slice(1);
  return {
    syncName,
    sqlTable: DEXIE_TO_SUPABASE_TABLE[syncName],
    columns: [USER_ID_COL, ...extraCols, ...tail],
    indexes: [['user_id'], ['is_dirty'], ['user_id', 'is_dirty'], ['updated_at'],
      ...(includeDeletedAt ? [['deleted_at']] : []), ...extraIndexes],
  };
}

export const TABLE_SQL_SPECS: Readonly<Record<SyncTableName, TableSqlSpec>> = {
  // Core (7)
  habits: defineSpec(
    'habits',
    [
      { prop: 'name', col: 'name', kind: 'TEXT' },
      { prop: 'category', col: 'category', kind: 'TEXT' },
      { prop: 'archived', col: 'archived', kind: 'BOOLEAN' },
      { prop: 'order', col: 'order_index', kind: 'INTEGER' },
      { prop: 'anchorBlock', col: 'anchor_block', kind: 'TEXT' },
    ],
    [['user_id', 'archived']]
  ),
  completions: defineSpec(
    'completions',
    [
      { prop: 'habitId', col: 'habit_id', kind: 'TEXT' },
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [
      ['habit_id', 'date'],
      ['user_id', 'date'],
    ]
  ),
  goals: defineSpec(
    'goals',
    [
      { prop: 'category', col: 'category', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
      { prop: 'archived', col: 'archived', kind: 'BOOLEAN' },
    ],
    [['user_id', 'status']]
  ),
  milestones: defineSpec(
    'milestones',
    [
      { prop: 'goalId', col: 'goal_id', kind: 'TEXT' },
      { prop: 'completed', col: 'completed', kind: 'BOOLEAN' },
    ],
    [['goal_id']]
  ),
  userSettings: defineSpec('userSettings', [], [], false),
  tasks: defineSpec(
    'tasks',
    [
      { prop: 'status', col: 'status', kind: 'TEXT' },
      { prop: 'priority', col: 'priority', kind: 'TEXT' },
      { prop: 'dueDate', col: 'due_date', kind: 'TEXT' },
      { prop: 'parentTaskId', col: 'parent_task_id', kind: 'TEXT' },
      { prop: 'depth', col: 'depth', kind: 'INTEGER' },
    ],
    [['user_id', 'status'], ['parent_task_id']]
  ),
  moodLogs: defineSpec(
    'moodLogs',
    [
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'mood', col: 'mood', kind: 'INTEGER' },
    ],
    [['user_id', 'date']]
  ),

  // Finance (13)
  financeCategories: defineSpec(
    'financeCategories',
    [
      { prop: 'slug', col: 'slug', kind: 'TEXT' },
      { prop: 'type', col: 'type', kind: 'TEXT' },
      { prop: 'order', col: 'order_index', kind: 'INTEGER' },
      { prop: 'archived', col: 'archived', kind: 'BOOLEAN' },
    ],
    [['user_id', 'slug']]
  ),
  financeAccounts: defineSpec(
    'financeAccounts',
    [
      { prop: 'type', col: 'type', kind: 'TEXT' },
      { prop: 'archived', col: 'archived', kind: 'BOOLEAN' },
    ],
    [['user_id', 'archived']]
  ),
  financeTransactions: defineSpec(
    'financeTransactions',
    [
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'monthKey', col: 'month_key', kind: 'TEXT' },
      { prop: 'categoryId', col: 'category_id', kind: 'TEXT' },
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'toAccountId', col: 'to_account_id', kind: 'TEXT' },
      { prop: 'paidStatementId', col: 'paid_statement_id', kind: 'TEXT' },
      { prop: 'linkedGoalId', col: 'linked_goal_id', kind: 'TEXT' },
      { prop: 'type', col: 'type', kind: 'TEXT' },
      { prop: 'amount', col: 'amount', kind: 'REAL' },
      { prop: 'needsReview', col: 'needs_review', kind: 'BOOLEAN' },
    ],
    [
      ['user_id', 'date'],
      ['user_id', 'month_key'],
      ['account_id'],
      ['category_id'],
      ['linked_goal_id'],
    ]
  ),
  financeBudgets: defineSpec(
    'financeBudgets',
    [
      { prop: 'categoryId', col: 'category_id', kind: 'TEXT' },
      { prop: 'monthKey', col: 'month_key', kind: 'TEXT' },
    ],
    [['user_id', 'month_key'], ['category_id']]
  ),
  monthlyCommitments: defineSpec(
    'monthlyCommitments',
    [
      { prop: 'isActive', col: 'is_active', kind: 'BOOLEAN' },
      { prop: 'dueDayOfMonth', col: 'due_day_of_month', kind: 'INTEGER' },
      { prop: 'defaultCategoryId', col: 'default_category_id', kind: 'TEXT' },
    ],
    [['user_id', 'is_active']]
  ),
  debtRecords: defineSpec(
    'debtRecords',
    [
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [['user_id', 'status'], ['account_id']]
  ),
  debtInstallments: defineSpec(
    'debtInstallments',
    [
      { prop: 'debtId', col: 'debt_id', kind: 'TEXT' },
      { prop: 'dueDate', col: 'due_date', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [['debt_id'], ['user_id', 'due_date']]
  ),
  emiTrackers: defineSpec(
    'emiTrackers',
    [
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [['user_id', 'status'], ['account_id']]
  ),
  financeSipPlans: defineSpec(
    'financeSipPlans',
    [
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [['user_id', 'status']]
  ),
  financeCategorizationRules: defineSpec(
    'financeCategorizationRules',
    [
      { prop: 'categoryId', col: 'category_id', kind: 'TEXT' },
      { prop: 'isActive', col: 'is_active', kind: 'BOOLEAN' },
    ],
    [['user_id', 'is_active']]
  ),
  financeRecurringBills: defineSpec(
    'financeRecurringBills',
    [
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'categoryId', col: 'category_id', kind: 'TEXT' },
      { prop: 'dueDate', col: 'due_date', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
    ],
    [['user_id', 'due_date'], ['user_id', 'status']]
  ),
  financeNetWorthSnapshots: defineSpec(
    'financeNetWorthSnapshots',
    [
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'monthKey', col: 'month_key', kind: 'TEXT' },
    ],
    [['user_id', 'date'], ['user_id', 'month_key']]
  ),
  creditCardStatements: defineSpec(
    'creditCardStatements',
    [
      { prop: 'accountId', col: 'account_id', kind: 'TEXT' },
      { prop: 'cycleKey', col: 'cycle_key', kind: 'TEXT' },
      { prop: 'status', col: 'status', kind: 'TEXT' },
      { prop: 'dueDate', col: 'due_date', kind: 'TEXT' },
    ],
    [['account_id', 'cycle_key'], ['user_id', 'status']]
  ),

  // Fitness (7)
  fitnessProfiles: defineSpec('fitnessProfiles', []),
  fitnessDailyLogs: defineSpec(
    'fitnessDailyLogs',
    [{ prop: 'date', col: 'date', kind: 'TEXT' }],
    [['user_id', 'date']]
  ),
  mealTemplates: defineSpec(
    'mealTemplates',
    [
      { prop: 'name', col: 'name', kind: 'TEXT' },
      { prop: 'isPinned', col: 'is_pinned', kind: 'BOOLEAN' },
      { prop: 'order', col: 'order_index', kind: 'INTEGER' },
    ],
    [['user_id', 'is_pinned']]
  ),
  mealLogs: defineSpec(
    'mealLogs',
    [
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'mealType', col: 'meal_type', kind: 'TEXT' },
      { prop: 'linkedTransactionId', col: 'linked_transaction_id', kind: 'TEXT' },
      { prop: 'templateId', col: 'template_id', kind: 'TEXT' },
      { prop: 'isJunk', col: 'is_junk', kind: 'BOOLEAN' },
    ],
    [['user_id', 'date'], ['linked_transaction_id']]
  ),
  workoutSessions: defineSpec(
    'workoutSessions',
    [
      { prop: 'date', col: 'date', kind: 'TEXT' },
      { prop: 'workoutType', col: 'workout_type', kind: 'TEXT' },
    ],
    [['user_id', 'date']]
  ),
  workoutTemplates: defineSpec(
    'workoutTemplates',
    [
      { prop: 'name', col: 'name', kind: 'TEXT' },
      { prop: 'workoutType', col: 'workout_type', kind: 'TEXT' },
    ],
    [['user_id', 'updated_at']]
  ),
  supplementInventory: defineSpec(
    'supplementInventory',
    [
      { prop: 'name', col: 'name', kind: 'TEXT' },
      { prop: 'category', col: 'category', kind: 'TEXT' },
      { prop: 'anchorBlock', col: 'anchor_block', kind: 'TEXT' },
      { prop: 'isActive', col: 'is_active', kind: 'BOOLEAN' },
      { prop: 'linkedTransactionId', col: 'linked_transaction_id', kind: 'TEXT' },
    ],
    [['user_id', 'is_active']]
  ),
  supplementLogs: defineSpec(
    'supplementLogs',
    [
      { prop: 'supplementId', col: 'supplement_id', kind: 'TEXT' },
      { prop: 'date', col: 'date', kind: 'TEXT' },
    ],
    [['user_id', 'date'], ['supplement_id']]
  ),
};
