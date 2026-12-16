import { create } from 'zustand';
import {
  generateUuid,
  getNowIso,
  isFinanceModuleEnabled,
  isFitnessModuleEnabled,
  type AccentTheme,
  type UserSettings,
} from '@habitflow/core';
import { getControllersRuntime, resolveRuntimeUserId } from '../runtime';

export type ThemeMode = 'light' | 'dark' | 'system';

const KV_THEME_ID = 'habitflow_theme_id';
const KV_ACCENT_ID = 'habitflow_accent_id';
const KV_THEME_MODE = 'habitflow_theme_mode';
const KV_DESIGN_STYLE = 'habitflow_design_style';
const KV_REDUCED_EFFECTS = 'habitflow_reduced_effects';

const DEFAULT_THEME_ID = 'glacier-prism';
const DEFAULT_ACCENT_ID = 'theme';
const DEFAULT_DESIGN_STYLE = 'liquid-glass';
const LEGACY_ACCENT_THEMES = new Set<string>(['mint', 'cobalt', 'forest', 'ink']);

function buildDefaultSettings(userId: string): UserSettings {
  const now = getNowIso();
  return {
    id: generateUuid(),
    userId,
    theme: 'system',
    accent: 'mint',
    weekStartsOn: 1,
    showMotivationalQuotes: true,
    defaultCategory: 'health',
    createdAt: now,
    updatedAt: now,
    xp: 0,
    level: 1,
    gems: 0,
    streakShield: 1,
    soundEnabled: true,
    hapticsEnabled: true,
    showTasks: true,
    showGoals: true,
    showMilestones: true,
    showFinance: true,
    showFitness: true,
    habitOnlyMode: false,
  };
}

function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.max(0, xp) / 100) + 1);
}

export interface ModuleVisibility {
  habitOnlyMode: boolean;
  showFitness: boolean;
  showFinance: boolean;
  showTasks: boolean;
  showGoals: boolean;
  showMilestones: boolean;
}

export interface UserSettingsState {
  settings: UserSettings | null;
  themeId: string;
  accentId: string;
  mode: ThemeMode;
  designStyle: string;
  reducedEffects: boolean;
  isLoading: boolean;
  error: string | null;

  loadSettings: () => Promise<UserSettings>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings>;
  setThemeId: (themeId: string) => Promise<void>;
  setAccentId: (accentId: string) => Promise<void>;
  setMode: (mode: ThemeMode) => Promise<void>;
  setDesignStyle: (designStyle: string) => Promise<void>;
  setReducedEffects: (reduced: boolean) => Promise<void>;
  setModuleVisibility: (patch: Partial<ModuleVisibility>) => Promise<UserSettings>;
  awardXp: (deltaXp: number, bonusGems?: number) => Promise<UserSettings>;
  addGems: (deltaGems: number) => Promise<UserSettings>;
  adjustStreakShield: (delta: number) => Promise<UserSettings>;
  getModuleVisibility: () => ModuleVisibility;
  resetStore: () => void;
}

