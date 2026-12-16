import type { AccentOverrideId, ThemeTokenMap } from './types';

/**
 * Canonical Light & Dark base OKLCH token maps (`:root` and `.dark` in tokens.css).
 */
export const BASE_LIGHT_TOKENS: ThemeTokenMap = {
  background: 'oklch(0.985 0.002 240)',
  foreground: 'oklch(0.145 0.008 250)',
  card: 'oklch(1 0 0)',
  cardForeground: 'oklch(0.145 0.008 250)',
  cardElevated: 'oklch(0.992 0.002 240)',
  popover: 'oklch(1 0 0)',
  popoverForeground: 'oklch(0.145 0.008 250)',
  primary: 'oklch(0.52 0.14 163)',
  primaryForeground: 'oklch(0.99 0.003 163)',
  secondary: 'oklch(0.955 0.004 240)',
  secondaryForeground: 'oklch(0.28 0.01 250)',
  muted: 'oklch(0.955 0.004 240)',
  mutedForeground: 'oklch(0.46 0.012 250)',
  accent: 'oklch(0.95 0.025 163)',
  accentForeground: 'oklch(0.32 0.09 163)',
  destructive: 'oklch(0.57 0.21 24)',
  border: 'oklch(0.905 0.005 240)',
  input: 'oklch(0.905 0.005 240)',
  ring: 'oklch(0.52 0.14 163)',
  success: 'oklch(0.50 0.155 155)',
  successForeground: 'oklch(0.99 0 0)',
  warning: 'oklch(0.55 0.155 64)',
  warningForeground: 'oklch(0.22 0.05 70)',
  info: 'oklch(0.56 0.14 235)',
  infoForeground: 'oklch(0.99 0 0)',
  rest: 'oklch(0.55 0.06 215)',
  restForeground: 'oklch(0.99 0 0)',
  invest: 'oklch(0.54 0.19 285)',
  chart1: 'oklch(0.54 0.16 163)',
  chart2: 'oklch(0.58 0.16 248)',
  chart3: 'oklch(0.72 0.16 75)',
  chart4: 'oklch(0.56 0.19 285)',
  chart5: 'oklch(0.60 0.20 18)',
  categoryHealth: 'oklch(0.58 0.16 155)',
  categoryWork: 'oklch(0.55 0.14 245)',
  categoryLearning: 'oklch(0.68 0.16 75)',
  categoryPersonal: 'oklch(0.58 0.15 350)',
  categoryFinance: 'oklch(0.52 0.14 163)',
  categoryRelationships: 'oklch(0.62 0.16 35)',
  surfaceLowest: 'oklch(0.996 0.002 240)',
  surfaceLow: 'oklch(0.976 0.004 240)',
  surfaceContainer: 'oklch(0.958 0.005 240)',
  surfaceHigh: 'oklch(0.942 0.007 240)',
  surfaceHighest: 'oklch(0.922 0.009 240)',
  meshPrimary: 'oklch(0.72 0.14 163)',
  meshSecondary: 'oklch(0.68 0.13 235)',
};

export const BASE_DARK_TOKENS: ThemeTokenMap = {
  background: 'oklch(0.125 0.005 240)',
  foreground: 'oklch(0.94 0.004 240)',
  card: 'oklch(0.162 0.006 240)',
  cardForeground: 'oklch(0.94 0.004 240)',
  cardElevated: 'oklch(0.195 0.007 240)',
  popover: 'oklch(0.185 0.006 240)',
  popoverForeground: 'oklch(0.94 0.004 240)',
  primary: 'oklch(0.73 0.145 163)',
  primaryForeground: 'oklch(0.13 0.025 163)',
  secondary: 'oklch(0.215 0.007 240)',
  secondaryForeground: 'oklch(0.88 0.005 240)',
  muted: 'oklch(0.205 0.007 240)',
  mutedForeground: 'oklch(0.64 0.008 240)',
  accent: 'oklch(0.22 0.032 163)',
  accentForeground: 'oklch(0.82 0.10 163)',
  destructive: 'oklch(0.65 0.20 22)',
  border: 'oklch(0.255 0.008 240)',
  input: 'oklch(0.255 0.008 240)',
  ring: 'oklch(0.73 0.145 163)',
  success: 'oklch(0.72 0.15 155)',
  successForeground: 'oklch(0.14 0.03 155)',
  warning: 'oklch(0.78 0.15 75)',
  warningForeground: 'oklch(0.18 0.04 75)',
  info: 'oklch(0.70 0.13 235)',
  infoForeground: 'oklch(0.14 0.03 235)',
  rest: 'oklch(0.70 0.06 215)',
  restForeground: 'oklch(0.14 0.02 215)',
  invest: 'oklch(0.70 0.17 285)',
  chart1: 'oklch(0.73 0.145 163)',
  chart2: 'oklch(0.69 0.15 248)',
  chart3: 'oklch(0.79 0.15 78)',
  chart4: 'oklch(0.70 0.17 285)',
  chart5: 'oklch(0.68 0.19 18)',
  categoryHealth: 'oklch(0.72 0.15 155)',
  categoryWork: 'oklch(0.69 0.14 245)',
  categoryLearning: 'oklch(0.78 0.15 78)',
  categoryPersonal: 'oklch(0.71 0.15 350)',
  categoryFinance: 'oklch(0.73 0.145 163)',
  categoryRelationships: 'oklch(0.73 0.15 35)',
  surfaceLowest: 'oklch(0.112 0.005 240)',
  surfaceLow: 'oklch(0.148 0.006 240)',
  surfaceContainer: 'oklch(0.175 0.007 240)',
  surfaceHigh: 'oklch(0.208 0.008 240)',
  surfaceHighest: 'oklch(0.242 0.009 240)',
  meshPrimary: 'oklch(0.62 0.15 163)',
  meshSecondary: 'oklch(0.56 0.14 235)',
};

