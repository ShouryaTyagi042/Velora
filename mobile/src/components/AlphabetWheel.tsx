import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { haptic } from '@/haptics';
import { font, motion, useColors, useReduceMotion } from '@/theme/theme';

import { Text } from './Text';

/** What the page leaves free for it at the right edge; all of it can be touched. */
export const WHEEL_WIDTH = 40;
/** The most room a letter gets. With many letters on a small phone they share what there is. */
const SLOT = 24;
/** How far the letter under the finger comes out, clear of the thumb. */
const REACH = 52;

type Props = {
  letters: string[];
  /** Where the page is. */
  current: string;
  /** The finger is down on this letter, or has moved to it. */
  onTurn: (letter: string) => void;
  onRelease: () => void;
  /** One letter on or back without a finger on it (VoiceOver, TalkBack). */
  onStep: (letter: string) => void;
};

/** Letters down the right edge. Under a finger they swell towards the page, like the rim of a wheel. */
export function AlphabetWheel({ letters, current, onTurn, onRelease, onStep }: Props) {
  const reduce = useReduceMotion();
  const [height, setHeight] = useState(0);
  const [held, setHeld] = useState(false);
  const top = useRef(0);
  const last = useRef(-1);
  /** The finger, in letters from the top. */
  const at = useSharedValue(0);
  const out = useSharedValue(0);
  useEffect(() => {
    out.value = withTiming(held ? 1 : 0, { duration: reduce ? 0 : motion.fast });
  }, [held, out, reduce]);

  const slot = Math.min(SLOT, height / letters.length);
  const move = (e: GestureResponderEvent) => {
    const place = Math.min(Math.max((e.nativeEvent.pageY - top.current) / slot, 0.5), letters.length - 0.5);
    at.set(place);
    const i = Math.floor(place);
    if (i === last.current) return;
    last.current = i;
    haptic.tap();
    onTurn(letters[i]);
  };
  const release = () => {
    last.current = -1;
    setHeld(false);
    onRelease();
  };
  const now = Math.max(letters.indexOf(current), 0);
  const step = (by: number) => {
    const next = letters[now + by];
    if (next) onStep(next);
  };

  return (
    <View style={styles.edge} pointerEvents="box-none" onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {slot > 0 && (
        <View
          style={[styles.wheel, { height: slot * letters.length }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={(e) => {
            // The letters ignore touches, so locationY is measured from the top of the wheel.
            top.current = e.nativeEvent.pageY - e.nativeEvent.locationY;
            setHeld(true);
            move(e);
          }}
          onResponderMove={move}
          onResponderRelease={release}
          onResponderTerminate={release}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Go to letter"
          aria-valuemin={0}
          aria-valuemax={letters.length - 1}
          aria-valuenow={now}
          aria-valuetext={letters[now]}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
          {letters.map((l, i) => (
            <Letter key={l} letter={l} index={i} height={slot} at={at} out={out} chosen={l === current} />
          ))}
        </View>
      )}
    </View>
  );
}

function Letter({
  letter,
  index,
  height,
  at,
  out,
  chosen,
}: {
  letter: string;
  index: number;
  height: number;
  at: SharedValue<number>;
  out: SharedValue<number>;
  chosen: boolean;
}) {
  const c = useColors();
  const swell = useAnimatedStyle(() => {
    const near = out.value * interpolate(Math.abs(index + 0.5 - at.value), [0, 1, 2, 4], [1, 0.7, 0.35, 0], 'clamp');
    // Set large and shown small, so that it is sharp when it swells.
    return { transform: [{ translateX: -REACH * near }, { scale: 0.46 + 0.54 * near }] };
  });
  return (
    <Animated.View style={[styles.slot, { height }, swell]} pointerEvents="none">
      <Text allowFontScaling={false} color={chosen ? c.accent : c.textMuted} style={styles.letter}>
        {letter}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, bottom: 0, right: 0, width: WHEEL_WIDTH, justifyContent: 'center' },
  wheel: { width: WHEEL_WIDTH },
  slot: { alignItems: 'center', justifyContent: 'center' },
  // Taller than its slot: without a height of its own it is squeezed into it, and cut at the bottom.
  letter: { fontFamily: font.semibold, fontSize: 28, lineHeight: 36, height: 36, flexShrink: 0, userSelect: 'none' },
});
