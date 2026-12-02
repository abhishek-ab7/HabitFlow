import type { Category, HabitAnchorBlock } from '@habitflow/core';

export const EMOJI_CHOICES = [
  '💪', '🏃', '🧘', '📚', '💻', '💧', '🥗', '😴',
  '🎯', '💰', '❤️', '✍️', '🧠', '🚴', '⚡', '🌱',
];

export const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: 'health', label: 'Health' },
  { value: 'work', label: 'Work' },
  { value: 'learning', label: 'Learning' },
  { value: 'personal', label: 'Personal' },
  { value: 'finance', label: 'Finance' },
  { value: 'relationships', label: 'Relationships' },
];

export const DIFFICULTY_OPTIONS: { value: 'easy' | 'medium' | 'hard'; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

export const ANCHOR_OPTIONS: { value: HabitAnchorBlock | ''; label: string }[] = [
  { value: '', label: 'Anytime' },
  { value: 'morning', label: 'Morning' },
  { value: 'work', label: 'Work' },
  { value: 'gym', label: 'Gym' },
  { value: 'night', label: 'Night' },
];
