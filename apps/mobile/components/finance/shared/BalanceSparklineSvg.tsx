import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useAppTheme } from '../../../theme/ThemeProvider';
import { buildSparklineSvgPaths, type DailyBalancePoint } from './balance-sparkline';

export interface BalanceSparklineSvgProps {
  points: DailyBalancePoint[];
  height?: number;
}

export function BalanceSparklineSvg({
  points,
  height = 88,
}: BalanceSparklineSvgProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [width, setWidth] = useState(280);

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 20 && nextWidth !== width) {
      setWidth(nextWidth);
    }
  };

  const { linePath, areaPath, startLabel, endLabel } = useMemo(
    () => buildSparklineSvgPaths(points, width, height, 8),
    [points, width, height]
  );

  return (
    <View style={styles.wrap} onLayout={handleLayout}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="financeSparkGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={tokens.primary} stopOpacity={0.22} />
            <Stop offset="1" stopColor={tokens.primary} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Path d={areaPath} fill="url(#financeSparkGrad)" />
        <Path
          d={linePath}
          fill="none"
          stroke={tokens.primary}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {startLabel || endLabel ? (
        <View style={styles.axisRow}>
          <Text style={[styles.axisLabel, { color: tokens.mutedForeground }]}>{startLabel}</Text>
          <Text style={[styles.axisLabel, { color: tokens.mutedForeground }]}>{endLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: 4,
  },
  axisRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  axisLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
});
