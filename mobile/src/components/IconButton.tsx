import { Pressable, StyleSheet } from 'react-native';

import { hitTarget, radius, space, useColors, type iconSize } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.base, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={size} color={tint} />
      {text && (
        <Text variant="caption" color={tint}>
          {text}
        </Text>
      )}
    </Pressable>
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
