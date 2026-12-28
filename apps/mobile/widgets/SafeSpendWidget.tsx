import React from 'react';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import type { SafeSpendWidgetSnapshot } from '../services/widget-data-bridge';

const SURFACE_BG: ColorProp = '#0f172a';
const TRACK_BG: ColorProp = '#1e293b';
const BORDER_COLOR: ColorProp = '#334155';
const TEXT_PRIMARY: ColorProp = '#f8fafc';
const TEXT_MUTED: ColorProp = '#94a3b8';
const BAR_HEALTHY: ColorProp = '#10b981';
const BAR_WARNING: ColorProp = '#f59e0b';
const BAR_DANGER: ColorProp = '#f43f5e';
const BAR_LOCKED: ColorProp = '#475569';

export interface SafeSpendWidgetProps {
  snapshot: SafeSpendWidgetSnapshot;
}

function resolveBarColor(budgetUsedPercent: number, isMasked: boolean): ColorProp {
  if (isMasked) return BAR_LOCKED;
  if (budgetUsedPercent >= 95) return BAR_DANGER;
  if (budgetUsedPercent >= 75) return BAR_WARNING;
  return BAR_HEALTHY;
}

/**
 * 2x2 Android Home Screen widget showing Daily Safe Spend (`₹` or `'₹ ••••'` when biometric
 * lock is enabled), monthly budget progress bar, and 1-tap deep link to `habitflow://finance`.
 */
export function SafeSpendWidget({ snapshot }: SafeSpendWidgetProps): React.JSX.Element {
  const { displayAmount, budgetUsedPercent, remainingDays, isMasked } = snapshot;
  const clampedPct = Math.min(100, Math.max(0, Math.round(budgetUsedPercent)));
  const fillColor = resolveBarColor(clampedPct, isMasked);
  const subtitle = isMasked
    ? (snapshot.isHidden ? 'Enable Finance in HabitFlow' : 'Finance is locked')
    : `${remainingDays}d left · ${clampedPct}% used`;

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: SURFACE_BG,
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: BORDER_COLOR,
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'habitflow://finance' }}
      accessibilityLabel="HabitFlow Daily Safe Spend Widget"
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <TextWidget
          text={snapshot.amountLabel ?? "Safe Spend"}
          style={{
            fontSize: 12,
            fontWeight: 'bold',
            color: TEXT_MUTED,
          }}
        />
        <TextWidget
          text={isMasked ? '🔒' : '₹/day'}
          style={{
            fontSize: 11,
            fontWeight: 'bold',
            color: fillColor,
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'column',
          marginVertical: 6,
        }}
      >
        <TextWidget
          text={displayAmount}
          maxLines={1}
          truncate="END"
          style={{
            fontSize: 24,
            fontWeight: 'bold',
            color: TEXT_PRIMARY,
          }}
        />
        <TextWidget
          text={subtitle}
          maxLines={1}
          truncate="END"
          style={{
            fontSize: 11,
            color: TEXT_MUTED,
            marginTop: 2,
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          height: 8,
          borderRadius: 4,
          backgroundColor: TRACK_BG,
          overflow: 'hidden',
        }}
      >
        {clampedPct > 0 ? (
          <FlexWidget
            style={{
              flex: clampedPct,
              height: 'match_parent',
              backgroundColor: fillColor,
              borderRadius: 4,
            }}
          />
        ) : null}
        {clampedPct < 100 ? (
          <FlexWidget
            style={{
              flex: 100 - clampedPct,
              height: 'match_parent',
            }}
          />
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
