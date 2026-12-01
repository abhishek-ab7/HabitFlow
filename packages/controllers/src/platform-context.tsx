import { createContext, useContext, type ReactNode } from 'react';
import type { HabitFlowApiClient } from '@habitflow/ai-contracts';
import type {
  NavAdapter,
  NotifierAdapter,
  PlatformCapabilitiesAdapter,
  SensoryAdapter,
} from '@habitflow/core';

export interface PlatformContextValue {
  notifier: NotifierAdapter;
  nav: NavAdapter;
  sensory: SensoryAdapter;
  api: HabitFlowApiClient;
  capabilities: PlatformCapabilitiesAdapter;
  triggerSync: () => Promise<void>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

export interface PlatformProviderProps {
  value: PlatformContextValue;
  children: ReactNode;
}

export function PlatformProvider({ value, children }: PlatformProviderProps) {
  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}

export function usePlatform(): PlatformContextValue {
  const ctx = useContext(PlatformContext);
  if (!ctx) {
    throw new Error('usePlatform() must be used within a <PlatformProvider>.');
  }
  return ctx;
}
