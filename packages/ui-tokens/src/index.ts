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
  DEFAULT_DESIGN_STYLE,
  DEFAULT_SIGNATURE_THEME,
  DESIGN_STYLES,
  DESIGN_STYLE_STORAGE_KEY,
  LEGACY_ACCENT_STORAGE_KEY,
  REDUCED_EFFECTS_STORAGE_KEY,
  SIGNATURE_THEMES,
  findMatchingSignatureTheme,
  getAccentOverrideById,
  getColorThemeById,
  getDesignStyleById,
  getSignatureThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  isValidDesignStyle,
  isValidSignatureTheme,
  resolveNativeTheme,
  resolveThemeTokens,
} from './themes';

export type {
  AccentOverrideDefinition,
  AccentOverrideId,
  ColorThemeDefinition,
  ColorThemeId,
  ColorThemePreview,
  DesignStyleDefinition,
  DesignStyleId,
  DomainKey,
  HabitCategoryKey,
  NativeThemeTokens,
  SignatureThemeDefinition,
  SignatureThemeId,
  SurfaceRole,
  ThemeMode,
  ThemeTokenKey,
  ThemeTokenMap,
} from './types';
