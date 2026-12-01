import { useCallback, useEffect, useMemo } from 'react';
import { usePlatform } from '../platform-context';
import { usePomodoroStore, type PomodoroMode } from '../stores/pomodoro-store';

export function formatPomodoroTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function usePomodoroController() {
  const { sensory, notifier, capabilities } = usePlatform();

  const mode = usePomodoroStore((s) => s.mode);
  const timeLeft = usePomodoroStore((s) => s.timeLeft);
  const duration = usePomodoroStore((s) => s.duration);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const activeTaskId = usePomodoroStore((s) => s.activeTaskId);
  const activeTaskTitle = usePomodoroStore((s) => s.activeTaskTitle);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const pendingUrgeReflection = usePomodoroStore((s) => s.pendingUrgeReflection);
  const lastCompletedMode = usePomodoroStore((s) => s.lastCompletedMode);

  const startTimer = usePomodoroStore((s) => s.startTimer);
  const startPresetTimer = usePomodoroStore((s) => s.startPresetTimer);
  const startGymRestTimer = usePomodoroStore((s) => s.startGymRestTimer);
  const startUrgeTimer = usePomodoroStore((s) => s.startUrgeTimer);
  const resolveUrgeReflection = usePomodoroStore((s) => s.resolveUrgeReflection);
  const pauseTimer = usePomodoroStore((s) => s.pauseTimer);
  const resumeTimer = usePomodoroStore((s) => s.resumeTimer);
  const resetTimer = usePomodoroStore((s) => s.resetTimer);
  const tick = usePomodoroStore((s) => s.tick);
  const syncFromClock = usePomodoroStore((s) => s.syncFromClock);
  const setMode = usePomodoroStore((s) => s.setMode);
  const adjustDuration = usePomodoroStore((s) => s.adjustDuration);

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isRunning, tick]);

  useEffect(() => {
    const unsubscribe = capabilities.onForegroundResume(() => {
      syncFromClock(Date.now());
    });
    return unsubscribe;
  }, [capabilities, syncFromClock]);

  const toggleRun = useCallback(() => {
    sensory.trigger('toggle');
    if (isRunning) pauseTimer();
    else resumeTimer();
  }, [isRunning, pauseTimer, resumeTimer, sensory]);

  const handleReset = useCallback(() => {
    sensory.trigger('tap');
    resetTimer();
  }, [resetTimer, sensory]);

  const handleSelectMode = useCallback(
    (nextMode: PomodoroMode) => {
      sensory.trigger('tap');
      setMode(nextMode);
    },
    [setMode, sensory]
  );

  const handleStartTask = useCallback(
    (taskId: string, title: string) => {
      sensory.trigger('success');
      startTimer(taskId, title);
      notifier.info(`Focus started: ${title}`);
    },
    [startTimer, sensory, notifier]
  );

  const progressPct = useMemo(() => {
    if (duration <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round(((duration - timeLeft) / duration) * 100)));
  }, [duration, timeLeft]);

  return {
    mode,
    timeLeft,
    formattedTime: formatPomodoroTime(timeLeft),
    duration,
    progressPct,
    isRunning,
    activeTaskId,
    activeTaskTitle,
    completedSessions,
    pendingUrgeReflection,
    lastCompletedMode,
    toggleRun,
    handleReset,
    handleSelectMode,
    handleStartTask,
    startPresetTimer,
    startGymRestTimer,
    startUrgeTimer,
    resolveUrgeReflection,
    adjustDuration,
    syncFromClock,
  };
}
