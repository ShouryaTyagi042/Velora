import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { hitTarget, space, useColors } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { SwapIcon, useIconPress } from './IconMotion';
import { Tap } from './Tap';
import { Text } from './Text';

type Props = {
  icon: IconName;
  /** Drawn in place of the icon, for one that animates its own way (MarkButton). */
  iconNode?: ReactNode;
  /** Under the icon. */
  text: string;
  /** Spoken instead, where the word alone doesn't say enough. */
  label?: string;
  onPress: () => void;
  color?: string;
  /** For a button that is on or off. */
  on?: boolean;
};

/** An icon over a word, for a handful of actions side by side or in a column. */
export function StackButton({ icon, iconNode, text, label = text, onPress, color, on }: Props) {
  const c = useColors();
  const tint = color ?? c.text;
  const motion = useIconPress(icon);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={on}
      onPress={() => {
        motion.play();
        onPress();
      }}
      pressedScale={0.88}
      pressedOpacity={0.7}
      style={styles.base}>
      <Animated.View style={motion.style}>
        {iconNode ?? <SwapIcon name={icon} render={(n) => <Icon name={n} color={tint} />} />}
      </Animated.View>
      <Text variant="caption" color={tint} numberOfLines={1}>
        {text}
      </Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: hitTarget,
    minHeight: hitTarget + space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
