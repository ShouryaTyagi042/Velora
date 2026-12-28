import { GlassView } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { palette, useColors, useGlass } from '@/theme/theme';

type Props = {
  /** bar: headers, filter bars, the player's control strip. control: a floating button. */
  role?: 'bar' | 'control';
  /** Keep the view mounted but draw no glass (auto-hidden controls): no opacity animation. */
  hidden?: boolean;
  /** The surface sits on always-dark content (player, reader). */
  dark?: boolean;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  accessibilityLabel?: string;
};

/** Liquid Glass where the OS has it and the user allows it; a solid token colour everywhere else. */
export function Surface({ role = 'bar', hidden, dark, interactive, style, children, accessibilityLabel }: Props) {
  const glass = useGlass();
  const c = useColors();
  if (glass) {
    return (
      <GlassView
        glassEffectStyle={hidden ? 'none' : role === 'control' ? 'clear' : 'regular'}
        colorScheme={dark ? 'dark' : 'auto'}
        isInteractive={interactive}
        style={style}
        accessibilityLabel={accessibilityLabel}>
        {children}
      </GlassView>
    );
  }
  const fallback = dark ? palette.dark.overlay : role === 'control' ? c.glassControlFallback : c.glassBarFallback;
  return (
    <View
      style={[{ backgroundColor: hidden ? 'transparent' : fallback }, style]}
      accessibilityLabel={accessibilityLabel}>
      {children}
    </View>
  );
}
