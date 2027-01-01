import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Media } from '@/api/media';
import { playVideo, readComic } from '@/nav';
import { fadeInto, hitTarget, palette, radius, scrim, space, useColors, useGutter, useWide } from '@/theme/theme';

import { useSpeaker } from '@/live/sound';
import { useSettings } from '@/settings/settings';

import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { hasSound, MediaLoop } from './MediaLoop';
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
  const { cardSound } = useSettings();
  const heard = !!playing && hasSound(playing);
  const speaker = useSpeaker(heard, cardSound);
  const words = (
    <View style={styles.line} pointerEvents="box-none">
      <View style={styles.words} pointerEvents="none">
        <Text variant="display" accessibilityRole="header" numberOfLines={2} style={wide && styles.big}>
          {title}
        </Text>
        <MetaRow facts={facts} />
      </View>
      {heard && (
        <IconButton
          icon={speaker.heard ? 'sound' : 'mute'}
          label={speaker.heard ? 'Mute the cover video' : 'Hear the cover video'}
          onPress={speaker.toggle}
          color={wide ? c.textMuted : palette.dark.text}
        />
      )}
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
      {picture(shape, playing && <MediaLoop key={playing.id} media={playing} sound={speaker.heard} />)}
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
      <View style={[styles.over, { paddingHorizontal: gutter }]} pointerEvents="box-none">
        {words}
      </View>
    </View>
  );
}

/** Top right on such a page: choose another video for it. */
const AVATAR = 64;

/** Top right over a cover: chooses what plays there. With a picture of its own it is that, larger. */
export function CoverButton({
  label,
  onPress,
  picture,
}: {
  label: string;
  onPress: () => void;
  /** Drawn in a circle in place of the icon, e.g. the actor's own picture. */
  picture?: (style: StyleProp<ViewStyle>) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  if (picture)
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.avatarButton, { top: insets.top + space.sm, opacity: pressed ? 0.7 : 1 }]}>
        {picture(styles.avatar)}
        <View style={styles.avatarBadge} pointerEvents="none">
          <Icon name="picture" size="sm" color={palette.dark.text} />
        </View>
      </Pressable>
    );
  return (
    <View style={[styles.button, { top: insets.top + space.sm }]}>
      <IconButton icon="picture" label={label} onPress={onPress} color={palette.dark.text} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: { position: 'absolute', right: space.md, borderRadius: radius.pill, backgroundColor: scrim.badge },
  avatarButton: { position: 'absolute', right: space.md },
  // Larger than the icon it replaces, ringed so it stands off any cover.
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 2,
    borderColor: palette.dark.text,
  },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: scrim.badge,
  },
  across: { width: '100%', aspectRatio: 1.1, borderRadius: 0 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  beside: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xxl, paddingBottom: space.lg },
  upright: { width: 240, aspectRatio: 3 / 4 },
  flat: { width: 480, aspectRatio: 16 / 9 },
  words: { flexShrink: 1, gap: space.xs },
  line: { flexShrink: 1, flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, justifyContent: 'space-between' },
  big: { fontSize: 52, lineHeight: 58, letterSpacing: -1.6 },
});