function accentPatch(
  primary: string,
  primaryForeground: string,
  accent: string,
  accentForeground: string
): Partial<ThemeTokenMap> {
  return {
    primary,
    primaryForeground,
    accent,
    accentForeground,
    ring: primary,
    chart1: primary,
  };
}

export const ACCENT_PATCHES: Record<
  AccentOverrideId,
  { light: Partial<ThemeTokenMap>; dark: Partial<ThemeTokenMap> }
> = {
  theme: { light: {}, dark: {} },
  mint: {
    light: accentPatch(
      'oklch(0.52 0.14 163)',
      'oklch(0.99 0.003 163)',
      'oklch(0.95 0.025 163)',
      'oklch(0.32 0.09 163)'
    ),
    dark: accentPatch(
      'oklch(0.73 0.145 163)',
      'oklch(0.13 0.025 163)',
      'oklch(0.23 0.032 163)',
      'oklch(0.84 0.095 163)'
    ),
  },
  forest: {
    light: accentPatch(
      'oklch(0.45 0.115 152)',
      'oklch(0.99 0 0)',
      'oklch(0.94 0.025 152)',
      'oklch(0.28 0.08 152)'
    ),
    dark: accentPatch(
      'oklch(0.68 0.125 152)',
      'oklch(0.13 0.02 152)',
      'oklch(0.23 0.032 152)',
      'oklch(0.83 0.085 152)'
    ),
  },
  cobalt: {
    light: accentPatch(
      'oklch(0.54 0.185 254)',
      'oklch(0.99 0 0)',
      'oklch(0.945 0.032 254)',
      'oklch(0.34 0.12 254)'
    ),
    dark: accentPatch(
      'oklch(0.69 0.165 252)',
      'oklch(0.13 0.02 252)',
      'oklch(0.235 0.045 254)',
      'oklch(0.82 0.10 252)'
    ),
  },
  amber: {
    light: accentPatch(
      'oklch(0.58 0.155 68)',
      'oklch(0.99 0 0)',
      'oklch(0.948 0.032 76)',
      'oklch(0.38 0.11 66)'
    ),
    dark: accentPatch(
      'oklch(0.77 0.155 76)',
      'oklch(0.15 0.03 68)',
      'oklch(0.25 0.038 74)',
      'oklch(0.86 0.11 78)'
    ),
  },
  terracotta: {
    light: accentPatch(
      'oklch(0.55 0.145 38)',
      'oklch(0.99 0 0)',
      'oklch(0.936 0.032 42)',
      'oklch(0.38 0.105 38)'
    ),
    dark: accentPatch(
      'oklch(0.71 0.145 40)',
      'oklch(0.15 0.025 38)',
      'oklch(0.255 0.04 40)',
      'oklch(0.84 0.10 42)'
    ),
  },
  cyan: {
    light: accentPatch(
      'oklch(0.53 0.135 206)',
      'oklch(0.99 0 0)',
      'oklch(0.94 0.03 206)',
      'oklch(0.32 0.095 208)'
    ),
    dark: accentPatch(
      'oklch(0.75 0.13 204)',
      'oklch(0.13 0.025 220)',
      'oklch(0.24 0.04 208)',
      'oklch(0.84 0.095 204)'
    ),
  },
  ink: {
    light: {
      primary: 'oklch(0.16 0.006 250)',
      primaryForeground: 'oklch(0.99 0 0)',
      accent: 'oklch(0.945 0.004 250)',
      accentForeground: 'oklch(0.16 0.006 250)',
      ring: 'oklch(0.38 0.01 250)',
    },
    dark: {
      primary: 'oklch(0.95 0.003 250)',
      primaryForeground: 'oklch(0.11 0.004 250)',
      accent: 'oklch(0.23 0.006 250)',
      accentForeground: 'oklch(0.94 0.003 250)',
      ring: 'oklch(0.76 0.006 250)',
    },
  },
  glacier: {
    light: accentPatch(
      'oklch(0.54 0.165 245)',
      'oklch(0.99 0.004 240)',
      'oklch(0.94 0.032 240)',
      'oklch(0.34 0.115 245)'
    ),
    dark: accentPatch(
      'oklch(0.75 0.15 232)',
      'oklch(0.13 0.025 240)',
      'oklch(0.24 0.042 238)',
      'oklch(0.85 0.105 232)'
    ),
  },
  violet: {
    light: accentPatch(
      'oklch(0.52 0.19 282)',
      'oklch(0.99 0.004 282)',
      'oklch(0.94 0.035 282)',
      'oklch(0.34 0.13 282)'
    ),
    dark: accentPatch(
      'oklch(0.74 0.175 286)',
      'oklch(0.14 0.03 282)',
      'oklch(0.24 0.055 284)',
      'oklch(0.86 0.115 286)'
    ),
  },
  rose: {
    light: accentPatch(
      'oklch(0.55 0.155 8)',
      'oklch(0.99 0.004 12)',
      'oklch(0.942 0.032 12)',
      'oklch(0.36 0.11 8)'
    ),
    dark: accentPatch(
      'oklch(0.74 0.145 12)',
      'oklch(0.14 0.028 355)',
      'oklch(0.245 0.045 8)',
      'oklch(0.86 0.095 12)'
    ),
  },
};
