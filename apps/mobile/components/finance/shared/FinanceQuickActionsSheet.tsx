import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Camera,
  ChevronRight,
  MessageSquareText,
  Plus,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react-native';
import { SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { ModalSheet } from '../../ui';

export interface FinanceQuickActionsSheetProps {
  visible: boolean;
  onClose: () => void;
  onAddTransaction: () => void;
  onOpenReceiptScanner: () => void;
  onOpenSmsImport: () => void;
  onOpenBudgetSheet: () => void;
  onOpenAskAi: () => void;
}

export function FinanceQuickActionsSheet({
  visible,
  onClose,
  onAddTransaction,
  onOpenReceiptScanner,
  onOpenSmsImport,
  onOpenBudgetSheet,
  onOpenAskAi,
}: FinanceQuickActionsSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();

  const actions = [
    {
      label: 'Add Transaction',
      subtitle: 'Log expense, income, transfer, or SIP',
      icon: Plus,
      onPress: onAddTransaction,
    },
    {
      label: 'Scan Receipt',
      subtitle: 'Extract merchant and total from a photo',
      icon: Camera,
      onPress: onOpenReceiptScanner,
    },
    {
      label: 'Auto-SMS Import',
      subtitle: 'Parse bank and UPI debit alerts',
      icon: MessageSquareText,
      onPress: onOpenSmsImport,
    },
    {
      label: 'Monthly Budgets',
      subtitle: 'Set overall cap and category limits',
      icon: SlidersHorizontal,
      onPress: onOpenBudgetSheet,
    },
    {
      label: 'Ask Finances AI',
      subtitle: 'Query spending, cards, and trends',
      icon: Sparkles,
      onPress: onOpenAskAi,
    },
  ];

  const handleSelect = (action: () => void) => {
    void Haptics.selectionAsync().catch(() => undefined);
    onClose();
    action();
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Finance Actions"
      subtitle="Quick capture, budgets, and AI tools"
    >
      <View style={styles.list}>
        {actions.map((item, idx) => {
          const Icon = item.icon;
          return (
            <Pressable
              key={item.label}
              onPress={() => handleSelect(item.onPress)}
              accessibilityRole="button"
              android_ripple={{ color: tokens.accent }}
              style={[
                styles.row,
                idx > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tokens.border } : null,
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: tokens.muted }]}>
                <Icon size={17} color={tokens.primary} />
              </View>
              <View style={styles.textCol}>
                <Text style={[styles.label, { color: tokens.foreground }]}>{item.label}</Text>
                <Text style={[styles.subtitle, { color: tokens.mutedForeground }]} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
              <ChevronRight size={16} color={tokens.mutedForeground} />
            </Pressable>
          );
        })}
      </View>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 13,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 12,
  },
});
