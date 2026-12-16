import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import { hasControllersRuntime, useUserSettingsStore } from '@habitflow/controllers';
import {
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  DEFAULT_DESIGN_STYLE,
  DEFAULT_SIGNATURE_THEME,
  findMatchingSignatureTheme,
  getColorThemeById,
  getSignatureThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  isValidDesignStyle,
  resolveNativeTheme,
  type AccentOverrideId,
  type ColorThemeId,
  type DesignStyleId,
  type DomainKey,
  type NativeThemeTokens,
  type SignatureThemeId,
  type ThemeMode,
} from '@habitflow/ui-tokens';
import {
  resolveAllDomainAccents,
  resolveMaterialRecipe,
  type NativeMaterialRecipe,
} from './material-engine';

export type ThemeModePreference = 'light' | 'dark' | 'system';

export interface AppThemeContextValue {
  themeId: ColorThemeId;
  mode: ThemeMode;
  modePreference: ThemeModePreference;
  accentId: AccentOverrideId;
  designStyle: DesignStyleId;
  reducedEffects: boolean;
  activeSignatureTheme: SignatureThemeId | null;
  isDark: boolean;
  tokens: NativeThemeTokens;
  material: NativeMaterialRecipe;
  domainAccents: Record<DomainKey, string>;
  setThemeId: (next: ColorThemeId) => Promise<void>;
  setMode: (next: ThemeModePreference) => Promise<void>;
  setAccentId: (next: AccentOverrideId) => Promise<void>;
  setDesignStyle: (next: DesignStyleId) => Promise<void>;
  setReducedEffects: (next: boolean) => Promise<void>;
  applySignatureTheme: (id: SignatureThemeId) => Promise<void>;
  resetAppearance: () => Promise<void>;
  toggleMode: () => Promise<void>;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function resolveInitialThemeId(storeThemeId: string): ColorThemeId {
  return isValidColorTheme(storeThemeId) ? storeThemeId : DEFAULT_COLOR_THEME;
}

function resolveInitialModePref(storeMode: string): ThemeModePreference {
  if (storeMode === 'light' || storeMode === 'dark' || storeMode === 'system') {
    return storeMode;
  }
  return 'system';
}

function resolveInitialAccent(storeAccentId: string): AccentOverrideId {
  return isValidAccentOverride(storeAccentId) ? storeAccentId : DEFAULT_ACCENT_OVERRIDE;
}

function resolveInitialDesignStyle(storeStyleId: string): DesignStyleId {
  return isValidDesignStyle(storeStyleId) ? storeStyleId : DEFAULT_DESIGN_STYLE;
}

export function ThemeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const systemScheme = useColorScheme();

  const storeThemeId = useUserSettingsStore((s) => s.themeId);
  const storeMode = useUserSettingsStore((s) => s.mode);
  const storeAccentId = useUserSettingsStore((s) => s.accentId);
  const storeDesignStyle = useUserSettingsStore((s) => s.designStyle);
  const storeReducedEffects = useUserSettingsStore((s) => s.reducedEffects);

  const storeSetThemeId = useUserSettingsStore((s) => s.setThemeId);
  const storeSetMode = useUserSettingsStore((s) => s.setMode);
  const storeSetAccentId = useUserSettingsStore((s) => s.setAccentId);
  const storeSetDesignStyle = useUserSettingsStore((s) => s.setDesignStyle);
  const storeSetReducedEffects = useUserSettingsStore((s) => s.setReducedEffects);

  const [themeId, setLocalThemeId] = useState<ColorThemeId>(() => resolveInitialThemeId(storeThemeId));
  const [modePreference, setLocalModePref] = useState<ThemeModePreference>(() =>
    resolveInitialModePref(storeMode)
  );
  const [accentId, setLocalAccentId] = useState<AccentOverrideId>(() =>
    resolveInitialAccent(storeAccentId)
  );
  const [designStyle, setLocalDesignStyle] = useState<DesignStyleId>(() =>
    resolveInitialDesignStyle(storeDesignStyle)
  );
  const [reducedEffects, setLocalReducedEffects] = useState<boolean>(() =>
    Boolean(storeReducedEffects)
  );

  useEffect(() => {
    if (isValidColorTheme(storeThemeId)) {
      setLocalThemeId(storeThemeId);
    }
  }, [storeThemeId]);

  useEffect(() => {
    if (storeMode === 'light' || storeMode === 'dark' || storeMode === 'system') {
      setLocalModePref(storeMode);
    }
  }, [storeMode]);

  useEffect(() => {
    if (isValidAccentOverride(storeAccentId)) {
      setLocalAccentId(storeAccentId);
    }
  }, [storeAccentId]);

  useEffect(() => {
    if (isValidDesignStyle(storeDesignStyle)) {
      setLocalDesignStyle(storeDesignStyle);
    }
  }, [storeDesignStyle]);