export const useUserSettingsStore = create<UserSettingsState>((set, get) => ({
  settings: null,
  themeId: DEFAULT_THEME_ID,
  accentId: DEFAULT_ACCENT_ID,
  mode: 'system',
  designStyle: DEFAULT_DESIGN_STYLE,
  reducedEffects: false,
  isLoading: false,
  error: null,

  loadSettings: async () => {
    set({ isLoading: true, error: null });
    try {
      const { db, kv } = getControllersRuntime();
      const userId = resolveRuntimeUserId();
      const table = db.getTable<UserSettings>('userSettings');
      const rows = await table.whereEquals('userId', userId);
      let current = rows[0];
      if (!current) {
        current = buildDefaultSettings(userId);
        await table.add(current);
      }

      const [savedThemeId, savedAccentId, savedMode, savedDesignStyle, savedReducedEffects] =
        await Promise.all([
          Promise.resolve(kv.getItem(KV_THEME_ID)),
          Promise.resolve(kv.getItem(KV_ACCENT_ID)),
          Promise.resolve(kv.getItem(KV_THEME_MODE)),
          Promise.resolve(kv.getItem(KV_DESIGN_STYLE)),
          Promise.resolve(kv.getItem(KV_REDUCED_EFFECTS)),
        ]);

      const themeId = savedThemeId && savedThemeId !== 'aurora' ? savedThemeId : DEFAULT_THEME_ID;
      const accentId = savedAccentId || DEFAULT_ACCENT_ID;
      const mode = (savedMode as ThemeMode) || current.theme || 'system';
      const designStyle = savedDesignStyle || DEFAULT_DESIGN_STYLE;
      const reducedEffects = savedReducedEffects === 'true';

      set({
        settings: current,
        themeId,
        accentId,
        mode,
        designStyle,
        reducedEffects,
        isLoading: false,
      });
      return current;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load settings';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  updateSettings: async (patch) => {
    const { db } = getControllersRuntime();
    const table = db.getTable<UserSettings>('userSettings');
    const existing = get().settings ?? (await get().loadSettings());
    const now = getNowIso();
    const updated: UserSettings = {
      ...existing,
      ...patch,
      updatedAt: now,
    };

    await table.update(existing.id, { ...patch, updatedAt: now });
    set({
      settings: updated,
      mode: updated.theme ?? get().mode,
    });
    return updated;
  },

  setThemeId: async (themeId) => {
    const { kv } = getControllersRuntime();
    await Promise.resolve(kv.setItem(KV_THEME_ID, themeId));
    set({ themeId });
  },

  setAccentId: async (accentId) => {
    const { kv } = getControllersRuntime();
    await Promise.resolve(kv.setItem(KV_ACCENT_ID, accentId));
    set({ accentId });
    if (get().settings && LEGACY_ACCENT_THEMES.has(accentId)) {
      await get().updateSettings({ accent: accentId as AccentTheme });
    }
  },

  setMode: async (mode) => {
    const { kv } = getControllersRuntime();
    await Promise.resolve(kv.setItem(KV_THEME_MODE, mode));
    set({ mode });
    if (get().settings) {
      await get().updateSettings({ theme: mode });
    }
  },

  setDesignStyle: async (designStyle) => {
    const { kv } = getControllersRuntime();
    await Promise.resolve(kv.setItem(KV_DESIGN_STYLE, designStyle));
    set({ designStyle });
  },

  setReducedEffects: async (reducedEffects) => {
    const { kv } = getControllersRuntime();
    await Promise.resolve(kv.setItem(KV_REDUCED_EFFECTS, reducedEffects ? 'true' : 'false'));
    set({ reducedEffects });
  },

  setModuleVisibility: async (patch) => {
    return get().updateSettings(patch);
  },

  awardXp: async (deltaXp, bonusGems = 0) => {
    const current = get().settings ?? (await get().loadSettings());
    const nextXp = Math.max(0, (current.xp ?? 0) + deltaXp);
    const nextLevel = computeLevelFromXp(nextXp);
    const nextGems = Math.max(0, (current.gems ?? 0) + bonusGems);
    return get().updateSettings({ xp: nextXp, level: nextLevel, gems: nextGems });
  },

  addGems: async (deltaGems) => {
    const current = get().settings ?? (await get().loadSettings());
    const nextGems = Math.max(0, (current.gems ?? 0) + deltaGems);
    return get().updateSettings({ gems: nextGems });
  },

  adjustStreakShield: async (delta) => {
    const current = get().settings ?? (await get().loadSettings());
    const nextShield = Math.max(0, (current.streakShield ?? 0) + delta);
    return get().updateSettings({ streakShield: nextShield });
  },

  getModuleVisibility: () => {
    const s = get().settings;
    const habitOnlyMode = Boolean(s?.habitOnlyMode);
    return {
      habitOnlyMode,
      showFitness: isFitnessModuleEnabled(s),
      showFinance: isFinanceModuleEnabled(s),
      showTasks: !habitOnlyMode && s?.showTasks !== false,
      showGoals: !habitOnlyMode && s?.showGoals !== false,
      showMilestones: !habitOnlyMode && s?.showMilestones !== false,
    };
  },

  resetStore: () =>
    set({
      settings: null,
      themeId: DEFAULT_THEME_ID,
      accentId: DEFAULT_ACCENT_ID,
      mode: 'system',
      designStyle: DEFAULT_DESIGN_STYLE,
      reducedEffects: false,
      isLoading: false,
      error: null,
    }),
}));
