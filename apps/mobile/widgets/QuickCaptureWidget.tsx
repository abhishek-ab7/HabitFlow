import React from 'react';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';

const SURFACE_BG: ColorProp = '#0f172a';
const BUTTON_BG: ColorProp = '#1e293b';
const BORDER_COLOR: ColorProp = '#334155';
const TEXT_PRIMARY: ColorProp = '#f8fafc';
const VOICE_ACCENT: ColorProp = '#38bdf8';
const TEXT_ACCENT: ColorProp = '#a78bfa';
const RECEIPT_ACCENT: ColorProp = '#10b981';

interface CaptureActionItem {
  id: string;
  label: string;
  icon: string;
  uri: string;
  accent: ColorProp;
}

const CAPTURE_ACTIONS: readonly CaptureActionItem[] = [
  {
    id: 'voice',
    label: 'Voice',
    icon: '🎙',
    uri: 'habitflow://capture?mode=voice',
    accent: VOICE_ACCENT,
  },
  {
    id: 'text',
    label: 'Text',
    icon: '✍️',
    uri: 'habitflow://capture?mode=text',
    accent: TEXT_ACCENT,
  },
  {
    id: 'receipt',
    label: 'Receipt',
    icon: '🧾',
    uri: 'habitflow://finance',
    accent: RECEIPT_ACCENT,
  },
];

/**
 * 4x1 Android Home Screen launcher bar with 3 one-tap deep-link buttons:
 * Voice (`habitflow://capture?mode=voice`), Text (`habitflow://capture?mode=text`),
 * and Receipt (`habitflow://finance`).
 */
export function QuickCaptureWidget(): React.JSX.Element {
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: SURFACE_BG,
        borderRadius: 18,
        padding: 10,
        borderWidth: 1,
        borderColor: BORDER_COLOR,
        flexGap: 8,
      }}
      accessibilityLabel="HabitFlow Quick Capture Launcher Widget"
    >
      {CAPTURE_ACTIONS.map((action) => (
        <FlexWidget
          key={action.id}
          style={{
            flex: 1,
            height: 'match_parent',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: BUTTON_BG,
            borderRadius: 12,
            paddingHorizontal: 6,
            paddingVertical: 8,
            borderWidth: 1,
            borderColor: action.accent,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: action.uri }}
          accessibilityLabel={`Quick Capture ${action.label}`}
        >
          <TextWidget
            text={action.icon}
            style={{
              fontSize: 16,
              color: TEXT_PRIMARY,
            }}
          />
          <TextWidget
            text={action.label}
            maxLines={1}
            style={{
              fontSize: 12,
              fontWeight: 'bold',
              color: action.accent,
              marginTop: 2,
            }}
          />
        </FlexWidget>
      ))}
    </FlexWidget>
  );
}