  useEffect(() => {
    setLocalReducedEffects(Boolean(storeReducedEffects));
  }, [storeReducedEffects]);

  const mode: ThemeMode = useMemo(() => {
    if (modePreference === 'system') {
      return systemScheme === 'light' ? 'light' : 'dark';
    }
    return modePreference;
  }, [modePreference, systemScheme]);

  const isDark = mode === 'dark';

  const tokens = useMemo(
    () => resolveNativeTheme(themeId, mode, accentId),
    [themeId, mode, accentId]
  );

  const material = useMemo(
    () => resolveMaterialRecipe(designStyle, tokens, isDark, reducedEffects),
    [designStyle, tokens, isDark, reducedEffects]
  );

  const domainAccents = useMemo(
    () => resolveAllDomainAccents(tokens, isDark),
    [tokens, isDark]
  );

  const activeSignatureTheme = useMemo(
    () => findMatchingSignatureTheme(designStyle, themeId, accentId),
    [designStyle, themeId, accentId]
  );

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const def = getColorThemeById(themeId);
    const navBg = isDark ? def.themeColorDark : def.themeColorLight;
    NavigationBar.setBackgroundColorAsync(navBg).catch(() => undefined);
    NavigationBar.setButtonStyleAsync(isDark ? 'light' : 'dark').catch(() => undefined);
  }, [themeId, isDark]);

  const setThemeId = useCallback(
    async (next: ColorThemeId) => {
      setLocalThemeId(next);
      if (!hasControllersRuntime()) return;
      try {
        await storeSetThemeId(next);
      } catch {
        // Keep local theme active even if persistence fails.
      }
    },
    [storeSetThemeId]
  );

  const setMode = useCallback(
    async (next: ThemeModePreference) => {
      setLocalModePref(next);
      if (!hasControllersRuntime()) return;
      try {
        await storeSetMode(next);
      } catch {
        // Keep local mode active even if persistence fails.
      }
    },
    [storeSetMode]
  );

  const setAccentId = useCallback(
    async (next: AccentOverrideId) => {
      setLocalAccentId(next);
      if (!hasControllersRuntime()) return;
      try {
        await storeSetAccentId(next);
      } catch {
        // Keep local accent active even if persistence fails.
      }
    },
    [storeSetAccentId]
  );

  const setDesignStyle = useCallback(
    async (next: DesignStyleId) => {
      setLocalDesignStyle(next);
      if (!hasControllersRuntime()) return;
      try {
        await storeSetDesignStyle(next);
      } catch {
        // Keep local design style active even if persistence fails.
      }
    },
    [storeSetDesignStyle]
  );

  const setReducedEffects = useCallback(
    async (next: boolean) => {
      setLocalReducedEffects(next);
      if (!hasControllersRuntime()) return;
      try {
        await storeSetReducedEffects(next);
      } catch {
        // Keep local toggle active even if persistence fails.
      }
    },
    [storeSetReducedEffects]
  );

  const applySignatureTheme = useCallback(
    async (id: SignatureThemeId) => {
      const preset = getSignatureThemeById(id);
      await Promise.all([
        setDesignStyle(preset.styleId),
        setThemeId(preset.colorThemeId),
        setAccentId(preset.accentId),
      ]);
    },
    [setDesignStyle, setThemeId, setAccentId]
  );

  const resetAppearance = useCallback(async () => {
    const preset = getSignatureThemeById(DEFAULT_SIGNATURE_THEME);
    await Promise.all([
      setDesignStyle(preset.styleId),
      setThemeId(preset.colorThemeId),
      setAccentId(preset.accentId),
      setMode('system'),
      setReducedEffects(false),
    ]);
  }, [setDesignStyle, setThemeId, setAccentId, setMode, setReducedEffects]);

  const toggleMode = useCallback(async () => {
    await setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      themeId,
      mode,
      modePreference,
      accentId,
      designStyle,
      reducedEffects,
      activeSignatureTheme,
      isDark,
      tokens,
      material,
      domainAccents,
      setThemeId,
      setMode,
      setAccentId,
      setDesignStyle,
      setReducedEffects,
      applySignatureTheme,
      resetAppearance,
      toggleMode,
    }),
    [
      themeId,
      mode,
      modePreference,
      accentId,
      designStyle,
      reducedEffects,
      activeSignatureTheme,
      isDark,
      tokens,
      material,
      domainAccents,
      setThemeId,
      setMode,
      setAccentId,
      setDesignStyle,
      setReducedEffects,
      applySignatureTheme,
      resetAppearance,
      toggleMode,
    ]
  );

  return (
    <AppThemeContext.Provider value={value}>
      <StatusBar
        style={isDark ? 'light' : 'dark'}
        backgroundColor={tokens.background}
        translucent={false}
      />
      {children}
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used within a ThemeProvider');
  }
  return ctx;
}
