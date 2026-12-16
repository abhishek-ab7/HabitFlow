import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { formatInr } from '../finance-format';

const PRIVATE_MODE_KEY = 'habitflow_finance_private_mode';

interface FinancePrivacyContextValue {
  isPrivate: boolean;
  togglePrivate: () => void;
}

const DEFAULT_CONTEXT: FinancePrivacyContextValue = {
  isPrivate: false,
  togglePrivate: () => {},
};

const FinancePrivacyContext = createContext<FinancePrivacyContextValue>(DEFAULT_CONTEXT);

export function FinancePrivacyProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [isPrivate, setIsPrivate] = useState(false);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync(PRIVATE_MODE_KEY)
      .then((val) => {
        if (active && val === '1') setIsPrivate(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const togglePrivate = useCallback(() => {
    setIsPrivate((prev) => {
      const next = !prev;
      SecureStore.setItemAsync(PRIVATE_MODE_KEY, next ? '1' : '0').catch(() => undefined);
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

export interface FinanceAmountProps {
  value: number;
  prefix?: string;
  suffix?: string;
  showDecimals?: boolean;
  maskedText?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}

export function FinanceAmount({
  value,
  prefix = '',
  suffix = '',
  showDecimals = false,
  maskedText = '₹••••',
  style,
  numberOfLines,
}: FinanceAmountProps): React.JSX.Element {
  const { isPrivate } = useFinancePrivacy();

  return (
    <Text
      numberOfLines={numberOfLines}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
    >
      {isPrivate ? maskedText : `${prefix}${formatInr(value, showDecimals)}${suffix}`}
    </Text>
  );
}
