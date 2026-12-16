import React, { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { DomainKey } from '@habitflow/ui-tokens';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface AmbientCanvasProps {
  children: React.ReactNode;
  domain?: DomainKey;
  style?: StyleProp<ViewStyle>;
}

/**
 * Full-screen canvas wrapper that paints a lightweight static SVG ambient mesh
 * (Skylight wash for Liquid Glass, dual-pool Spatial Aurora for Frosted Aurora)
 * and renders zero extra SVG nodes in Material Expressive, Precision Craft,
 * or Reduced Effects mode.
 */
export function AmbientCanvas({
  children,
  domain,
  style,
}: AmbientCanvasProps): React.JSX.Element {
  const { tokens, material, domainAccents } = useAppTheme();
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const mesh = material.ambientMesh;
  const primaryPoolColor = domain ? domainAccents[domain] : mesh.primaryColor;
  const primaryGradId = `hf_mesh_p_${safeId}`;
  const secondaryGradId = `hf_mesh_s_${safeId}`;

  return (
    <View style={[styles.container, { backgroundColor: tokens.background }, style]}>
      {mesh.enabled ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Defs>
              {mesh.variant === 'skylight' ? (
                <>
                  <RadialGradient id={primaryGradId} cx="50%" cy="6%" rx="78%" ry="46%">
                    <Stop offset="0%" stopColor={primaryPoolColor} stopOpacity={mesh.primaryOpacity} />
                    <Stop offset="58%" stopColor={primaryPoolColor} stopOpacity={mesh.primaryOpacity * 0.28} />
                    <Stop offset="100%" stopColor={primaryPoolColor} stopOpacity={0} />
                  </RadialGradient>
                  <RadialGradient id={secondaryGradId} cx="88%" cy="82%" rx="62%" ry="44%">
                    <Stop offset="0%" stopColor={mesh.secondaryColor} stopOpacity={mesh.secondaryOpacity} />
                    <Stop offset="65%" stopColor={mesh.secondaryColor} stopOpacity={mesh.secondaryOpacity * 0.2} />
                    <Stop offset="100%" stopColor={mesh.secondaryColor} stopOpacity={0} />
                  </RadialGradient>
                </>
              ) : (
                <>
                  <RadialGradient id={primaryGradId} cx="16%" cy="14%" rx="68%" ry="52%">
                    <Stop offset="0%" stopColor={primaryPoolColor} stopOpacity={mesh.primaryOpacity} />
                    <Stop offset="55%" stopColor={primaryPoolColor} stopOpacity={mesh.primaryOpacity * 0.35} />
                    <Stop offset="100%" stopColor={primaryPoolColor} stopOpacity={0} />
                  </RadialGradient>
                  <RadialGradient id={secondaryGradId} cx="86%" cy="80%" rx="70%" ry="54%">
                    <Stop offset="0%" stopColor={mesh.secondaryColor} stopOpacity={mesh.secondaryOpacity} />
                    <Stop offset="55%" stopColor={mesh.secondaryColor} stopOpacity={mesh.secondaryOpacity * 0.3} />
                    <Stop offset="100%" stopColor={mesh.secondaryColor} stopOpacity={0} />
                  </RadialGradient>
                </>
              )}
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${primaryGradId})`} />
            <Rect x="0" y="0" width="100" height="100" fill={`url(#${secondaryGradId})`} />
          </Svg>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
