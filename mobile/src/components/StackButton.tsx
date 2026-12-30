import { Pressable, StyleSheet } from 'react-native';

import { hitTarget, space, useColors } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  icon: IconName;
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
export function StackButton({ icon, text, label = text, onPress, color, on }: Props) {
  const c = useColors();
  const tint = color ?? c.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={on}
      onPress={onPress}
      style={({ pressed }) => [styles.base, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} color={tint} />
      <Text variant="caption" color={tint} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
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
