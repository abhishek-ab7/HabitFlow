import React from 'react';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import type { SafeSpendWidgetSnapshot } from '../services/widget-data-bridge';

const SURFACE_BG: ColorProp = '#0f172a';
const CARD_BG: ColorProp = '#1e293b';
const BORDER_COLOR: ColorProp = '#334155';
const TEXT_PRIMARY: ColorProp = '#f8fafc';
const TEXT_MUTED: ColorProp = '#94a3b8';
const ACCENT_GREEN: ColorProp = '#10b981';
const ACCENT_BLUE: ColorProp = '#38bdf8';

const PRESET_AMOUNTS = [50, 100, 200, 500] as const;

export interface QuickExpenseWidgetProps {
  snapshot?: SafeSpendWidgetSnapshot;
}

/**
 * 4x2 Android Home Screen widget for 1-tap preset expenses (`+₹50`..`+₹500`)
 * plus direct launchers for Custom Transaction, Voice, and Receipt Scan.
 */
export function QuickExpenseWidget({ snapshot }: QuickExpenseWidgetProps): React.JSX.Element {
  if (snapshot?.isHidden) {
    return <FlexWidget><TextWidget text="Finance hidden" style={{ color: TEXT_PRIMARY }} /></FlexWidget>;
  }
  const safeDisplay = snapshot ? snapshot.displayAmount : '₹ —';

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: SURFACE_BG,
        borderRadius: 18,
        padding: 12,
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        flexGap: 8,
      }}
      accessibilityLabel="HabitFlow Quick Expense Widget"
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <TextWidget
          text="⚡ Quick Expense"
          style={{ fontSize: 13, fontWeight: '700', color: TEXT_PRIMARY }}
        />
        <TextWidget
          text={`Safe: ${safeDisplay}/d`}
          style={{ fontSize: 11, fontWeight: '600', color: ACCENT_GREEN }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexGap: 6,
        }}
      >
        {PRESET_AMOUNTS.map((amt) => (
          <FlexWidget
            key={amt}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: CARD_BG,
              borderRadius: 10,
              paddingVertical: 8,
              borderWidth: 1,
              borderColor: ACCENT_GREEN,
            }}
            clickAction="QUICK_EXPENSE"
            clickActionData={{ amount: amt, label: `Quick ₹${amt}` }}
            accessibilityLabel={`Log quick expense ${amt} rupees`}
          >
            <TextWidget
              text={`+₹${amt}`}
              style={{ fontSize: 12, fontWeight: '700', color: TEXT_PRIMARY }}
            />
          </FlexWidget>
        ))}
      </FlexWidget>

      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexGap: 6,
        }}
      >
        <FlexWidget
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: CARD_BG,
            borderRadius: 9,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: BORDER_COLOR,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'habitflow://finance' }}
        >
          <TextWidget text="+ Custom" style={{ fontSize: 11, fontWeight: '600', color: TEXT_MUTED }} />
        </FlexWidget>

        <FlexWidget
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: CARD_BG,
            borderRadius: 9,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: ACCENT_BLUE,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'habitflow://capture?mode=voice' }}
        >
          <TextWidget text="🎙 Voice" style={{ fontSize: 11, fontWeight: '600', color: ACCENT_BLUE }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
