import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';

import { iconSize, useColors } from '@/theme/theme';

import { Text } from './Text';

/** App icons: one name per meaning, SF Symbol on iOS, Material Symbol on Android, a glyph on web. */
const icons = {
  close: { ios: 'xmark', android: 'close', glyph: '✕' },
  play: { ios: 'play.fill', android: 'play_arrow', glyph: '▶' },
  pause: { ios: 'pause.fill', android: 'pause', glyph: '❚❚' },
  fullscreen: { ios: 'arrow.up.left.and.arrow.down.right', android: 'fullscreen', glyph: '⤢' },
  horizontal: { ios: 'arrow.left.and.right', android: 'swap_horiz', glyph: '⇆' },
  vertical: { ios: 'arrow.up.and.down', android: 'swap_vert', glyph: '⇅' },
  video: { ios: 'film', android: 'movie', glyph: '▶' },
  comic: { ios: 'book', android: 'menu_book', glyph: '▤' },
  remove: { ios: 'xmark.circle.fill', android: 'cancel', glyph: '✕' },
  search: { ios: 'magnifyingglass', android: 'search', glyph: '⌕' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', glyph: '↻' },
  wifiOff: { ios: 'wifi.slash', android: 'wifi_off', glyph: '!' },
  back10: { ios: 'gobackward.10', android: 'replay_10', glyph: '↺' },
  fwd10: { ios: 'goforward.10', android: 'forward_10', glyph: '↻' },
  settings: { ios: 'gearshape', android: 'settings', glyph: '⚙' },
  mute: { ios: 'speaker.slash.fill', android: 'volume_off', glyph: '🔇' },
  sound: { ios: 'speaker.wave.2.fill', android: 'volume_up', glyph: '🔊' },
} satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol; glyph: string }>;

export type IconName = keyof typeof icons;

type Props = { name: IconName; size?: keyof typeof iconSize; color?: string; label?: string };

export function Icon({ name, size = 'md', color, label }: Props) {
  const c = useColors();
  const i = icons[name];
  const px = iconSize[size];
  const tint = color ?? c.text;
  return (
    <SymbolView
      name={{ ios: i.ios, android: i.android }}
      size={px}
      tintColor={tint}
      accessibilityLabel={label}
      accessible={!!label}
      fallback={
        <Text variant="headline" color={tint} style={{ fontSize: px, lineHeight: px * 1.2 }}>
          {i.glyph}
        </Text>
      }
    />
  );
}
