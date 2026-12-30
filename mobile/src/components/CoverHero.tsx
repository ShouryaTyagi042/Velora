import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Media } from '@/api/media';
import { playVideo, readComic } from '@/nav';
import { fadeInto, hitTarget, palette, radius, scrim, space, useColors, useGutter, useWide } from '@/theme/theme';

import { IconButton } from './IconButton';
import { MediaLoop } from './MediaLoop';
import { MetaRow } from './MetaRow';
import { Text } from './Text';

type Props = {
  title: string;
  facts?: (string | false | undefined)[];
  /** What the picture is from: pressing it opens that. */
  from?: Media;
  /** The same, while it plays over the picture. */
  playing?: Media;
  /** The still, in this shape, with this over it. */
  picture: (style: StyleProp<ViewStyle>, over: ReactNode) => ReactNode;
  /** On a desktop, beside the title. */
  upright?: boolean;
};

/**
 * What an actor's or a tag's page is about: its picture, playing, across the top of a phone with the
 * title on it, or beside the title on a desktop.
 */
export function CoverHero({ title, facts = [], from, playing, picture, upright }: Props) {
  const c = useColors();
  const wide = useWide();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const words = (
    <View style={styles.words}>
      <Text variant="display" accessibilityRole="header" numberOfLines={2} style={wide && styles.big}>
        {title}
      </Text>
      <MetaRow facts={facts} />
    </View>
  );
  const open = () => {
    if (from?.kind === 'comic') readComic(from.id, from.title);
    else if (from) playVideo(from.id);
  };
  const shape = wide ? (upright ? styles.upright : styles.flat) : styles.across;
  const still = (
    <Pressable
      disabled={!from}
      accessibilityRole="button"
      accessibilityLabel={from ? `${from.kind === 'comic' ? 'Read' : 'Play'} ${from.title}` : title}
      onPress={open}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      {picture(shape, playing && <MediaLoop key={playing.id} media={playing} />)}
    </Pressable>
  );
  if (wide)
    return (
      <View style={[styles.beside, { paddingHorizontal: gutter, paddingTop: insets.top + hitTarget + space.xxl }]}>
        {still}
        {words}
      </View>
    );
  return (
    <View>
      {still}
      <View style={[styles.fade, { backgroundImage: fadeInto(c.bg) }]} pointerEvents="none" />
      <View style={[styles.over, { paddingHorizontal: gutter }]} pointerEvents="none">
        {words}
      </View>
    </View>
  );
}

/** Top right on such a page: choose another video for it. */
export function CoverButton({ label, onPress }: { label: string; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.button, { top: insets.top + space.sm }]}>
      <IconButton icon="picture" label={label} onPress={onPress} color={palette.dark.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', right: space.md, borderRadius: radius.pill, backgroundColor: scrim.badge },
  across: { width: '100%', aspectRatio: 1.1, borderRadius: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  beside: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxl, paddingBottom: space.lg },
  upright: { width: 240, aspectRatio: 3 / 4 },
  flat: { width: 480, aspectRatio: 16 / 9 },
  words: { flexShrink: 1, gap: space.xs },
  big: { fontSize: 52, lineHeight: 58, letterSpacing: -1.6 },
});
