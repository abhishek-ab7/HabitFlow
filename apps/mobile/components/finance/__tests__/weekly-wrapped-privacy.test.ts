import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  Animated: { Value: vi.fn(), timing: vi.fn(() => ({ start: vi.fn() })), View: 'View' },
  Modal: 'Modal',
  PanResponder: { create: vi.fn(() => ({ panHandlers: {} })) },
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  Share: { share: vi.fn() },
  StyleSheet: { create: <T>(s: T) => s, hairlineWidth: 1 },
  Text: 'Text',
  View: 'View',
}));

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

vi.mock('@react-native-community/netinfo', () => ({
  default: { fetch: vi.fn(async () => ({ isConnected: false, isInternetReachable: false })) },
}));

vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn(async () => undefined),
  notificationAsync: vi.fn(async () => undefined),
  NotificationFeedbackType: { Success: 'success' },
}));

vi.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }));

vi.mock('@habitflow/controllers', () => ({
  getControllersRuntime: vi.fn(),
  hasControllersRuntime: vi.fn(() => false),
  useFinanceStore: vi.fn(),
  useFitnessStore: vi.fn(),
  useGoalStore: vi.fn(),
  useHabitStore: vi.fn(),
  usePlatform: vi.fn(),
  useUserSettingsStore: vi.fn(),
}));

vi.mock('../../../theme/ThemeProvider', () => ({
  useAppTheme: () => ({ tokens: {} }),
}));

vi.mock('../../ui', () => ({
  Button: 'Button',
  Card: 'Card',
  Chip: 'Chip',
}));

vi.mock('../shared/FinancePrivacyContext', () => ({
  useFinancePrivacy: () => ({ isPrivate: false, togglePrivate: vi.fn() }),
}));

import { maskWrappedText } from '../WeeklyWrappedSheet';

describe('maskWrappedText (Weekly Wrapped Slide 5 privacy redaction)', () => {
  it('redacts embedded rupee amounts in insights, watchouts, and AI takeaways when masked is true', () => {
    const insight = 'You cut spending by 20% (₹1,200) vs last week.';
    const sipInsight = 'Invested ₹10,000 toward long-term compounding.';
    const watchout = 'Junk & fast-food orders hit ₹1,450.50 this week.';
    const aiTakeaway = 'Keeping dining under ₹ 2,500 saved you ₹800 compared to last week.';

    expect(maskWrappedText(insight, true)).toBe(
      'You cut spending by 20% (₹••••) vs last week.'
    );
    expect(maskWrappedText(sipInsight, true)).toBe(
      'Invested ₹•••• toward long-term compounding.'
    );
    expect(maskWrappedText(watchout, true)).toBe(
      'Junk & fast-food orders hit ₹•••• this week.'
    );
    expect(maskWrappedText(aiTakeaway, true)).toBe(
      'Keeping dining under ₹•••• saved you ₹•••• compared to last week.'
    );
  });

  it('preserves text verbatim when masked is false', () => {
    const insight = 'Logged ₹1,25,000 across 14 transactions this week.';
    expect(maskWrappedText(insight, false)).toBe(insight);
  });
});
