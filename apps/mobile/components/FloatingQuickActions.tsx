import { useFinanceAccess } from './security/BiometricFinanceGate';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioLines, Mic, Plus, ReceiptIndianRupee, Sparkles } from 'lucide-react-native';
import { usePlatform } from '@habitflow/controllers';
import { useAppTheme } from '../theme/ThemeProvider';
import { AddTransactionSheet } from './finance/AddTransactionSheet';

/**
 * Icon-only floating bottom-right quick triggers stacked above the Android tab bar:
 * 1) Live Voice Coach orb (AudioLines + sparkle crest, no label)
 * 2) Direct Voice Capture mic -> `/capture?autoVoice=1`
 * 3) Direct Add Expense trigger opening AddTransactionSheet immediately.
 */
export function FloatingQuickActions(): React.JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tokens, material, domainAccents } = useAppTheme();
  const { sensory } = usePlatform();
  const [expenseOpen, setExpenseOpen] = useState(false);
  const { canViewDetails } = useFinanceAccess();

  const bottomOffset = Math.max(insets.bottom, 8) + (material.floatingTabBar ? 82 : 74);
  const chromeSpec = material.surfaces.chrome;
  const secondaryRadius = material.styleId === 'precision-craft' ? 14 : 23;

  return (
    <>
      <View
        pointerEvents="box-none"
        style={[styles.stack, { bottom: bottomOffset }]}
      >
        <Pressable
          onPress={() => {
            sensory.trigger('tap');
            router.push('/live-coach');
          }}
          accessibilityRole="button"
          accessibilityLabel="Open Live Voice Coach"
          android_ripple={{ color: '#ffffff33', borderless: true }}
          style={[
            styles.voiceOrb,
            {
              backgroundColor: domainAccents.ai,
              borderColor: material.specular.enabled ? '#ffffff66' : `${tokens.background}E6`,
              shadowColor: domainAccents.ai,
            },
          ]}
        >
          <View style={styles.orbInnerRing}>
            <AudioLines size={22} color={tokens.primaryForeground} strokeWidth={2.4} />
          </View>
          <View
            style={[
              styles.sparkleBadge,
              {
                backgroundColor: chromeSpec.backgroundColor,
                borderColor: domainAccents.ai,
              },
            ]}
          >
            <Sparkles size={10} color={domainAccents.ai} strokeWidth={2.5} />
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            sensory.trigger('tap');
            router.push('/capture?autoVoice=1');
          }}
          accessibilityRole="button"
          accessibilityLabel="Quick Voice Capture"
          android_ripple={{ color: tokens.accent, borderless: true }}
          style={[
            styles.expenseFab,
            {
              borderRadius: secondaryRadius,
              backgroundColor: chromeSpec.backgroundColor,
              borderColor: chromeSpec.borderColor,
            },
          ]}
        >
          <Mic size={20} color={tokens.primary} strokeWidth={2.2} />
        </Pressable>

        {canViewDetails && <Pressable
          onPress={() => {
            sensory.trigger('tap');
            setExpenseOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Add Expense"
          android_ripple={{ color: tokens.accent, borderless: true }}
          style={[
            styles.expenseFab,
            {
              borderRadius: secondaryRadius,
              backgroundColor: chromeSpec.backgroundColor,
              borderColor: chromeSpec.borderColor,
            },
          ]}
        >
          <ReceiptIndianRupee size={20} color={domainAccents.finance} strokeWidth={2.2} />
          <View
            style={[
              styles.plusBadge,
              {
                backgroundColor: domainAccents.finance,
                borderColor: tokens.card,
              },
            ]}
          >
            <Plus size={10} color={tokens.primaryForeground} strokeWidth={3} />
          </View>
        </Pressable>}
      </View>

      {canViewDetails && <AddTransactionSheet
        visible={expenseOpen}
        defaultType="expense"
        onClose={() => setExpenseOpen(false)}
      />}
    </>
  );
}

const styles = StyleSheet.create({
  stack: {
    position: 'absolute',
    right: 16,
    zIndex: 30,
    alignItems: 'center',
    gap: 10,
  },
  voiceOrb: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  orbInnerRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#ffffff40',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkleBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseFab: {
    width: 46,
    height: 46,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
  },
  plusBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
