import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { authedSource } from '@/api/client';
import { absolute, type VideoShortItem } from '@/api/shorts';
import { fill, useReduceMotion } from '@/theme/theme';

/**
 * A film's poster, then its clip, silent and looping while `run`, filling what it is put in. Mount
 * with a key per film, so each starts from its poster.
 */
export function FilmClip({ item, run }: { item: VideoShortItem; run: boolean }) {
  const reduce = useReduceMotion();
  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer(authedSource(absolute(item.clipUrl)), (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted, so it never interrupts the user's music
  });
  const on = run && !reduce;
  useEffect(() => {
    if (!on) return;
    player.play();
    return () => player.pause();
  }, [player, on]);
  return (
    <>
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
    </>
  );
}
