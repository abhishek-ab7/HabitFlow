import { create } from 'zustand';
import type { NotifierAdapter, NotifierOptions } from '@habitflow/core';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  description?: string;
}

export interface ToastStoreState {
  toasts: ToastMessage[];
  push: (toast: Omit<ToastMessage, 'id'> & { id?: string; durationMs?: number }) => string;
  dismiss: (id?: string) => void;
}

const DEFAULT_TOAST_DURATION_MS = 3500;
const MAX_VISIBLE_TOASTS = 5;

let toastSequence = 0;
const dismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearToastTimer(id: string): void {
  const timer = dismissTimers.get(id);
  if (timer) {
    clearTimeout(timer);
    dismissTimers.delete(id);
  }
}

export const useToastStore = create<ToastStoreState>((set, get) => ({
  toasts: [],

  push: (input) => {
    const id = input.id ?? `toast_${Date.now()}_${++toastSequence}`;
    clearToastTimer(id);

    const nextToast: ToastMessage = {
      id,
      type: input.type,
      message: input.message,
      description: input.description,
    };

    set((state) => {
      const filtered = state.toasts.filter((item) => item.id !== id);
      const trimmed = filtered.slice(-(MAX_VISIBLE_TOASTS - 1));
      return { toasts: [...trimmed, nextToast] };
    });

    const durationMs = input.durationMs ?? DEFAULT_TOAST_DURATION_MS;
    if (durationMs > 0) {
      const timer = setTimeout(() => {
        dismissTimers.delete(id);
        get().dismiss(id);
      }, durationMs);
      dismissTimers.set(id, timer);
    }

    return id;
  },

  dismiss: (id) => {
    if (!id) {
      for (const timer of dismissTimers.values()) {
        clearTimeout(timer);
      }
      dismissTimers.clear();
      set({ toasts: [] });
      return;
    }

    clearToastTimer(id);
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    }));
  },
}));

export function createAndroidNotifier(): NotifierAdapter {
  const pushWith = (
    type: ToastMessage['type'],
    message: string,
    options?: NotifierOptions
  ): void => {
    useToastStore.getState().push({
      id: options?.id,
      type,
      message,
      description: options?.description,
      durationMs: options?.durationMs,
    });
  };

  return {
    success: (message, options) => pushWith('success', message, options),
    error: (message, options) => pushWith('error', message, options),
    warning: (message, options) => pushWith('warning', message, options),
    info: (message, options) => pushWith('info', message, options),
    dismiss: (id) => useToastStore.getState().dismiss(id),
  };
}
