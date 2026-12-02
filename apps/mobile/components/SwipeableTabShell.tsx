import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

export interface SwipeableTabShellProps {
  onSwipeNext: () => void;
  onSwipePrev: () => void;
  children: React.ReactNode;
}

/**
 * Horizontal pan wrapper for switching bottom tabs sideways without blocking
 * vertical ScrollViews or narrow vertical drags.
 */
export function SwipeableTabShell({
  onSwipeNext,
  onSwipePrev,
  children,
}: SwipeableTabShellProps): React.JSX.Element {
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-32, 32])
        .failOffsetY([-18, 18])
        .onEnd((event) => {
          const isHorizontalEnough =
            Math.abs(event.translationX) >= 56 || Math.abs(event.velocityX) >= 420;
          if (!isHorizontalEnough) return;

          if (event.translationX < 0) {
            onSwipeNext();
          } else {
            onSwipePrev();
          }
        }),
    [onSwipeNext, onSwipePrev]
  );

  return (
    <GestureDetector gesture={panGesture}>
      <View style={styles.container}>{children}</View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
