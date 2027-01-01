import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { SymbolView } from 'expo-symbols';

import { iconSize, useColors } from '@/theme/theme';

/** App icons: one name per meaning, SF Symbol on iOS, Material Symbol on Android and web. */
const icons = {
  close: { ios: 'xmark', android: 'close' },
  back: { ios: 'chevron.backward', android: 'arrow_back' },
  chevron: { ios: 'chevron.forward', android: 'chevron_right' },
  previous: { ios: 'chevron.backward', android: 'chevron_left' },
  expand: { ios: 'chevron.down', android: 'expand_more' },
  up: { ios: 'chevron.up', android: 'keyboard_arrow_up' },
  down: { ios: 'chevron.down', android: 'keyboard_arrow_down' },
  shuffle: { ios: 'shuffle', android: 'shuffle' },
  home: { ios: 'house.fill', android: 'home' },
  shorts: { ios: 'play.rectangle.on.rectangle', android: 'smart_display' },
  next: { ios: 'forward.end.fill', android: 'skip_next' },
  previousTrack: { ios: 'backward.end.fill', android: 'skip_previous' },
  replay: { ios: 'arrow.counterclockwise', android: 'replay' },
  options: { ios: 'slider.horizontal.3', android: 'tune' },
  rotate: { ios: 'rotate.right', android: 'screen_rotation' },
  lockRotation: { ios: 'lock.open.rotation', android: 'lock_open_right' },
  rotationLocked: { ios: 'lock.rotation', android: 'screen_lock_rotation' },
  exitFullscreen: {
    ios: 'arrow.down.right.and.arrow.up.left',
    android: 'fullscreen_exit',
  },
  check: { ios: 'checkmark', android: 'check' },
  ticked: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  unticked: { ios: 'circle', android: 'radio_button_unchecked' },
  info: { ios: 'info.circle', android: 'info' },
  add: { ios: 'plus', android: 'add' },
  grid: { ios: 'square.grid.2x2', android: 'grid_view' },
  large: { ios: 'rectangle.grid.1x2', android: 'view_agenda' },
  list: { ios: 'list.bullet', android: 'view_list' },
  actors: { ios: 'person.2', android: 'group' },
  favorite: { ios: 'heart', android: 'favorite' },
  favoriteOn: { ios: 'heart.fill', android: 'heart_check' },
  later: { ios: 'bookmark', android: 'bookmark' },
  laterOn: { ios: 'bookmark.fill', android: 'bookmark_added' },
  tag: { ios: 'tag', android: 'sell' },
  face: { ios: 'person.crop.square', android: 'account_box' },
  picture: { ios: 'photo', android: 'image' },
  sort: { ios: 'arrow.up.arrow.down', android: 'swap_vert' },
  ascending: { ios: 'arrow.up', android: 'arrow_upward' },
  descending: { ios: 'arrow.down', android: 'arrow_downward' },
  show: { ios: 'eye', android: 'visibility' },
  hide: { ios: 'eye.slash', android: 'visibility_off' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  fullscreen: { ios: 'arrow.up.left.and.arrow.down.right', android: 'fullscreen' },
  horizontal: { ios: 'arrow.left.and.right', android: 'swap_horiz' },
  vertical: { ios: 'arrow.up.and.down', android: 'swap_vert' },
  video: { ios: 'film', android: 'movie' },
  comic: { ios: 'book', android: 'menu_book' },
  remove: { ios: 'xmark.circle.fill', android: 'cancel' },
  bin: { ios: 'trash', android: 'delete' },
  restore: { ios: 'arrow.uturn.backward', android: 'undo' },
  search: { ios: 'magnifyingglass', android: 'search' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  wifiOff: { ios: 'wifi.slash', android: 'wifi_off' },
  back10: { ios: 'gobackward.10', android: 'replay_10' },
  fwd10: { ios: 'goforward.10', android: 'forward_10' },
  settings: { ios: 'gearshape', android: 'settings' },
  mute: { ios: 'speaker.slash.fill', android: 'volume_off' },
  sound: { ios: 'speaker.wave.2.fill', android: 'volume_up' },
} satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>;

export type IconName = keyof typeof icons;

/** A thin tick is lost at small sizes and on pictures. */
const BOLD = new Set<IconName>(['check']);

type Props = {
  name: IconName;
  size?: keyof typeof iconSize;
  /** An exact size in points, over `size`: for an icon drawn large and scaled down, so it stays sharp when it grows. */
  px?: number;
  color?: string;
  label?: string;
};

export function Icon({ name, size = 'md', px: exact, color, label }: Props) {
  const c = useColors();
  const i = icons[name];
  const px = exact ?? iconSize[size];
  const tint = color ?? c.text;
  return (
    <SymbolView
      name={{ ios: i.ios, android: i.android, web: i.android }}
      size={px}
      tintColor={tint}
      weight={BOLD.has(name) ? 'bold' : undefined}
      accessibilityLabel={label}
      accessible={!!label}
    />
  );
}
