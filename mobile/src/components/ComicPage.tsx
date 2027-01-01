import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet } from 'react-native';
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { authedSource } from '@/api/client';

const MAX_SCALE = 5;
const TAP_SCALE = 2.5;

type Props = {
  uri: string;
  width: number;
  height: number;
  /** Zoomed in: the list must stop paging so a pan moves the page, not the list. */
  onZoomChange: (zoomed: boolean) => void;
  onTap: () => void;
  label: string;
  /** The page's height over its width, once the picture has loaded. */
  onRatio?: (uri: string, ratio: number) => void;
};

function clamp(v: number, lo: number, hi: number) {
  'worklet';
  return Math.min(Math.max(v, lo), hi);
}

/** One page: pinch to zoom, pan while zoomed, double-tap to zoom in or out, single tap toggles the UI. */
function ComicPageImpl({ uri, width, height, onZoomChange, onTap, label, onRatio }: Props) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const zoomed = useSharedValue(false);

  const bound = (s: number, size: number) => {
    'worklet';
    return ((s - 1) * size) / 2;
  };

  const reset = () => {
    'worklet';
    // ReduceMotion.System: the reset jumps instead of animating when the user asked for less motion.
    const cfg = { reduceMotion: ReduceMotion.System };
    scale.value = withTiming(1, cfg);
    tx.value = withTiming(0, cfg);
    ty.value = withTiming(0, cfg);
    savedScale.value = 1;
    savedTx.value = 0;
    savedTy.value = 0;
    if (zoomed.value) {
      zoomed.value = false;
      scheduleOnRN(onZoomChange, false);
    }
  };

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      scale.value = clamp(savedScale.value * e.scale, 1, MAX_SCALE);
    },
    onDeactivate: () => {
      'worklet';
      if (scale.value < 1.02) {
        reset();
        return;
      }
      savedScale.value = scale.value;
      tx.value = clamp(tx.value, -bound(scale.value, width), bound(scale.value, width));
      ty.value = clamp(ty.value, -bound(scale.value, height), bound(scale.value, height));
      savedTx.value = tx.value;
      savedTy.value = ty.value;
      if (!zoomed.value) {
        zoomed.value = true;
        scheduleOnRN(onZoomChange, true);
      }
    },
  });

  const pan = usePanGesture({
    minPointers: 1,
    // Only while zoomed: otherwise it would take every swipe from the list, and pages would never turn.
    enabled: zoomed,
    onUpdate: (e) => {
      'worklet';
      if (!zoomed.value) return;
      tx.value = clamp(savedTx.value + e.translationX, -bound(scale.value, width), bound(scale.value, width));
      ty.value = clamp(savedTy.value + e.translationY, -bound(scale.value, height), bound(scale.value, height));
    },
    onDeactivate: () => {
      'worklet';
      savedTx.value = tx.value;
      savedTy.value = ty.value;
    },
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      'worklet';
      if (zoomed.value) {
        reset();
        return;
      }
      // Zoom towards the point that was tapped.
      const cfg = { reduceMotion: ReduceMotion.System };
      const bx = bound(TAP_SCALE, width);
      const by = bound(TAP_SCALE, height);
      savedTx.value = clamp((width / 2 - e.x) * (TAP_SCALE - 1), -bx, bx);
      savedTy.value = clamp((height / 2 - e.y) * (TAP_SCALE - 1), -by, by);
      savedScale.value = TAP_SCALE;
      scale.value = withTiming(TAP_SCALE, cfg);
      tx.value = withTiming(savedTx.value, cfg);
      ty.value = withTiming(savedTy.value, cfg);
      zoomed.value = true;
      scheduleOnRN(onZoomChange, true);
    },
  });
  const singleTap = useTapGesture({
    numberOfTaps: 1,
    onActivate: () => {
      'worklet';
      scheduleOnRN(onTap);
    },
  });

  const taps = useExclusiveGestures(doubleTap, singleTap);
  const gesture = useSimultaneousGestures(pinch, pan, taps);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height }, style]} accessibilityLabel={label} accessibilityRole="image">
        <Image
          source={authedSource(uri)}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="disk"
          recyclingKey={uri}
          transition={0}
          onLoad={onRatio && ((e) => e.source.width > 0 && onRatio(uri, e.source.height / e.source.width))}
        />
      </Animated.View>
    </GestureDetector>
  );
}

export const ComicPage = memo(ComicPageImpl);
