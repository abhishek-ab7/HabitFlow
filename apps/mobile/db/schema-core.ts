import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const habitsTable = sqliteTable('habits', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  name: text('name'),
  category: text('category'),
  archived: integer('archived'),
  order: integer('order_index'),
  anchorBlock: text('anchor_block'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const completionsTable = sqliteTable('completions', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  habitId: text('habit_id'),
  date: text('date'),
  status: text('status'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const goalsTable = sqliteTable('goals', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  category: text('category'),
  status: text('status'),
  archived: integer('archived'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const milestonesTable = sqliteTable('milestones', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  goalId: text('goal_id'),
  completed: integer('completed'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const userSettingsTable = sqliteTable('user_settings', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const tasksTable = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  status: text('status'),
  priority: text('priority'),
  dueDate: text('due_date'),
  parentTaskId: text('parent_task_id'),
  depth: integer('depth'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});

export const moodLogsTable = sqliteTable('mood_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  date: text('date'),
  mood: integer('mood'),
  deletedAt: text('deleted_at'),
  updatedAt: text('updated_at'),
  isDirty: integer('is_dirty'),
  generationCounter: integer('generation_counter'),
  payloadJson: text('payload_json').notNull(),
});
