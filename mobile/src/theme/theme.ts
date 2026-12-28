import { DarkTheme, DefaultTheme, type Theme } from 'expo-router';
import { useColorScheme } from 'react-native';

import { palette, type Colors } from './tokens';

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? palette.dark : palette.light;
}

/** The navigation theme (headers, stack backgrounds), built from the same tokens. */
export function useNavigationTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  const c = dark ? palette.dark : palette.light;
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      background: c.bg,
      card: c.surface,
      text: c.text,
      primary: c.accent,
      border: c.border,
      notification: c.danger,
    },
  };
}

export * from './tokens';
export { useGlass, useReduceMotion } from './glass';
