import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Sparkles } from 'lucide-react-native';
import type {
  DebtRecord,
  FinanceAccount,
  FinanceCategory,
  FinanceTransactionType,
  MonthlyCommitment,
} from '@habitflow/core';
import { usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui';

export interface ParsedExpenseApplyPayload {
  amount?: string;
  title?: string;
  type?: FinanceTransactionType;
  date?: string;
  categoryId?: string;
  accountId?: string;
}

export interface NlpQuickParseBarProps {
  activeCategories: FinanceCategory[];
  activeAccounts: FinanceAccount[];
  commitments: MonthlyCommitment[];
  debtRecords: DebtRecord[];
  onApplyParsed: (payload: ParsedExpenseApplyPayload) => void;
}

export function NlpQuickParseBar({
  activeCategories,
  activeAccounts,
  commitments,
  debtRecords,
  onApplyParsed,
}: NlpQuickParseBarProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api } = usePlatform();

  const [nlpText, setNlpText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseNote, setParseNote] = useState<string | null>(null);

  const handleNlpParse = async () => {
    const raw = nlpText.trim();
    if (!raw || isParsing) return;
    setIsParsing(true);
    setParseNote(null);
    void Haptics.selectionAsync().catch(() => undefined);

    try {
      const res = await api.parseExpense({
        rawText: raw,
        categories: activeCategories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          subcategories: c.subcategories,
        })),
        accounts: activeAccounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
        commitments: commitments
          .filter((c) => c.isActive && !c.deletedAt)
          .map((c) => ({ id: c.id, title: c.title, recipientName: c.recipientName })),
        debts: debtRecords
          .filter((d) => d.status === 'active' && !d.deletedAt)
          .map((d) => ({
            id: d.id,
            personName: d.personName,
            direction: d.direction,
            remainingAmount: d.remainingAmount,
          })),
      });

      const parsed = res.data;
      const catMatch = activeCategories.find(
        (c) => c.slug.toLowerCase() === parsed.categorySlug.toLowerCase()
      );
      const accMatch = activeAccounts.find((a) => a.type === parsed.paymentMethodType);

      onApplyParsed({
        amount: parsed.amount > 0 ? String(parsed.amount) : undefined,
        title: parsed.title || undefined,
        type: parsed.type || undefined,
        date: parsed.date || undefined,
        categoryId: catMatch?.id,
        accountId: accMatch?.id,
      });

      setParseNote(`Auto-filled via ${res.source === 'gemini' ? 'Gemini AI' : 'Local Parser'}`);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch {
      setParseNote('Could not parse text automatically. Enter details below.');
    } finally {
      setIsParsing(false);
    }
  };

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: tokens.mutedForeground }]}>1-Tap NLP Quick Parse</Text>
      <View style={styles.nlpRow}>
        <TextInput
          value={nlpText}
          onChangeText={setNlpText}
          placeholder='e.g. "Paid 450 Swiggy dinner via UPI"'
          placeholderTextColor={tokens.mutedForeground}
          style={[
            styles.input,
            styles.flex,
            { backgroundColor: tokens.cardElevated, borderColor: tokens.border, color: tokens.foreground },
          ]}
        />
        <Button
          label="Parse"
          size="md"
          variant="secondary"
          loading={isParsing}
          disabled={!nlpText.trim()}
          leftIcon={<Sparkles size={14} color={tokens.primary} />}
          onPress={() => void handleNlpParse()}
        />
      </View>
      {parseNote ? (
        <Text style={[styles.parseNote, { color: tokens.primary }]}>{parseNote}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  nlpRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  parseNote: { fontSize: 11, fontWeight: '600' },
  input: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 44,
    fontSize: 14,
  },
});
