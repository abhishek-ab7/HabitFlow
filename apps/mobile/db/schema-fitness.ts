import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const fitnessProfilesTable = sqliteTable('fitness_profiles', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const fitnessDailyLogsTable = sqliteTable('fitness_daily_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const mealTemplatesTable = sqliteTable('meal_templates', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  name: text('name'),
  isPinned: integer('is_pinned'),
  order: integer('order_index'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const mealLogsTable = sqliteTable('meal_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  mealType: text('meal_type'),
  linkedTransactionId: text('linked_transaction_id'),
  templateId: text('template_id'),
  isJunk: integer('is_junk'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const workoutSessionsTable = sqliteTable('workout_sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  workoutType: text('workout_type'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const supplementInventoryTable = sqliteTable('supplement_inventory', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  name: text('name'),
  category: text('category'),
  anchorBlock: text('anchor_block'),
  isActive: integer('is_active'),
  linkedTransactionId: text('linked_transaction_id'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const supplementLogsTable = sqliteTable('supplement_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  supplementId: text('supplement_id'),
  date: text('date'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});
