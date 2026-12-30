import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { Text } from '@/components/Text';
import { palette, radius, space, useReduceMotion } from '@/theme/theme';

const c = palette.dark; // text sits on film, not on the page: the same colours in both themes

/**
 * The film at the top of Home: its poster, then a muted looping clip, with the title over it.
 * Plays only while Home is in view. Mount with a key per film, so each starts from its poster.
 */
export function Hero({ item }: { item: VideoShortItem }) {
  const reduce = useReduceMotion();
  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer(authedSource(absolute(item.clipUrl)), (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted, so it never interrupts the user's music
  });
  useFocusEffect(
    useCallback(() => {
      if (reduce) return;
      player.play();
      return () => player.pause();
    }, [player, reduce]),
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Featured: ${item.title}`}
      onPress={() => router.push({ pathname: '/media/[id]', params: { id: item.mediaId } })}
      style={({ pressed }) => [styles.frame, { opacity: pressed ? 0.85 : 1 }]}>
      {!reduce && (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
          surfaceType="textureView" // a SurfaceView ignores the rounded corners on Android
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
      <View style={styles.caption} pointerEvents="none">
        <Text variant="title" color={c.text} numberOfLines={2}>
          {item.title}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    marginHorizontal: space.lg,
    aspectRatio: 16 / 9,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: c.surfaceAlt,
  },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: c.overlay,
  },
});
