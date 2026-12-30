import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { VideoShortItem } from '@/api/shorts';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { openDetails, playVideo } from '@/nav';
import { fadeInto, scrim, space, useColors, useGutter, useWide } from '@/theme/theme';

import { FilmClip } from './FilmClip';

/** Most of the window, with the next section showing below so it's plain there is more. */
export function useHeroHeight(): number {
  const { height } = useWindowDimensions();
  const wide = useWide();
  return Math.round(wide ? Math.min(height * 0.72, 720) : Math.max(height * 0.66, 320));
}

type Props = {
  /** The film to show. The one before stays until this one plays. */
  item: VideoShortItem;
  /** In view on a screen that is in front. */
  active: boolean;
  onShuffle: () => void;
};

/**
 * A film picked at random, across the top of Home and fading into the page like an actor's picture
 * on theirs: its poster, then a muted looping clip.
 */
export function Hero({ item: wanted, active, onShuffle }: Props) {
  const c = useColors();
  const wide = useWide();
  const gutter = useGutter();
  const height = useHeroHeight();
  const [item, setItem] = useState(wanted);
  return (
    <View style={{ height, backgroundColor: c.surfaceAlt }}>
      <FilmClip film={item} wanted={wanted} run={active} onShow={setItem} />
      <View style={[styles.top, { backgroundImage: scrim.down }]} pointerEvents="none" />
      <View style={[styles.fade, { backgroundImage: fadeInto(c.bg, 25) }]} pointerEvents="none" />
      {/* The picture opens the film too, for a thumb; Details says so to everyone else. */}
      <Pressable
        onPress={() => openDetails(item.mediaId)}
        style={StyleSheet.absoluteFill}
        accessible={false}
        focusable={false}
        aria-hidden
      />
      <View style={[styles.words, { paddingHorizontal: gutter }]} pointerEvents="box-none">
        <Text
          variant="display"
          accessibilityRole="header"
          numberOfLines={2}
          style={wide && styles.big}
          pointerEvents="none">
          {item.title}
        </Text>
        <View style={styles.actions} pointerEvents="box-none">
          <Button
            title="Play"
            label={`Play ${item.title}`}
            icon="play"
            onPress={() => playVideo(item.mediaId)}
            style={styles.play}
          />
          <Button
            title="Details"
            label={`Details for ${item.title}`}
            variant="secondary"
            onPress={() => openDetails(item.mediaId)}
          />
          <View style={styles.shuffle}>
            <IconButton icon="shuffle" label="Pick another film" onPress={onShuffle} disabled={item !== wanted} />
          </View>
        </View>
      </View>
    </View>
  );
}

/** The same space while the film is being picked. */
export function HeroSkeleton() {
  const c = useColors();
  const height = useHeroHeight();
  return (
    <View style={{ height, backgroundColor: c.skeleton }}>
      <View style={[styles.fade, { backgroundImage: fadeInto(c.bg, 25) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, opacity: 0.6 },
  // A pixel past the edge: rounding must not leave a line of film under it.
  fade: { position: 'absolute', left: 0, right: 0, bottom: -1, height: '60%' },
  words: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: space.md },
  big: { fontSize: 52, lineHeight: 58, letterSpacing: -1.6, maxWidth: 900 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  play: { minWidth: 120 },
  shuffle: { marginLeft: 'auto', marginRight: -space.sm },
});
