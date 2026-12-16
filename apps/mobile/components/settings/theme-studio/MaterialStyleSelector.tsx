import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { DESIGN_STYLES, type DesignStyleId } from '@habitflow/ui-tokens';
import { hexWithAlpha } from '../../../theme/material-engine';
import { useAppTheme } from '../../../theme/ThemeProvider';

function renderWireframe(
  styleId: DesignStyleId,
  primary: string,
  border: string,
  surfaceBg: string,
  isDark: boolean
): React.JSX.Element {
  const outerRadius =
    styleId === 'material-expressive'
      ? 14
      : styleId === 'liquid-glass'
        ? 12
        : styleId === 'frosted-aurora'
          ? 10
          : 5;
  const pillRadius = styleId === 'precision-craft' ? 4 : 999;

  return (
    <View
      style={[
        styles.wireBox,
        {
          borderRadius: outerRadius,
          backgroundColor: surfaceBg,
          borderColor:
            styleId === 'frosted-aurora' ? hexWithAlpha(primary, 0.45) : border,
        },
      ]}
    >
      {(styleId === 'liquid-glass' || styleId === 'frosted-aurora') ? (
        <View
          style={[
            styles.wireRim,
            { backgroundColor: isDark ? 'rgba(255,255,255,0.28)' : '#ffffff' },
          ]}
        />
      ) : null}
      <View style={styles.wireRow}>
        <View
          style={[
            styles.wirePill,
            { borderRadius: pillRadius, backgroundColor: primary },
          ]}
        />
        <View
          style={[
            styles.wireBar,
            {
              borderRadius: pillRadius,
              backgroundColor: hexWithAlpha(primary, 0.28),
            },
          ]}
        />
      </View>
      <View
        style={[
          styles.wireLine,
          { backgroundColor: hexWithAlpha(border, 0.9) },
        ]}
      />
    </View>
  );
}

export function MaterialStyleSelector(): React.JSX.Element {
  const { tokens, material, isDark, designStyle, setDesignStyle } = useAppTheme();

  const handleSelect = (id: DesignStyleId) => {
    void Haptics.selectionAsync().catch(() => undefined);
    void setDesignStyle(id);
  };

  return (
    <View style={styles.grid}>
      {DESIGN_STYLES.map((styleDef) => {
        const selected = designStyle === styleDef.id;
        return (
          <Pressable
            key={styleDef.id}
            onPress={() => handleSelect(styleDef.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`Select ${styleDef.name} material style`}
            style={({ pressed }) => [
              styles.card,
              {
                borderRadius: material.radii.subtle + 2,
                backgroundColor: selected
                  ? hexWithAlpha(tokens.primary, isDark ? 0.16 : 0.08)
                  : material.surfaces.subtle.backgroundColor,
                borderColor: selected ? tokens.primary : material.surfaces.subtle.borderColor,
                borderWidth: selected ? 2 : 1,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            {renderWireframe(
              styleDef.id,
              tokens.primary,
              tokens.border,
              tokens.cardElevated,
              isDark
            )}

            <View style={styles.headRow}>
              <Text style={[styles.name, { color: tokens.foreground }]} numberOfLines={1}>
                {styleDef.shortName}
              </Text>
              {selected ? (
                <View style={[styles.checkCircle, { backgroundColor: tokens.primary }]}>
                  <Check size={10} color={tokens.primaryForeground} strokeWidth={3} />
                </View>
              ) : (
                <Text style={[styles.badge, { color: tokens.primary }]}>{styleDef.badge}</Text>
              )}
            </View>

            <Text style={[styles.desc, { color: tokens.mutedForeground }]} numberOfLines={2}>
              {styleDef.tagline}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48.2%',
    padding: 11,
    gap: 7,
  },
  wireBox: {
    height: 36,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 7,
    justifyContent: 'space-between',
    overflow: 'hidden',
    position: 'relative',
  },
  wireRim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  wireRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wirePill: {
    width: 24,
    height: 7,
  },
  wireBar: {
    flex: 1,
    height: 7,
  },
  wireLine: {
    width: '62%',
    height: 4,
    borderRadius: 2,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  name: {
    fontSize: 13,
    fontWeight: '800',
    flex: 1,
  },
  badge: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  checkCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: {
    fontSize: 10,
    lineHeight: 14,
  },
});
