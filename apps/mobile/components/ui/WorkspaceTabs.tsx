import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { RADII, SPACING } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export function WorkspaceTabs<T extends string>({
  label,
  items,
  selected,
  onChange,
}: {
  label: string;
  items: readonly {
    id: T;
    label: string;
    icon?: React.ComponentType<{ color?: string; size?: number }>;
    testID?: string;
  }[];
  selected: T;
  onChange: (id: T) => void;
}): React.JSX.Element {
  const { tokens } = useAppTheme();

  return (
    <ScrollView
      horizontal
      accessibilityRole="tablist"
      accessibilityLabel={label}
      showsHorizontalScrollIndicator={false}
      style={[styles.strip, { borderBottomColor: tokens.border }]}
      contentContainerStyle={styles.items}
    >
      {items.map(({ id, label: itemLabel, icon: Icon, testID }) => {
        const active = selected === id;
        const color = active ? tokens.primary : tokens.mutedForeground;
        return (
          <Pressable
            key={id}
            testID={testID}
            onPress={() => onChange(id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            android_ripple={{ color: tokens.accent }}
            style={[styles.tab, { borderBottomColor: active ? tokens.primary : 'transparent' }]}
          >
            {Icon ? <Icon size={16} color={color} /> : null}
            <Text style={[styles.label, { color }]}>{itemLabel}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { borderBottomWidth: StyleSheet.hairlineWidth, flexGrow: 0 },
  items: { flexGrow: 1, paddingHorizontal: SPACING.pagePadding, gap: SPACING.sm },
  tab: {
    flexGrow: 1,
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    gap: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    overflow: 'hidden',
    borderTopStartRadius: RADII.sm,
    borderTopEndRadius: RADII.sm,
  },
  label: { fontSize: 13, fontWeight: '700' },
});
