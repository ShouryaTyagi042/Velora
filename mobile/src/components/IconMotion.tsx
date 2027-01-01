import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon, type IconName } from './Icon';

/** Icons whose meaning has a motion of its own, played on every press. */
const SPINS = new Set<IconName>(['shuffle', 'refresh', 'replay']);

/**
 * A press on a shuffle (or refresh) turns its icon once around, with a small dip, so the new
 * pick reads as rolled rather than loaded. A full turn ends where it started.
 */
export function useIconPress(icon: IconName) {
  const turn = useSharedValue(0);
  const size = useSharedValue(1);
  const spins = SPINS.has(icon);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.get()}deg` }, { scale: Math.min(1, size.get()) }],
  }));
  const play = () => {
    if (!spins) return;
    const back = icon === 'replay' ? -360 : 360;
    turn.set(0);
    turn.set(withTiming(back, { duration: 520, easing: Easing.out(Easing.back(1.4)) }));
    size.set(withSequence(withTiming(0.8, { duration: 110 }), withSpring(1, { damping: 9, stiffness: 240 })));
  };
  return { style, play };
}

type SwapProps = { name: IconName; render?: (name: IconName) => ReactNode };

/**
 * An icon that springs up when it changes to another (play to pause, muted to sound), not when
 * the screen first shows it. Driven by a value that rests at full size, so an animation that
 * doesn't run (in a list's header, say) leaves the icon shown, never at nothing.
 */
export function SwapIcon({ name, render }: SwapProps) {
  // Adjusted while rendering, as React suggests for state that follows a prop.
  const [seen, setSeen] = useState({ name, moved: 0 });
  if (seen.name !== name) setSeen({ name, moved: seen.moved + 1 });
  const moved = seen.moved;
  const size = useSharedValue(1);
  useEffect(() => {
    if (!moved) return;
    size.set(0.55);
    size.set(withSpring(1, { damping: 14, stiffness: 300 }));
  }, [moved, size]);
  // Never above 1: a symbol drawn larger than its size blurs.
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Math.min(1, size.get()) }] }));
  return <Animated.View style={style}>{render ? render(name) : <Icon name={name} />}</Animated.View>;
}

type PopProps = { run: number; children: ReactNode; style?: StyleProp<ViewStyle> };

/**
 * Springs its contents up from smaller whenever `run` changes to a number above 0, including when
 * it first shows with one: a badge just added, a tick just chosen. Rests at full size.
 */
export function Pop({ run, children, style }: PopProps) {
  const size = useSharedValue(1);
  useEffect(() => {
    if (!run) return;
    size.set(0.4);
    size.set(withSpring(1, { damping: 12, stiffness: 280 }));
  }, [run, size]);
  const look = useAnimatedStyle(() => ({ transform: [{ scale: Math.min(1, size.get()) }] }));
  return <Animated.View style={[style, look]}>{children}</Animated.View>;
}
