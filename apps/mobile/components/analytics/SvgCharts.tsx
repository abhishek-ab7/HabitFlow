import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useAppTheme } from '../../theme/ThemeProvider';

export interface BarChartDatum { label: string; value: number; color?: string; }
export interface LineChartDatum { label: string; value: number; }
export interface DonutSlice { label: string; value: number; color: string; }

export interface SvgBarChartProps {
  data: BarChartDatum[];
  height?: number;
  barColor?: string;
  targetValue?: number;
  formatValue?: (value: number) => string;
  emptyLabel?: string;
}

export function SvgBarChart({
  data,
  height = 160,
  barColor,
  targetValue,
  formatValue = (v) => String(Math.round(v)),
  emptyLabel = 'No data in this range',
}: SvgBarChartProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [width, setWidth] = useState(300);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 40 && w !== width) setWidth(w);
  };
  if (data.length === 0) {
    return (
      <View style={[styles.emptyBox, { height }]} onLayout={onLayout}>
        <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>{emptyLabel}</Text>
      </View>
    );
  }
  const padTop = 18;
  const padBottom = 24;
  const padX = 8;
  const plotW = Math.max(40, width - padX * 2);
  const plotH = Math.max(40, height - padTop - padBottom);
  const maxVal = Math.max(1, targetValue ?? 0, ...data.map((d) => (Number.isFinite(d.value) ? Math.max(0, d.value) : 0)));
  const slotW = plotW / data.length;
  const barW = Math.max(6, Math.min(28, slotW * 0.62));
  const labelStep = data.length > 8 ? Math.ceil(data.length / 6) : 1;
  const fill = barColor ?? tokens.primary;
  const targetY = targetValue && targetValue > 0 ? padTop + plotH - Math.min(1, targetValue / maxVal) * plotH : null;

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <Svg width={width} height={height}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <Line key={f} x1={padX} x2={width - padX} y1={padTop + plotH * (1 - f)} y2={padTop + plotH * (1 - f)} stroke={tokens.border} strokeWidth={1} strokeDasharray="3 3" opacity={0.55} />
        ))}
        {targetY !== null ? (
          <Line x1={padX} x2={width - padX} y1={targetY} y2={targetY} stroke={tokens.success} strokeWidth={1.25} strokeDasharray="5 3" />
        ) : null}
        {data.map((item, idx) => {
          const val = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
          const h = Math.max(val > 0 ? 3 : 0, (val / maxVal) * plotH);
          const x = padX + idx * slotW + (slotW - barW) / 2;
          const y = padTop + plotH - h;
          const showLabel = idx % labelStep === 0 || idx === data.length - 1;
          return (
            <G key={`${item.label}-${idx}`}>
              <Rect x={x} y={y} width={barW} height={h} rx={4} fill={item.color ?? fill} />
              {data.length <= 7 && val > 0 ? (
                <SvgText x={x + barW / 2} y={Math.max(11, y - 4)} fontSize={9} fontWeight="700" fill={tokens.mutedForeground} textAnchor="middle">
                  {formatValue(val)}
                </SvgText>
              ) : null}
              {showLabel ? (
                <SvgText x={x + barW / 2} y={height - 6} fontSize={10} fill={tokens.mutedForeground} textAnchor="middle">
                  {item.label}
                </SvgText>
              ) : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

export interface SvgLineChartProps {
  data: LineChartDatum[];
  height?: number;
  lineColor?: string;
  formatValue?: (value: number) => string;
  emptyLabel?: string;
}

export function SvgLineChart({
  data,
  height = 160,
  lineColor,
  formatValue = (v) => v.toFixed(1),
  emptyLabel = 'Not enough points to plot trend',
}: SvgLineChartProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const [width, setWidth] = useState(300);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 40 && w !== width) setWidth(w);
  };
  const stroke = lineColor ?? tokens.primary;

  const chart = useMemo(() => {
    if (data.length < 2) return null;
    const padTop = 18;
    const padBottom = 24;
    const padX = 12;
    const plotW = Math.max(40, width - padX * 2);
    const plotH = Math.max(40, height - padTop - padBottom);
    const vals = data.map((d) => d.value);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = maxV - minV || 1;
    const pts = data.map((d, i) => ({
      x: padX + (i / (data.length - 1)) * plotW,
      y: padTop + plotH - ((d.value - minV) / span) * plotH,
      label: d.label,
      value: d.value,
    }));
    let linePath = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i += 1) {
      const cx = (pts[i - 1].x + pts[i].x) / 2;
      linePath += ` C ${cx} ${pts[i - 1].y}, ${cx} ${pts[i].y}, ${pts[i].x} ${pts[i].y}`;
    }
    const baseY = padTop + plotH;
    const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY} Z`;
    return { pts, linePath, areaPath, padX, padTop, plotH, maxV };
  }, [data, width, height]);

  if (!chart) {
    return (
      <View style={[styles.emptyBox, { height }]} onLayout={onLayout}>
        <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>{emptyLabel}</Text>
      </View>
    );
  }
  const { pts, linePath, areaPath, padX, padTop, plotH, maxV } = chart;
  const labelStep = Math.max(1, Math.ceil(pts.length / 5));

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <Svg width={width} height={height}>
        {[0, 0.5, 1].map((f) => (
          <Line key={f} x1={padX} x2={width - padX} y1={padTop + plotH * (1 - f)} y2={padTop + plotH * (1 - f)} stroke={tokens.border} strokeWidth={1} strokeDasharray="3 3" opacity={0.5} />
        ))}
        <Path d={areaPath} fill={stroke} opacity={0.14} />
        <Path d={linePath} fill="none" stroke={stroke} strokeWidth={2.5} strokeLinecap="round" />
        <SvgText x={padX} y={12} fontSize={10} fontWeight="700" fill={tokens.mutedForeground}>
          Max {formatValue(maxV)}
        </SvgText>
        <SvgText x={width - padX} y={12} fontSize={10} fontWeight="700" fill={stroke} textAnchor="end">
          Latest {formatValue(pts[pts.length - 1].value)}
        </SvgText>
        {pts.map((p, idx) => (
          <G key={`${p.label}-${idx}`}>
            {pts.length <= 12 || idx === pts.length - 1 ? (
              <Circle cx={p.x} cy={p.y} r={idx === pts.length - 1 ? 4 : 2.5} fill={stroke} />
            ) : null}
            {idx % labelStep === 0 || idx === pts.length - 1 ? (
              <SvgText x={p.x} y={height - 6} fontSize={10} fill={tokens.mutedForeground} textAnchor="middle">
                {p.label}
              </SvgText>
            ) : null}
          </G>
        ))}
      </Svg>
    </View>
  );
}

export interface SvgDonutChartProps {
  slices: DonutSlice[];
  size?: number;
  strokeWidth?: number;
  centerLabel?: string;
  centerValue?: string;
  formatValue?: (value: number) => string;
  emptyLabel?: string;
}

export function SvgDonutChart({
  slices,
  size = 136,
  strokeWidth = 18,
  centerLabel = 'Total',
  centerValue,
  formatValue = (v) => String(Math.round(v)),
  emptyLabel = 'No breakdown data',
}: SvgDonutChartProps): React.JSX.Element {
  const { tokens } = useAppTheme();
  const valid = slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = valid.reduce((sum, s) => sum + s.value, 0);
  if (valid.length === 0 || total <= 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={[styles.emptyText, { color: tokens.mutedForeground }]}>{emptyLabel}</Text>
      </View>
    );
  }
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const cx = size / 2;
  let offset = 0;

  return (
    <View style={styles.donutRow}>
      <Svg width={size} height={size}>
        <Circle cx={cx} cy={cx} r={r} stroke={tokens.muted} strokeWidth={strokeWidth} fill="none" />
        <G rotation={-90} origin={`${cx}, ${cx}`}>
          {valid.map((s, idx) => {
            const seg = (s.value / total) * circ;
            const cur = offset;
            offset += seg;
            return (
              <Circle key={`${s.label}-${idx}`} cx={cx} cy={cx} r={r} stroke={s.color} strokeWidth={strokeWidth} strokeDasharray={`${seg} ${circ - seg}`} strokeDashoffset={-cur} fill="none" />
            );
          })}
        </G>
        <SvgText x={cx} y={cx - 3} fontSize={10} fill={tokens.mutedForeground} textAnchor="middle">
          {centerLabel}
        </SvgText>
        <SvgText x={cx} y={cx + 13} fontSize={13} fontWeight="800" fill={tokens.foreground} textAnchor="middle">
          {centerValue ?? formatValue(total)}
        </SvgText>
      </Svg>
      <View style={styles.legendCol}>
        {valid.slice(0, 5).map((s, idx) => (
          <View key={`${s.label}-${idx}`} style={styles.legendRow}>
            <View style={[styles.legendDot, { backgroundColor: s.color }]} />
            <Text style={[styles.legendLabel, { color: tokens.foreground }]} numberOfLines={1}>
              {s.label}
            </Text>
            <Text style={[styles.legendVal, { color: tokens.mutedForeground }]}>{formatValue(s.value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  emptyText: { fontSize: 12 },
  donutRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  legendCol: { flex: 1, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 12, fontWeight: '600' },
  legendVal: { fontSize: 12, fontWeight: '700' },
});
