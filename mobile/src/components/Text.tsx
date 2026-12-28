import { Text as RNText, type TextProps } from 'react-native';

import { typography, useColors, type TypeRole } from '@/theme/theme';

type Props = TextProps & { variant?: TypeRole; muted?: boolean; color?: string };

export function Text({ variant = 'body', muted, color, style, ...rest }: Props) {
  const c = useColors();
  return <RNText {...rest} style={[typography[variant], { color: color ?? (muted ? c.textMuted : c.text) }, style]} />;
}
