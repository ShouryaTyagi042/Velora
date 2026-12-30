import { Text as RNText, type TextProps } from 'react-native';

import { typography, useColors, type TypeRole } from '@/theme/theme';

type Props = TextProps & {
  variant?: TypeRole;
  muted?: boolean;
  /** Quieter still: for what is rarely read. */
  faint?: boolean;
  color?: string;
};

export function Text({ variant = 'body', muted, faint, color, style, ...rest }: Props) {
  const c = useColors();
  const tint = color ?? (faint ? c.textFaint : muted ? c.textMuted : c.text);
  return <RNText {...rest} style={[typography[variant], { color: tint }, style]} />;
}
