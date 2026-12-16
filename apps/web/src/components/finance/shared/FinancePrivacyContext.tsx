'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatINR } from '@/lib/stores/finance-store';
import { cn } from '@/lib/utils';

const PRIVATE_MODE_STORAGE_KEY = 'habitflow:finance-private-mode';

interface FinancePrivacyContextValue {
  isPrivate: boolean;
  togglePrivate: () => void;
}

const DEFAULT_PRIVACY_CONTEXT: FinancePrivacyContextValue = {
  isPrivate: false,
  togglePrivate: () => {},
};

const FinancePrivacyContext = createContext<FinancePrivacyContextValue>(DEFAULT_PRIVACY_CONTEXT);

export function FinancePrivacyProvider({ children }: { children: React.ReactNode }) {
  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PRIVATE_MODE_STORAGE_KEY);
      if (saved === '1') setIsPrivate(true);
    } catch {
      // Ignore storage access failures
    }
  }, []);

  const togglePrivate = useCallback(() => {
    setIsPrivate((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(PRIVATE_MODE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage write failures
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ isPrivate, togglePrivate }), [isPrivate, togglePrivate]);

  return (
    <FinancePrivacyContext.Provider value={value}>
      {children}
    </FinancePrivacyContext.Provider>
  );
}

export function useFinancePrivacy(): FinancePrivacyContextValue {
  return useContext(FinancePrivacyContext);
}

interface FinanceAmountProps {
  value: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  maskedText?: string;
}

export function FinanceAmount({
  value,
  prefix = '',
  suffix = '',
  className,
  maskedText = '₹••••',
}: FinanceAmountProps) {
  const { isPrivate } = useFinancePrivacy();

  return (
    <span className={cn('font-sans tabular-nums', className)}>
      {isPrivate ? maskedText : `${prefix}${formatINR(value)}${suffix}`}
    </span>
  );
}
