import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const financeCategoriesTable = sqliteTable('finance_categories', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  slug: text('slug'),
  type: text('type'),
  order: integer('order_index'),
  archived: integer('archived'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeAccountsTable = sqliteTable('finance_accounts', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  type: text('type'),
  archived: integer('archived'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeTransactionsTable = sqliteTable('finance_transactions', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  monthKey: text('month_key'),
  categoryId: text('category_id'),
  accountId: text('account_id'),
  toAccountId: text('to_account_id'),
  paidStatementId: text('paid_statement_id'),
  type: text('type'),
  amount: real('amount'),
  needsReview: integer('needs_review'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeBudgetsTable = sqliteTable('finance_budgets', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  categoryId: text('category_id'),
  monthKey: text('month_key'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const monthlyCommitmentsTable = sqliteTable('monthly_commitments', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  isActive: integer('is_active'),
  dueDayOfMonth: integer('due_day_of_month'),
  defaultCategoryId: text('default_category_id'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const debtRecordsTable = sqliteTable('debt_records', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  accountId: text('account_id'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const debtInstallmentsTable = sqliteTable('debt_installments', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  debtId: text('debt_id'),
  dueDate: text('due_date'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const emiTrackersTable = sqliteTable('emi_trackers', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  accountId: text('account_id'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeSipPlansTable = sqliteTable('finance_sip_plans', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  accountId: text('account_id'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeCategorizationRulesTable = sqliteTable('finance_categorization_rules', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  categoryId: text('category_id'),
  isActive: integer('is_active'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeRecurringBillsTable = sqliteTable('finance_recurring_bills', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  accountId: text('account_id'),
  categoryId: text('category_id'),
  dueDate: text('due_date'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const financeNetWorthSnapshotsTable = sqliteTable('finance_net_worth_snapshots', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  monthKey: text('month_key'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const creditCardStatementsTable = sqliteTable('credit_card_statements', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  accountId: text('account_id'),
  cycleKey: text('cycle_key'),
  status: text('status'),
  dueDate: text('due_date'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});
