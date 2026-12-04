import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AudioLines, ChevronRight, Mic, NotebookPen, ReceiptIndianRupee } from 'lucide-react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../theme/ThemeProvider';
import { ModalSheet } from './ui';

const actions = [
  { label: 'Text capture', description: 'Log a task, habit, meal, or expense', icon: NotebookPen, href: '/capture' },
  { label: 'Voice capture', description: 'Start recording right away', icon: Mic, href: '/capture?autoVoice=1' },
  { label: 'Add expense', description: 'Open the transaction form', icon: ReceiptIndianRupee, href: '/(tabs)/finance?quickExpense=1' },
  { label: 'Live Voice Coach', description: 'Talk through your day', icon: AudioLines, href: '/live-coach' },
] as const;

export function QuickActionsSheet({
  visible,
  showFinance,
  onClose,
}: {
  visible: boolean;
  showFinance: boolean;
  onClose: () => void;
}): React.JSX.Element {
  const router = useRouter();
  const { tokens } = useAppTheme();

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Quick capture">
      {actions.filter((action) => showFinance || action.label !== 'Add expense').map(({ label, description, icon: Icon, href }) => (
        <Pressable
          key={href}
          onPress={() => {
            onClose();
            router.navigate(href as Href);
          }}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={description}
          android_ripple={{ color: tokens.accent }}
          style={[styles.row, { borderColor: tokens.border }]}
        >
          <Icon size={20} color={tokens.primary} />
          <View style={styles.copy}>
            <Text style={[styles.label, { color: tokens.foreground }]}>{label}</Text>
            <Text style={[styles.description, { color: tokens.mutedForeground }]}>{description}</Text>
          </View>
          <ChevronRight size={18} color={tokens.mutedForeground} />
        </Pressable>
      ))}
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 52,
    padding: SPACING.md,
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  copy: { flex: 1, gap: 2 },
  label: { fontSize: 15, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 18 },
});
