import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  getControllersRuntime,
  hasControllersRuntime,
  usePlatform,
  usePomodoroStore,
  type PomodoroMode,
} from '@habitflow/controllers';
import {
  cancelScheduledTimerNotification,
  ensurePomodoroNotificationChannel,
  restoreAndSyncBackgroundTimer,
  syncBackgroundTimerWithStore,
} from '../../services/background-timer';
import { PomodoroPill } from './PomodoroPill';
import { PomodoroModal } from './PomodoroModal';

export function PomodoroFloatingHost({ compact = false }: { compact?: boolean }): React.JSX.Element | null {
  const { notifier } = usePlatform();
  const [modalOpen, setModalOpen] = useState(false);
  const restoredRef = useRef(false);

  const mode = usePomodoroStore((s) => s.mode);
  const timeLeft = usePomodoroStore((s) => s.timeLeft);
  const duration = usePomodoroStore((s) => s.duration);
  const isRunning = usePomodoroStore((s) => s.isRunning);
  const endsAt = usePomodoroStore((s) => s.endsAt);
  const activeTaskId = usePomodoroStore((s) => s.activeTaskId);
  const activeTaskTitle = usePomodoroStore((s) => s.activeTaskTitle);
  const urgeHabitName = usePomodoroStore((s) => s.urgeHabitName);
  const completedSessions = usePomodoroStore((s) => s.completedSessions);
  const pendingUrgeReflection = usePomodoroStore((s) => s.pendingUrgeReflection);

  const tick = usePomodoroStore((s) => s.tick);
  const pauseTimer = usePomodoroStore((s) => s.pauseTimer);
  const resumeTimer = usePomodoroStore((s) => s.resumeTimer);
  const resetTimer = usePomodoroStore((s) => s.resetTimer);
  const setMode = usePomodoroStore((s) => s.setMode);
  const adjustDuration = usePomodoroStore((s) => s.adjustDuration);
  const resolveUrgeReflection = usePomodoroStore((s) => s.resolveUrgeReflection);

  // Restore persisted background timer on boot & setup notification channel
  useEffect(() => {
    if (restoredRef.current || !hasControllersRuntime()) return;
    restoredRef.current = true;
    const { kv } = getControllersRuntime();
    void ensurePomodoroNotificationChannel();
    void restoreAndSyncBackgroundTimer(kv, Date.now());
  }, []);

  // Re-sync from wall clock on Android foreground resume
  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState !== 'active') return;
      if (hasControllersRuntime()) {
        const { kv } = getControllersRuntime();
        void restoreAndSyncBackgroundTimer(kv, Date.now());
      } else {
        usePomodoroStore.getState().syncFromClock(Date.now());
      }
    };
    const sub = AppState.addEventListener('change', handleAppState);
    return () => sub.remove();
  }, []);

  // 1-second tick interval while running
  useEffect(() => {
    if (!isRunning) return;
    const id = setInterval(() => {
      tick(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [isRunning, tick]);

  // Persist snapshot & schedule/cancel Android end notification when timer state changes
  useEffect(() => {
    if (!hasControllersRuntime()) return;
    const { kv } = getControllersRuntime();
    void syncBackgroundTimerWithStore(kv);
  }, [isRunning, endsAt, mode, activeTaskId]);

  // Auto-open modal when urge surf completes and requires reflection
  useEffect(() => {
    if (pendingUrgeReflection) {
      setModalOpen(true);
    }
  }, [pendingUrgeReflection]);

  const handleToggleRun = useCallback(() => {
    if (isRunning) {
      pauseTimer(Date.now());
    } else {
      resumeTimer(Date.now());
    }
  }, [isRunning, pauseTimer, resumeTimer]);

  const handleReset = useCallback(() => {
    resetTimer();
    if (hasControllersRuntime()) {
      void cancelScheduledTimerNotification(getControllersRuntime().kv);
    }
  }, [resetTimer]);

  const handleSelectMode = useCallback(
    (nextMode: PomodoroMode) => {
      setMode(nextMode);
      if (hasControllersRuntime()) {
        void cancelScheduledTimerNotification(getControllersRuntime().kv);
      }
    },
    [setMode]
  );

  const handleResolveUrge = useCallback(
    (outcome: 'passed' | 'gave_in') => {
      resolveUrgeReflection();
      if (outcome === 'passed') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        notifier.success('Urge surfed! Great self-control.');
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        notifier.info('Logged — reset and keep moving forward.');
      }
    },
    [resolveUrgeReflection, notifier]
  );

  const isVisible =
    isRunning ||
    pendingUrgeReflection ||
    timeLeft < duration ||
    Boolean(activeTaskId) ||
    modalOpen;

  if (!isVisible) return null;

  return (
    <>
      <PomodoroPill
        compact={compact}
        mode={mode}
        timeLeft={timeLeft}
        isRunning={isRunning}
        pendingUrgeReflection={pendingUrgeReflection}
        activeLabel={activeTaskTitle ?? urgeHabitName}
        onOpenModal={() => setModalOpen(true)}
        onToggleRun={handleToggleRun}
      />

      <PomodoroModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        mode={mode}
        timeLeft={timeLeft}
        duration={duration}
        isRunning={isRunning}
        completedSessions={completedSessions}
        activeTaskTitle={activeTaskTitle}
        urgeHabitName={urgeHabitName}
        pendingUrgeReflection={pendingUrgeReflection}
        onSelectMode={handleSelectMode}
        onToggleRun={handleToggleRun}
        onReset={handleReset}
        onAdjustDuration={adjustDuration}
        onResolveUrge={handleResolveUrge}
      />
    </>
  );
}
