import type { HabitCategoryKey } from './types';

/**
 * Reference hex palette for habit categories (aligned with apps/web/src/lib/design-tokens.ts).
 */
export const CATEGORY_HEX: Record<HabitCategoryKey, string> = {
  health: '#10b981',
  work: '#3b82f6',
  learning: '#f59e0b',
  personal: '#f43f5e',
  finance: '#14b8a6',
  relationships: '#fb923c',
} as const;

/**
 * Numeric spacing tokens (dp/px) aligned with apps/web/src/lib/design-tokens.ts.
 */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
  pagePadding: 16,
  pagePaddingMd: 24,
  pagePaddingLg: 32,
  sectionGap: 24,
  sectionGapMd: 32,
  cardPadding: 16,
  cardPaddingMd: 24,
  cardGap: 16,
} as const;

/**
 * Border radius tokens (dp/px) derived from `--radius: 0.75rem` (12px) in tokens.css.
 */
export const RADII = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 16,
  '2xl': 20,
  '3xl': 24,
  '4xl': 28,
  full: 9999,
} as const;

/**
 * Motion & spring presets aligned with Framer Motion `motionPresets` and `stagger`
 * in apps/web/src/lib/design-tokens.ts, ready for react-native-reanimated.
 */
export const SPRING_PRESETS = {
  default: {
    stiffness: 400,
    damping: 25,
    mass: 1,
  },
  bouncy: {
    stiffness: 500,
    damping: 15,
    mass: 1,
  },
  easeOut: {
    durationMs: 300,
    bezier: [0.16, 1, 0.3, 1] as const,
  },
  staggerMs: {
    fast: 30,
    normal: 50,
    slow: 100,
  },
} as const;
