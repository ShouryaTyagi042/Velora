import { useState, type ReactNode } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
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
    transform: [{ rotate: `${turn.value}deg` }, { scale: size.value }],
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
 * An icon that zooms in when it changes to another (play to pause, muted to sound), not when the
 * screen first shows it.
 */
export function SwapIcon({ name, render }: SwapProps) {
  // Adjusted while rendering, as React suggests for state that follows a prop.
  const [seen, setSeen] = useState({ name, moved: false });
  if (seen.name !== name) setSeen({ name, moved: true });
  const changed = seen.moved || seen.name !== name;
  return (
    <Animated.View key={name} entering={changed ? ZoomIn.springify().damping(14).stiffness(260) : undefined}>
      {render ? render(name) : <Icon name={name} />}
    </Animated.View>
  );
}
