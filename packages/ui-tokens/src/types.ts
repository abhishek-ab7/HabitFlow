export type ThemeMode = 'light' | 'dark';

export type ColorThemeId =
  | 'obsidian-mint'
  | 'warm-stone-forest'
  | 'monochrome-cobalt'
  | 'nordic-amber'
  | 'sandstone-terracotta'
  | 'deep-sea-cyan';

export type AccentOverrideId =
  | 'theme'
  | 'mint'
  | 'forest'
  | 'cobalt'
  | 'amber'
  | 'terracotta'
  | 'cyan'
  | 'ink';

export type HabitCategoryKey =
  | 'health'
  | 'work'
  | 'learning'
  | 'personal'
  | 'finance'
  | 'relationships';

export interface ThemeTokenMap {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  cardElevated: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  border: string;
  input: string;
  ring: string;
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  info: string;
  infoForeground: string;
  rest: string;
  restForeground: string;
  invest: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
  categoryHealth: string;
  categoryWork: string;
  categoryLearning: string;
  categoryPersonal: string;
  categoryFinance: string;
  categoryRelationships: string;
}

export type ThemeTokenKey = keyof ThemeTokenMap;

export type NativeThemeTokens = Record<ThemeTokenKey, string>;

export interface ColorThemePreview {
  bg: string;
  card: string;
  border: string;
  primary: string;
  secondary: string;
}

export interface ColorThemeDefinition {
  id: ColorThemeId;
  name: string;
  tagline: string;
  lightPreview: ColorThemePreview;
  darkPreview: ColorThemePreview;
  themeColorLight: string;
  themeColorDark: string;
  light: ThemeTokenMap;
  dark: ThemeTokenMap;
}

export interface AccentOverrideDefinition {
  id: AccentOverrideId;
  label: string;
  swatchLight: string;
  swatchDark: string;
  light: Partial<ThemeTokenMap>;
  dark: Partial<ThemeTokenMap>;
}
