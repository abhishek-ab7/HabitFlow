import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as NavigationBar from 'expo-navigation-bar';
import type { AccentTheme } from '@habitflow/core';
import { hasControllersRuntime, useUserSettingsStore } from '@habitflow/controllers';
import {
  DEFAULT_ACCENT_OVERRIDE,
  DEFAULT_COLOR_THEME,
  getColorThemeById,
  isValidAccentOverride,
  isValidColorTheme,
  resolveNativeTheme,
  type AccentOverrideId,
  type ColorThemeId,
  type NativeThemeTokens,
  type ThemeMode,
} from '@habitflow/ui-tokens';

export interface AppThemeContextValue {
  themeId: ColorThemeId;
  mode: ThemeMode;
  accentId: AccentOverrideId;
  isDark: boolean;
  tokens: NativeThemeTokens;
  setThemeId: (next: ColorThemeId) => Promise<void>;
  setMode: (next: ThemeMode) => Promise<void>;
  setAccentId: (next: AccentOverrideId) => Promise<void>;
  toggleMode: () => Promise<void>;
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function resolveInitialThemeId(storeThemeId: string): ColorThemeId {
  return isValidColorTheme(storeThemeId) ? storeThemeId : DEFAULT_COLOR_THEME;
}

function resolveInitialMode(storeMode: string): ThemeMode {
  return storeMode === 'light' ? 'light' : 'dark';
}

function resolveInitialAccent(storeAccentId: string): AccentOverrideId {
  return isValidAccentOverride(storeAccentId) ? storeAccentId : DEFAULT_ACCENT_OVERRIDE;
}

export function ThemeProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const storeThemeId = useUserSettingsStore((s) => s.themeId);
  const storeMode = useUserSettingsStore((s) => s.mode);
  const storeAccentId = useUserSettingsStore((s) => s.accentId);
  const storeSetThemeId = useUserSettingsStore((s) => s.setThemeId);
  const storeSetMode = useUserSettingsStore((s) => s.setMode);
  const storeSetAccentId = useUserSettingsStore((s) => s.setAccentId);

  const [themeId, setLocalThemeId] = useState<ColorThemeId>(() => resolveInitialThemeId(storeThemeId));
  const [mode, setLocalMode] = useState<ThemeMode>(() => resolveInitialMode(storeMode));
  const [accentId, setLocalAccentId] = useState<AccentOverrideId>(() => resolveInitialAccent(storeAccentId));

  useEffect(() => {
    if (isValidColorTheme(storeThemeId)) {
      setLocalThemeId(storeThemeId);
    }
  }, [storeThemeId]);

  useEffect(() => {
    if (storeMode === 'light' || storeMode === 'dark') {
      setLocalMode(storeMode);
    }
  }, [storeMode]);

  useEffect(() => {
    if (isValidAccentOverride(storeAccentId)) {
      setLocalAccentId(storeAccentId);
    }
  }, [storeAccentId]);

  const tokens = useMemo(
    () => resolveNativeTheme(themeId, mode, accentId),
    [themeId, mode, accentId]
  );

  const isDark = mode === 'dark';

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
    async (next: ThemeMode) => {
      setLocalMode(next);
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
        await storeSetAccentId(next as AccentTheme);
      } catch {
        // Keep local accent active even if persistence fails.
      }
    },
    [storeSetAccentId]
  );

  const toggleMode = useCallback(async () => {
    await setMode(isDark ? 'light' : 'dark');
  }, [isDark, setMode]);

  const value = useMemo<AppThemeContextValue>(
    () => ({
      themeId,
      mode,
      accentId,
      isDark,
      tokens,
      setThemeId,
      setMode,
      setAccentId,
      toggleMode,
    }),
    [themeId, mode, accentId, isDark, tokens, setThemeId, setMode, setAccentId, toggleMode]
  );

  return (
    <AppThemeContext.Provider value={value}>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={tokens.background} translucent={false} />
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
