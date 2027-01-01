import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { useReduceMotion } from '@/theme/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How far it gives under a finger: 0.9 is a tenth smaller. */
  pressedScale?: number;
  pressedOpacity?: number;
  /** Its opacity while disabled. */
  disabledOpacity?: number;
};

/**
 * A Pressable that gives a little under the finger and springs back when let go, so a press is
 * felt before anything it starts has happened. Dims instead when motion is reduced.
 */
export function Tap({
  style,
  pressedScale = 0.92,
  pressedOpacity = 0.7,
  disabledOpacity = 0.4,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const reduce = useReduceMotion();
  const down = useSharedValue(0);
  const off = disabled ?? false;
  const scaleBy = reduce ? 1 : pressedScale;
  const look = useAnimatedStyle(
    () => ({
      opacity: off ? disabledOpacity : 1 - (1 - pressedOpacity) * down.value,
      transform: [{ scale: 1 - (1 - scaleBy) * down.value }],
    }),
    [off, disabledOpacity, pressedOpacity, scaleBy],
  );
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        down.set(withTiming(1, { duration: 80 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.set(withSpring(0, { damping: 12, stiffness: 320, mass: 0.6 }));
        onPressOut?.(e);
      }}
      style={[style, look]}
    />
  );
}
