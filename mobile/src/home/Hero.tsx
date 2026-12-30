import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { openDetails, playVideo } from '@/nav';
import { fadeInto, fill, scrim, space, useColors, useGutter, useReduceMotion, useWide } from '@/theme/theme';

/** Most of the window, with the next section showing below so it's plain there is more. */
export function useHeroHeight(): number {
  const { height } = useWindowDimensions();
  const wide = useWide();
  return Math.round(wide ? Math.min(height * 0.72, 720) : Math.max(height * 0.66, 320));
}

type Props = {
  item: VideoShortItem;
  /** In view on a screen that is in front. */
  active: boolean;
  onShuffle: () => void;
};

/**
 * A film picked at random, across the top of Home and fading into the page like an actor's picture
 * on theirs: its poster, then a muted looping clip. Mount with a key per film, so each starts from
 * its poster.
 */
export function Hero({ item, active, onShuffle }: Props) {
  const c = useColors();
  const reduce = useReduceMotion();
  const wide = useWide();
  const gutter = useGutter();
  const height = useHeroHeight();
  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer(authedSource(absolute(item.clipUrl)), (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted, so it never interrupts the user's music
  });
  const run = active && !reduce;
  useEffect(() => {
    if (!run) return;
    player.play();
    return () => player.pause();
  }, [player, run]);
  return (
    <View style={{ height, backgroundColor: c.surfaceAlt }}>
      {!reduce && (
        <VideoView
          player={player}
          style={fill}
          contentFit="cover"
          nativeControls={false}
          surfaceType="textureView" // a SurfaceView doesn't scroll with the page on Android
          onFirstFrameRender={() => setPlaying(true)}
          pointerEvents="none"
        />
      )}
      {(reduce || !playing) && (
        <Image
          source={authedSource(absolute(item.thumbnailUrl))}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          accessible={false}
        />
      )}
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
            <IconButton icon="shuffle" label="Pick another film" onPress={onShuffle} />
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
