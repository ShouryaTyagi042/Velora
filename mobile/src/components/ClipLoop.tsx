import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { authedSource } from '@/api/client';
import { absolute } from '@/api/shorts';
import { useSoundTurn } from '@/live/sound';
import { useSettings } from '@/settings/settings';
import { fill } from '@/theme/theme';

/** Long enough to pass a card by without starting a player for it. */
const SETTLE_MS = 300;
const FADE_MS = 400;
/** A clip that isn't there by now is skipped; the one on screen keeps going. */
const GIVE_UP_MS = 8000;
const stayFor = () => 6000 + Math.random() * 4000;

type Layer = { n: number; url: string };

/**
 * Clips, one fading into another every few seconds, filling whatever it is put in. What is
 * behind it shows until the first one plays. Mount it only while it can be seen: each clip is a
 * native player. Silent unless the user turned on sound for cards, and then only one card is heard.
 */
/** `sound`: heard or not, decided by whoever shows it. Missing: the setting for cards, one card at a time. */
export function ClipLoop({ clips, sound }: { clips: string[]; sound?: boolean }) {
  const [shown, setShown] = useState<Layer>({ n: 0, url: clips[0] });
  const [next, setNext] = useState<Layer | null>(null);
  const [settled, setSettled] = useState(false);
  const { cardSound } = useSettings();
  const own = useSoundTurn(sound === undefined && cardSound && settled);
  const heard = sound ?? own;

  useEffect(() => {
    const t = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (next) {
      const t = setTimeout(() => setNext(null), GIVE_UP_MS);
      return () => clearTimeout(t);
    }
    const others = clips.filter((u) => u !== shown.url);
    if (others.length === 0) return;
    const t = setTimeout(
      () => setNext({ n: shown.n + 1, url: others[Math.floor(Math.random() * others.length)] }),
      stayFor(),
    );
    return () => clearTimeout(t);
  }, [clips, shown, next]);

  if (!settled) return null;
  const layers = next ? [shown, next] : [shown];
  return layers.map((l) => (
    <Clip
      key={l.n}
      url={l.url}
      // The one coming in stays quiet until it covers the other: never two sounds at once.
      sound={heard && l.n === shown.n}
      onCovering={() => {
        if (l.n === shown.n) return;
        setShown(l);
        setNext(null);
      }}
    />
  ));
}

function Clip({ url, sound, onCovering }: { url: string; sound: boolean; onCovering: () => void }) {
  const player = useVideoPlayer(authedSource(absolute(url)), (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers';
    p.bufferOptions = { preferredForwardBufferDuration: 5 }; // most of the clip is never seen
  });
  useSound(player, sound);
  const opacity = useSharedValue(0);
  const [ready, setReady] = useState(false);
  const covering = useEffectEvent(onCovering);
  useEffect(() => {
    if (!ready) return;
    opacity.value = withTiming(1, { duration: FADE_MS });
    const t = setTimeout(covering, FADE_MS);
    return () => clearTimeout(t);
  }, [ready, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  // Not in the setup above: in a browser play() needs the element to be there already.
  useEffect(() => player.play(), [player]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <VideoView
        player={player}
        style={fill}
        contentFit="cover"
        nativeControls={false}
        surfaceType="textureView" // clips to the card and moves with it while scrolling on Android
        onFirstFrameRender={() => setReady(true)}
      />
    </Animated.View>
  );
}

/** Heard or not; heard, it lowers other apps' sound rather than playing over it. */
export function useSound(player: VideoPlayer, sound: boolean) {
  useEffect(() => hear(player, sound), [player, sound]);
}

function hear(p: VideoPlayer, sound: boolean) {
  p.audioMixingMode = sound ? 'duckOthers' : 'mixWithOthers';
  p.muted = !sound;
}
