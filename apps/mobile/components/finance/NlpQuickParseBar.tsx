import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Cpu, Sparkles } from 'lucide-react-native';
import {
  parseOfflineExpenseText,
  type DebtRecord,
  type FinanceAccount,
  type FinanceCategory,
  type FinanceTransactionType,
  type MonthlyCommitment,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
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
  const { api, capabilities } = usePlatform();
  const transactions = useFinanceStore((s) => s.transactions);
  const rules = useFinanceStore((s) => s.financeCategorizationRules);

  const [nlpText, setNlpText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [isOfflineBadge, setIsOfflineBadge] = useState(false);

  const runOfflineFallback = (raw: string): boolean => {
    const offline = parseOfflineExpenseText(raw, {
      categories: activeCategories,
      accounts: activeAccounts,
      rules,
      existingTransactions: transactions,
      commitments,
    });
    if (!offline || offline.amount <= 0) {
      return false;
    }

    onApplyParsed({
      amount: String(offline.amount),
      title: offline.title || undefined,
      type: offline.type || undefined,
      date: offline.date || undefined,
      categoryId: offline.categoryId || undefined,
      accountId: offline.accountId || undefined,
    });
    setIsOfflineBadge(true);
    setParseNote('Parsed Offline (On-Device)');
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => undefined
    );
    return true;
  };

  const handleNlpParse = async () => {
    const raw = nlpText.trim();
    if (!raw || isParsing) return;
    setIsParsing(true);
    setParseNote(null);
    setIsOfflineBadge(false);
    void Haptics.selectionAsync().catch(() => undefined);

    try {
      if (!capabilities.isOnline()) {
        if (!runOfflineFallback(raw)) {
          setParseNote('Could not parse text offline. Enter details below.');
        }
        return;
      }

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

      const isGemini = res.source === 'gemini';
      setIsOfflineBadge(!isGemini);
      setParseNote(isGemini ? 'Auto-filled via Gemini AI' : 'Parsed Offline (On-Device)');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
    } catch {
      if (!runOfflineFallback(raw)) {
        setParseNote('Could not parse text automatically. Enter details below.');
      }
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
        isOfflineBadge ? (
          <View
            style={[
              styles.offlineBadge,
              { backgroundColor: `${tokens.warning}18`, borderColor: `${tokens.warning}50` },
            ]}
          >
            <Cpu size={12} color={tokens.warning} />
            <Text style={[styles.offlineBadgeText, { color: tokens.warning }]}>{parseNote}</Text>
          </View>
        ) : (
          <Text style={[styles.parseNote, { color: tokens.primary }]}>{parseNote}</Text>
        )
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
  offlineBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  offlineBadgeText: { fontSize: 11, fontWeight: '700' },
  input: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    height: 44,
    fontSize: 14,
  },
});
