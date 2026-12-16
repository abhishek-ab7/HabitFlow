import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { SPACING, type DomainKey } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  domain?: DomainKey;
  showBack?: boolean;
  onBack?: () => void;
  rightAction?: React.ReactNode;
  bordered?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({
  title,
  subtitle,
  domain,
  showBack = false,
  onBack,
  rightAction,
  bordered = true,
  style,
}: ScreenHeaderProps): React.JSX.Element {
  const router = useRouter();
  const { tokens, material, domainAccents } = useAppTheme();

  const domainAccent = domain ? domainAccents[domain] : undefined;
  const backRadius = material.radii.chip === 9999 ? 9999 : material.radii.input;

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
    }
  };

  return (
    <View
      style={[
        styles.header,
        bordered ? { borderBottomWidth: 1, borderBottomColor: tokens.border } : undefined,
        style,
      ]}
    >
      <View style={styles.leftRow}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            android_ripple={{ color: tokens.accent, borderless: true }}
            style={[
              styles.backBtn,
              {
                borderRadius: backRadius,
                backgroundColor: material.surfaces.card.backgroundColor,
                borderColor: material.surfaces.card.borderColor,
              },
            ]}
          >
            <ArrowLeft size={20} color={tokens.foreground} />
          </Pressable>
        ) : null}

        <View style={styles.titleWrap}>
          <View style={styles.titleRow}>
            {domainAccent ? (
              <View style={[styles.domainDot, { backgroundColor: domainAccent }]} />
            ) : null}
            <Text style={[styles.title, { color: tokens.foreground }]} numberOfLines={1}>
              {title}
            </Text>
          </View>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: tokens.mutedForeground }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      {rightAction ? <View style={styles.rightSlot}>{rightAction}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.pagePadding,
    paddingVertical: SPACING.md,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  domainDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  rightSlot: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
