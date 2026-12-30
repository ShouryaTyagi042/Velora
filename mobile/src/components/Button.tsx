import { ActivityIndicator, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { hitTarget, palette, radius, space, useColors } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  /** Spoken instead of the title, where the title alone doesn't say of what. */
  label?: string;
  onPress: () => void;
  /**
   * primary: the one thing to do here. secondary: a real alternative. quiet: rare or minor.
   * danger: leads to losing something. destroy: loses it, now.
   */
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger' | 'destroy';
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  /** Sits on always-dark content (player, Home film). */
  dark?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
};

export function Button({
  title,
  label = title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  busy,
  dark,
  style,
  accessibilityHint,
}: Props) {
  const theme = useColors();
  const c = dark ? palette.dark : theme;
  const bg = {
    primary: c.primary,
    secondary: c.surfaceAlt,
    quiet: 'transparent',
    danger: 'transparent',
    destroy: c.danger,
  }[variant];
  const fg = { primary: c.primaryText, secondary: c.text, quiet: c.accent, danger: c.danger, destroy: c.dangerText }[
    variant
  ];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      aria-disabled={disabled || busy}
      aria-busy={busy}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Icon name={icon} color={fg} />}
          <Text variant="headline" color={fg}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: hitTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
