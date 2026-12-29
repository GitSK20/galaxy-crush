import { useEffect, useMemo, useRef } from 'react';
import { PanResponder } from 'react-native';
import { SharedValue, useSharedValue, withSpring } from 'react-native-reanimated';

export interface HubPanState {
  panX: SharedValue<number>;
  panY: SharedValue<number>;
  panHandlers: ReturnType<typeof PanResponder.create>['panHandlers'];
  resetPan: () => void;
}

/**
 * Allows dragging/scrolling the Hub sector artwork to inspect the complete image
 * within clamped bounds (no empty borders), while passing short taps straight through
 * to built-module tooltips. Double-tap springs smoothly back to center.
 */
export function useHubPan(
  maxPanX: number,
  maxPanY: number,
  sectorId: string,
  onTap: (locationX: number, locationY: number, offsetX: number, offsetY: number) => void
): HubPanState {
  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const basePanX = useRef(0);
  const basePanY = useRef(0);
  const lastTapMs = useRef(0);
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;

  // Reset camera cleanly when switching sectors
  useEffect(() => {
    panX.value = withSpring(0, { damping: 18, stiffness: 140 });
    panY.value = withSpring(0, { damping: 18, stiffness: 140 });
    basePanX.current = 0;
    basePanY.current = 0;
  }, [sectorId, panX, panY]);

  const resetPan = () => {
    panX.value = withSpring(0, { damping: 18, stiffness: 140 });
    panY.value = withSpring(0, { damping: 18, stiffness: 140 });
    basePanX.current = 0;
    basePanY.current = 0;
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gs) => Math.hypot(gs.dx, gs.dy) > 4,
        onPanResponderGrant: () => {
          basePanX.current = panX.value;
          basePanY.current = panY.value;
        },
        onPanResponderMove: (_, gs) => {
          const clampX = Math.max(0, maxPanX);
          const clampY = Math.max(0, maxPanY);
          panX.value = Math.max(-clampX, Math.min(clampX, basePanX.current + gs.dx));
          panY.value = Math.max(-clampY, Math.min(clampY, basePanY.current + gs.dy));
        },
        onPanResponderRelease: (evt, gs) => {
          if (Math.hypot(gs.dx, gs.dy) < 7) {
            const now = Date.now();
            if (now - lastTapMs.current < 280) {
              // Double-tap re-centers the sector view smoothly
              lastTapMs.current = 0;
              panX.value = withSpring(0, { damping: 18, stiffness: 140 });
              panY.value = withSpring(0, { damping: 18, stiffness: 140 });
              basePanX.current = 0;
              basePanY.current = 0;
            } else {
              lastTapMs.current = now;
              const { locationX, locationY } = evt.nativeEvent;
              onTapRef.current(locationX, locationY, panX.value, panY.value);
            }
          }
        },
      }),
    [maxPanX, maxPanY, panX, panY]
  );

  return { panX, panY, panHandlers: panResponder.panHandlers, resetPan };
}
