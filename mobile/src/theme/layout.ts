import { Platform, StyleSheet, useWindowDimensions } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space } from './tokens';

/** Absolute fill for a video: a browser keeps <video> at its own size unless told 100%. */
export const fill = StyleSheet.flatten([StyleSheet.absoluteFill, { width: '100%', height: '100%' }] as const);

/** The web build's side navigation, shown instead of the bottom bar on wide windows. */
export const RAIL_WIDTH = 88;

export function useWide(): boolean {
  return useWindowDimensions().width >= 900;
}

/** The margin every page keeps at its sides. Rows of cards scroll through it. */
export function useGutter(): number {
  return useWide() ? space.xxl : space.lg;
}

/**
 * What the tab bar covers at the bottom of a tab. Only on iOS does the page run under it (there the
 * bar's height is part of the safe area); Android and the browser give it space of its own.
 */
export function useTabInset(): number {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? bottom : 0;
}

/**
 * Grid columns from the space there is: at least `fewest` on a phone, more on a tablet or desktop.
 * `rail`: the page sits beside the web's side navigation. `end`: the right margin, if not the usual one.
 */
export function useGrid(
  minCard: number,
  { fewest = 2, rail = true, end }: { fewest?: number; rail?: boolean; end?: number } = {},
) {
  const wide = useWide();
  const gutter = useGutter();
  const window = useWindowDimensions().width;
  const width = rail && Platform.OS === 'web' && wide ? window - RAIL_WIDTH : window;
  const gap = wide ? space.lg : space.md;
  const inner = width - gutter - (end ?? gutter);
  const columns = Math.max(fewest, Math.floor((inner + gap) / (minCard + gap)));
  return { columns, gap, gutter, cardWidth: Math.floor((inner - gap * (columns - 1)) / columns) };
}
