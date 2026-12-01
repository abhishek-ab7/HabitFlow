export const PACKAGE_NAME = '@habitflow/ui-tokens' as const;

export { oklchToHex } from './oklch';

export { CATEGORY_HEX, RADII, SPACING, SPRING_PRESETS } from './design-tokens';

export { ACCENT_PATCHES, BASE_DARK_TOKENS, BASE_LIGHT_TOKENS, THEME_PALETTES } from './theme-palettes';

export {
  ACCENT_OVERRIDES,
  ACCENT_OVERRIDE_STORAGE_KEY,
  COLOR_THEMES,
  COLOR_THEME_STORAGE_KEY,
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  LEGACY_ACCENT_STORAGE_KEY,
  getAccentOverrideById,
  getColorThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  resolveNativeTheme,
  resolveThemeTokens,
} from './themes';

export type {
  AccentOverrideDefinition,
  AccentOverrideId,
  ColorThemeDefinition,
  ColorThemeId,
  ColorThemePreview,
  HabitCategoryKey,
  NativeThemeTokens,
  ThemeMode,
  ThemeTokenKey,
  ThemeTokenMap,
} from './types';
