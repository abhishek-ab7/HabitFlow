export const PACKAGE_NAME = '@habitflow/controllers' as const;

// Runtime & DI Context
export {
  configureControllersRuntime,
  getControllersRuntime,
  hasControllersRuntime,
  resetControllersRuntime,
  resolveRuntimeUserId,
  notifyRuntimeSync,
  publishExternalMutation,
  type ControllersRuntime,
  type PomodoroCompleteInfo,
  type SyncTriggerDomain,
} from './runtime';

export {
  PlatformProvider,
  usePlatform,
  type PlatformContextValue,
  type PlatformProviderProps,
} from './platform-context';

// Zustand Domain Stores
export {
  useSyncStatusStore,
  type SyncStatusMode,
  type SyncStatusState,
} from './stores/sync-status-store';

export {
  useUserSettingsStore,
  type ThemeMode,
  type ModuleVisibility,
  type UserSettingsState,
} from './stores/user-settings-store';

export {
  useHabitStore,
  type TodayHabitProgress,
  type HabitStoreState,
} from './stores/habit-store';

export {
  useTaskStore,
  type TaskDueFilter,
  type TaskFilterState,
  type TaskStoreState,
} from './stores/task-store';

export {
  useGoalStore,
  type GoalStoreState,
} from './stores/goal-store';

export {
  useMoodStore,
  type MoodState,
} from './stores/mood-store';

export {
  usePomodoroStore,
  POMODORO_DURATIONS,
  type PomodoroMode,
  type PomodoroPresetOptions,
  type PomodoroState,
} from './stores/pomodoro-store';

export {
  useFinanceStore,
  type SafeToSpendSnapshot,
  type FinanceStoreState,
  type SplitTransactionWithFriendParams,
  type SplitTransactionWithFriendResult,
} from './stores/finance-store';

export {
  useFitnessStore,
  type FinishWorkoutDraftResult,
  type FitnessStoreState,
  type WorkoutDraftSaveStatus,
} from './stores/fitness-store';

export { commitFriendSplit, applyFriendSplitToState } from './stores/finance-split-helpers';

// Headless Controller Hooks
export { useFriendSplitDraft } from './hooks/useFriendSplitDraft';
export { useDashboardViewModel } from './hooks/useDashboardViewModel';
export {
  useQuickCaptureController,
  type QuickCaptureCommitSummary,
} from './hooks/useQuickCaptureController';
export {
  usePomodoroController,
  formatPomodoroTime,
} from './hooks/usePomodoroController';
export {
  useSmsImportController,
  type SmsImportCommitResult,
} from './hooks/useSmsImportController';
export { useFinanceOverviewController } from './hooks/useFinanceOverviewController';
export { useFitnessFuelController } from './hooks/useFitnessFuelController';
export { useLifeOsAnalytics } from './hooks/useLifeOsAnalytics';
export {
  useGeminiLiveController,
  type GeminiLiveStatus,
  type LiveActionLogEntry,
  type LiveAudioBridge,
  type LiveDomainStoresAdapter,
  type LiveTranscriptEntry,
  type UseGeminiLiveControllerOptions,
} from './hooks/useGeminiLiveController';

export { insertFinanceTransaction, mutateHabitCompletion } from './vault-mutations';
export { hydrateVaultStores, resetVaultStores } from './vault-stores';
