import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { authedSource } from '@/api/client';
import { absolute, clipsFrom, type VideoShortItem } from '@/api/shorts';
import { useSound } from '@/components/ClipLoop';
import { useSoundTurn } from '@/live/sound';
import { fill, useReduceMotion } from '@/theme/theme';

const FADE_MS = 300;
/** A clip that isn't playing by now comes in as its poster. */
const GIVE_UP_MS = 4000;
/** How long one of a film's clips plays before the next comes in, as on the smaller cards. */
const stayFor = () => 7000 + Math.random() * 3000;

/**
 * The film, as one of its clips after another while `run`: the same film with another clipUrl every
 * few seconds, start to end, so FilmClip fades from one to the next. Another film starts again from its first.
 */
export function useClipTurn(item: VideoShortItem, run: boolean): VideoShortItem {
  const reduce = useReduceMotion();
  const [turn, setTurn] = useState({ of: item, k: 0 });
  if (turn.of !== item) setTurn({ of: item, k: 0 });
  const count = item.clips?.length ?? 0;
  const k = turn.of === item ? turn.k : 0;
  const on = run && !reduce && count > 1;
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setTurn((x) => ({ of: x.of, k: x.k + 1 })), stayFor());
    return () => clearTimeout(t);
  }, [on, k]);
  // From the film's first clip on, in order, as Shorts plays them.
  return useMemo(() => {
    const url = clipsFrom(item)[k % clipsFrom(item).length].url;
    return url === item.clipUrl ? item : { ...item, clipUrl: url };
  }, [item, k]);
}

type Props = {
  /** What shows. */
  film: VideoShortItem;
  /** What should: the same, or the one that was asked for next. */
  wanted: VideoShortItem;
  run: boolean;
  /** Heard, not silent. */
  sound?: boolean;
  /** `wanted` has taken over the picture, and is to be `film` from now on. */
  onShow: (film: VideoShortItem) => void;
};

/**
 * A film's clip, looping (silent unless `sound`) while `run`, filling what it is put in; its poster until that
 * starts. Another film loads out of sight while this one goes on playing, and fades in once it moves:
 * no poster and no frozen first frame in between.
 */
export function FilmClip({ film, wanted, run, sound = false, onShow }: Props) {
  // Ahead of the cards: its sound was asked for here.
  const heard = useSoundTurn(sound && run, true);
  const layers = film.clipUrl === wanted.clipUrl ? [film] : [film, wanted];
  return layers.map((f, i) => (
    // The one coming in stays quiet until it has taken over.
    <Layer key={f.clipUrl} item={f} run={run} over={i > 0} sound={heard && i === 0} onCovering={() => onShow(f)} />
  ));
}

type LayerProps = { item: VideoShortItem; run: boolean; over: boolean; sound: boolean; onCovering: () => void };

function Layer({ item, run, over, sound, onCovering }: LayerProps) {
  const reduce = useReduceMotion();
  const [frame, setFrame] = useState(false);
  const [moved, setMoved] = useState(false);
  const [late, setLate] = useState(false);
  const [poster, setPoster] = useState(false);
  const player = useVideoPlayer(authedSource(absolute(item.clipUrl)), (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted until asked, so it never interrupts the user's music
  });
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setMoved(true);
  });
  useSound(player, sound);
  const on = run && !reduce;
  useEffect(() => {
    if (!on) return;
    player.play();
    return () => player.pause();
  }, [player, on]);

  const opacity = useSharedValue(over ? 0 : 1);
  const covering = useEffectEvent(onCovering);
  useEffect(() => {
    if (!over) return;
    const t = setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => clearTimeout(t);
  }, [over]);
  const ready = over && (late || (reduce ? poster : frame && (moved || !on)));
  useEffect(() => {
    if (!ready) return;
    const ms = reduce ? 0 : FADE_MS;
    opacity.value = withTiming(1, { duration: ms });
    const t = setTimeout(covering, ms);
    return () => clearTimeout(t);
  }, [ready, reduce, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {!reduce && (
        <VideoView
          player={player}
          style={fill}
          contentFit="cover"
          nativeControls={false}
          surfaceType="textureView" // a SurfaceView doesn't scroll with the page on Android
          onFirstFrameRender={() => setFrame(true)}
        />
      )}
      {(reduce || !frame) && (
        <Image
          source={authedSource(absolute(item.thumbnailUrl))}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          onLoad={() => setPoster(true)}
          accessible={false}
        />
      )}
    </Animated.View>
  );
}
