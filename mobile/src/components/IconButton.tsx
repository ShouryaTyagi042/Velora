import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { hitTarget, radius, space, useColors, type iconSize } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { SwapIcon, useIconPress } from './IconMotion';
import { Tap } from './Tap';
import { Text } from './Text';

type Props = {
  icon: IconName;
  /** Always spoken; shown on screen only as `text`. */
  label: string;
  text?: string;
  onPress: () => void;
  color?: string;
  size?: keyof typeof iconSize;
  disabled?: boolean;
};

/** An icon (optionally with a word) on a full-size touch target. */
export function IconButton({ icon, label, text, onPress, color, size, disabled }: Props) {
  const c = useColors();
  const tint = color ?? c.text;
  const motion = useIconPress(icon);
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => {
        motion.play();
        onPress();
      }}
      pressedScale={0.86}
      pressedOpacity={0.6}
      style={styles.base}>
      <Animated.View style={motion.style}>
        <SwapIcon name={icon} render={(n) => <Icon name={n} size={size} color={tint} />} />
      </Animated.View>
      {text && (
        <Text variant="caption" color={tint}>
          {text}
        </Text>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: {
    minWidth: hitTarget,
    height: hitTarget,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
});
