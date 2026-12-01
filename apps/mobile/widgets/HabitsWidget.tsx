import React from 'react';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import type { HabitsWidgetSnapshot } from '../services/widget-data-bridge';

const SURFACE_BG: ColorProp = '#0f172a';
const ROW_BG: ColorProp = '#1e293b';
const ROW_DONE_BG: ColorProp = '#064e3b';
const BORDER_COLOR: ColorProp = '#334155';
const TEXT_PRIMARY: ColorProp = '#f8fafc';
const TEXT_MUTED: ColorProp = '#94a3b8';
const ACCENT_EMERALD: ColorProp = '#10b981';

export interface HabitsWidgetProps {
  snapshot: HabitsWidgetSnapshot;
}

/**
 * 4x2 Android Home Screen widget rendering today's habit progress and up to 5 habits.
 * Each habit row dispatches `TOGGLE_HABIT` to flip completion directly in SQLite.
 */
export function HabitsWidget({ snapshot }: HabitsWidgetProps): React.JSX.Element {
  const { completedCount, totalCount, items } = snapshot;
  const progressLabel = `${completedCount}/${totalCount} done`;

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        backgroundColor: SURFACE_BG,
        borderRadius: 18,
        padding: 12,
        borderWidth: 1,
        borderColor: BORDER_COLOR,
      }}
      accessibilityLabel="HabitFlow Today's Habits Widget"
    >
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 8,
        }}
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'habitflow://habits' }}
      >
        <TextWidget
          text="Today's Habits"
          style={{
            fontSize: 14,
            fontWeight: 'bold',
            color: TEXT_PRIMARY,
          }}
        />
        <TextWidget
          text={progressLabel}
          style={{
            fontSize: 12,
            fontWeight: 'bold',
            color: ACCENT_EMERALD,
          }}
        />
      </FlexWidget>

      {items.length === 0 ? (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: ROW_BG,
            borderRadius: 12,
            padding: 10,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'habitflow://habits' }}
        >
          <TextWidget
            text="No active habits yet"
            style={{
              fontSize: 13,
              fontWeight: 'bold',
              color: TEXT_PRIMARY,
            }}
          />
          <TextWidget
            text="Tap to add your first habit"
            style={{
              fontSize: 11,
              color: TEXT_MUTED,
              marginTop: 4,
            }}
          />
        </FlexWidget>
      ) : (
        <FlexWidget
          style={{
            flex: 1,
            width: 'match_parent',
            flexDirection: 'column',
            flexGap: 6,
          }}
        >
          {items.map((item) => (
            <FlexWidget
              key={item.id}
              style={{
                width: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: item.completed ? ROW_DONE_BG : ROW_BG,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
              clickAction="TOGGLE_HABIT"
              clickActionData={{ habitId: item.id }}
              accessibilityLabel={`${item.name}, ${item.completed ? 'completed' : 'not completed'}`}
            >
              <FlexWidget
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  flexGap: 8,
                }}
              >
                <TextWidget
                  text={item.icon}
                  style={{
                    fontSize: 13,
                    color: TEXT_PRIMARY,
                  }}
                />
                <TextWidget
                  text={item.name}
                  maxLines={1}
                  truncate="END"
                  style={{
                    fontSize: 13,
                    fontWeight: item.completed ? 'normal' : 'bold',
                    color: item.completed ? TEXT_MUTED : TEXT_PRIMARY,
                  }}
                />
              </FlexWidget>
              <TextWidget
                text={item.completed ? '✓' : '○'}
                style={{
                  fontSize: 14,
                  fontWeight: 'bold',
                  color: item.completed ? ACCENT_EMERALD : TEXT_MUTED,
                }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
