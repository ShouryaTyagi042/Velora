import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { authedSource, baseUrl } from '@/api/client';
import type { Media } from '@/api/media';
import { haptic } from '@/haptics';
import { useSettings } from '@/settings/settings';

type Preview = {
  activeId: string | null;
  start: (m: Media) => void;
  stop: () => void;
  player: VideoPlayer;
};

const PreviewContext = createContext<Preview | null>(null);

export const previewUrl = (m: Media) =>
  `${baseUrl}/api/media/${encodeURIComponent(m.id)}/preview?v=${encodeURIComponent(m.version)}`;

async function load(player: VideoPlayer, m: Media) {
  await player.replaceAsync(authedSource(previewUrl(m)));
  player.play();
}

function halt(player: VideoPlayer) {
  player.pause();
}

/**
 * One muted, looping player for a whole screen: a long-press shows it over the pressed card.
 * One player, not one per card — native players are heavy, and only one preview plays at a time.
 */
export function PreviewProvider({ children }: { children: ReactNode }) {
  const { previewsEnabled } = useSettings();
  const player = useVideoPlayer(null, (p) => {
    p.muted = true;
    p.loop = true;
    p.audioMixingMode = 'mixWithOthers'; // muted previews never interrupt the user's music
  });
  const [activeId, setActiveId] = useState<string | null>(null);

  const start = useCallback(
    (m: Media) => {
      if (!previewsEnabled || m.kind !== 'video' || !m.video?.hasPreview) return;
      haptic.impact();
      setActiveId(m.id);
      void load(player, m).catch(() => setActiveId(null));
    },
    [player, previewsEnabled],
  );
  const stop = useCallback(() => {
    halt(player);
    setActiveId(null);
  }, [player]);

  const value = useMemo(() => ({ activeId, start, stop, player }), [activeId, start, stop, player]);
  return <PreviewContext.Provider value={value}>{children}</PreviewContext.Provider>;
}

export function usePreview(): Preview | null {
  return useContext(PreviewContext);
}

/** Drawn over a poster while its card is the one being previewed. */
export function PreviewOverlay({ mediaId }: { mediaId: string }) {
  const p = usePreview();
  if (!p || p.activeId !== mediaId) return null;
  return (
    <VideoView
      player={p.player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      pointerEvents="none"
    />
  );
}
