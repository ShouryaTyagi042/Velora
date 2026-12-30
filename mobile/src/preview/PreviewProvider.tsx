import { useFocusEffect } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { authedSource, baseUrl } from '@/api/client';
import type { Media } from '@/api/media';
import { haptic } from '@/haptics';
import { useSettings } from '@/settings/settings';
import { fill } from '@/theme/theme';

type Preview = {
  /** The card being previewed. A film can be on screen twice (two Home rows), so not its id. */
  activeKey: string | null;
  start: (m: Media, key: string) => void;
  stop: () => void;
  player: VideoPlayer;
};

const PreviewContext = createContext<Preview | null>(null);

export const previewUrl = (m: Media) =>
  `${baseUrl}/api/media/${encodeURIComponent(m.id)}/preview?v=${encodeURIComponent(m.version)}`;

async function load(player: VideoPlayer, m: Media, wanted: () => boolean) {
  await player.replaceAsync(authedSource(previewUrl(m)));
  if (wanted()) player.play(); // it may have been stopped or replaced while loading
}

function halt(player: VideoPlayer) {
  player.pause();
}

/**
 * One muted, looping player for a whole screen: a long-press shows it over the pressed card.
 * It keeps playing after the thumb lifts, until another preview starts or the screen loses focus
 * (a tab switch, or opening a video).
 * One player, not one per card — native players are heavy, and only one preview plays at a time.
 */
export function PreviewProvider({ children }: { children: ReactNode }) {
  const { previewsEnabled } = useSettings();
  const player = useVideoPlayer(null, (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted previews never interrupt the user's music
  });
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const request = useRef(0); // bumped by every start and stop; a stale load does nothing

  const start = useCallback(
    (m: Media, key: string) => {
      if (!previewsEnabled || m.kind !== 'video' || !m.video?.hasPreview) return;
      haptic.impact();
      setActiveKey(key);
      const id = ++request.current;
      const wanted = () => request.current === id;
      void load(player, m, wanted).catch(() => {
        if (wanted()) setActiveKey(null);
      });
    },
    [player, previewsEnabled],
  );
  const stop = useCallback(() => {
    request.current++;
    halt(player);
    setActiveKey(null);
  }, [player]);
  useFocusEffect(useCallback(() => stop, [stop]));

  const value = useMemo(() => ({ activeKey, start, stop, player }), [activeKey, start, stop, player]);
  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>;
}

export function usePreview(): Preview | null {
  return useContext(PreviewContext);
}

/** Drawn over a poster while its card is the one being previewed. */
export function PreviewOverlay({ previewKey }: { previewKey: string }) {
  const p = usePreview();
  return p?.activeKey === previewKey ? <Playing player={p.player} /> : null;
}

function Playing({ player }: { player: VideoPlayer }) {
  // In a browser play() only reaches a video element that is already there, and this one just arrived.
  // The wait lets the previous card's element go first: leaving the page pauses it, and expo-video
  // passes that pause on to every view of the same player.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const t = setTimeout(() => player.play(), 100);
    return () => clearTimeout(t);
  }, [player]);
  return (
    <VideoView
      player={player}
      style={fill}
      contentFit="cover"
      nativeControls={false}
      surfaceType="textureView" // clips to the card and moves with it while scrolling on Android
      pointerEvents="none"
    />
  );
}
