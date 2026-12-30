import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useColorScheme } from 'react-native';

import { font, palette, type Colors } from './tokens';

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}

/** The navigation theme (headers, stack backgrounds), built from the same tokens. */
export function useNavigationTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  const c = dark ? palette.dark : palette.light;
  const base = dark ? DarkTheme : DefaultTheme;
  const face = (fontFamily: string) => ({ fontFamily, fontWeight: 'normal' as const });
  return {
    ...base,
    fonts: {
      regular: face(font.regular),
      medium: face(font.medium),
      bold: face(font.semibold),
      heavy: face(font.semibold),
    },
    colors: {
      ...base.colors,
      background: c.bg,
      card: c.bg,
      text: c.text,
      primary: c.accent,
      border: c.border,
      notification: c.danger,
    },
  };
}

export * from './tokens';
export { useGlass, useReduceMotion } from './glass';
export { fill, RAIL_WIDTH, useGrid, useGutter, useTabInset, useWide } from './layout';
