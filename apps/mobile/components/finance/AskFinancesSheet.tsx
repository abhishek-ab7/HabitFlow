import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Send, Sparkles, WifiOff } from 'lucide-react-native';
import {
  buildDeterministicFinanceAnswer,
  sanitizeFinanceContextForAi,
  type MonthlyFinanceSummary,
  type NetWorthSummaryResult,
} from '@habitflow/core';
import { useFinanceStore, usePlatform } from '@habitflow/controllers';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';
import { useFinanceAccess } from '../security/BiometricFinanceGate';
import { Button, Chip, ModalSheet } from '../ui';
import { buildFinanceQaContext } from './finance-format';

interface QaMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: 'gemini' | 'local';
}

const SUGGESTED_PROMPTS = [
  'Can I afford ₹5,000 this week?',
  'Top spending categories this month',
  'Upcoming bills & EMIs',
  'Friend debt summary',
];

export interface AskFinancesSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedMonthKey: string;
  monthlySummary: MonthlyFinanceSummary;
  netWorth: NetWorthSummaryResult;
}

export function AskFinancesSheet({
  visible,
  onClose,
  selectedMonthKey,
  monthlySummary,
  netWorth,
}: AskFinancesSheetProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const { api } = usePlatform();
  const { canUseFinanceAi, aiAccessMessage } = useFinanceAccess();

  const accounts = useFinanceStore((s) => s.accounts);
  const categories = useFinanceStore((s) => s.categories);
  const transactions = useFinanceStore((s) => s.transactions);
  const recurringBills = useFinanceStore((s) => s.financeRecurringBills);
  const emiTrackers = useFinanceStore((s) => s.emiTrackers);
  const sipPlans = useFinanceStore((s) => s.financeSipPlans);
  const debtRecords = useFinanceStore((s) => s.debtRecords);
  const creditCardStatements = useFinanceStore((s) => s.creditCardStatements);
  const commitments = useFinanceStore((s) => s.monthlyCommitments);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<QaMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ask anything about your safe spend, UPI expenses, credit card bills, EMIs, SIPs, or friend IOUs. Works online with Gemini AI and automatically falls back offline.',
      source: 'local',
    },
  ]);

  const qaContext = useMemo(
    () =>
      buildFinanceQaContext({
        selectedMonthKey,
        monthlySummary,
        netWorth,
        accounts,
        categories,
        transactions,
        recurringBills,
        emiTrackers,
        sipPlans,
        debtRecords,
        creditCardStatements,
        commitments,
      }),
    [
      selectedMonthKey,
      monthlySummary,
      netWorth,
      accounts,
      categories,
      transactions,
      recurringBills,
      emiTrackers,
      sipPlans,
      debtRecords,
      creditCardStatements,
      commitments,
    ]
  );

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isLoading || !canUseFinanceAi) return;

    const userMsg: QaMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
    };

    const history = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);
    void Haptics.selectionAsync().catch(() => undefined);

    const sanitizedContext = sanitizeFinanceContextForAi(qaContext);
    try {
      const response = await api.financeQa({
        question,
        context: sanitizedContext,
        history,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: response.answer,
          source: response.source,
        },
      ]);
    } catch {
      const offlineAnswer = buildDeterministicFinanceAnswer(question, sanitizedContext);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: offlineAnswer,
          source: 'local',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title="Ask Finances AI"
      subtitle="Live Gemini Q&A with instant offline fallback"
      maxHeightPercent="90%"
      footer={
        <View style={styles.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            editable={canUseFinanceAi}
            placeholder={
              canUseFinanceAi
                ? 'Ask about spend, cards, EMIs, debts...'
                : 'Enable Personalized Financial AI in Settings'
            }
            placeholderTextColor={tokens.mutedForeground}
            onSubmitEditing={() => void sendQuestion(input)}
            returnKeyType="send"
            style={[
              styles.input,
              { backgroundColor: tokens.cardElevated, borderColor: tokens.border, color: tokens.foreground },
            ]}
          />
          <Button
            label="Ask"
            size="md"
            loading={isLoading}
            disabled={!canUseFinanceAi || !input.trim()}
            leftIcon={<Send size={14} color={tokens.primaryForeground} />}
            onPress={() => void sendQuestion(input)}
          />
        </View>
      }
    >
      {!canUseFinanceAi ? (
        <View style={[styles.bubble, { backgroundColor: tokens.cardElevated, borderColor: tokens.border, maxWidth: '100%' }]}>
          <Text style={[styles.bubbleText, { color: tokens.mutedForeground }]}>
            {aiAccessMessage ||
              'Personalized financial AI is turned off. Enable it in Settings → Security & Privacy while Finance is unlocked.'}
          </Text>
        </View>
      ) : (
      <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {SUGGESTED_PROMPTS.map((prompt) => (
          <Chip
            key={prompt}
            label={prompt}
            onPress={() => void sendQuestion(prompt)}
            disabled={isLoading}
          />
        ))}
      </ScrollView>

      <View style={styles.chatList}>
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <View
              key={msg.id}
              style={[
                styles.bubble,
                isUser
                  ? {
                      alignSelf: 'flex-end',
                      backgroundColor: tokens.primary,
                      borderColor: tokens.primary,
                    }
                  : {
                      alignSelf: 'flex-start',
                      backgroundColor: tokens.cardElevated,
                      borderColor: tokens.border,
                    },
              ]}
            >
              {!isUser && msg.source ? (
                <View style={styles.sourceRow}>
                  {msg.source === 'gemini' ? (
                    <Sparkles size={11} color={tokens.primary} />
                  ) : (
                    <WifiOff size={11} color={tokens.mutedForeground} />
                  )}
                  <Text style={[styles.sourceText, { color: tokens.mutedForeground }]}>
                    {msg.source === 'gemini' ? 'Gemini Finance AI' : 'Offline Deterministic Engine'}
                  </Text>
                </View>
              ) : null}
              <Text
                style={[
                  styles.bubbleText,
                  { color: isUser ? tokens.primaryForeground : tokens.foreground },
                ]}
              >
                {msg.content}
              </Text>
            </View>
          );
        })}
      </View>
      </>
      )}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: { gap: SPACING.xs + 2, paddingBottom: SPACING.xs },
  chatList: { gap: SPACING.sm },
  bubble: {
    maxWidth: '88%',
    borderRadius: RADII.xl,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    gap: 4,
  },
  sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sourceText: { fontSize: 10, fontWeight: '700' },
  bubbleText: { fontSize: 13, lineHeight: 19 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  input: {
    flex: 1,
    height: 44,
    borderRadius: RADII.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
  },
});
