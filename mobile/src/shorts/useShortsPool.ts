import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useRef } from 'react';

import { authedSource } from '@/api/client';
import { absolute, type ShortItem } from '@/api/shorts';

function setup(p: VideoPlayer) {
  p.loop = true;
  p.audioMixingMode = 'doNotMix';
  p.timeUpdateEventInterval = 0.5;
}

function setMuted(p: VideoPlayer, muted: boolean) {
  p.muted = muted;
}

const slotOf = (i: number) => ((i % 3) + 3) % 3;

/**
 * Three players for a swipe feed: the current item plays, the next one is already loaded (so a
 * swipe lands on a playing frame, not black), the previous one stays loaded for a swipe back.
 * Item i always uses player i mod 3, so a player is reused, never created, while scrolling.
 */
export function useShortsPool(items: ShortItem[], index: number, active: boolean, muted: boolean) {
  const p0 = useVideoPlayer(null, setup);
  const p1 = useVideoPlayer(null, setup);
  const p2 = useVideoPlayer(null, setup);
  const players = [p0, p1, p2];
  const loaded = useRef<(string | null)[]>([null, null, null]);
  const playing = useRef<number | null>(null); // the slot in view, for loads that finish after a swipe

  useEffect(() => {
    const pool = [p0, p1, p2];
    playing.current = active ? slotOf(index) : null;
    for (const offset of [0, 1, -1]) {
      const i = index + offset;
      const item = items[i];
      const slot = slotOf(i);
      const player = pool[slot];
      if (!item || item.kind !== 'video') {
        if (offset === 0) player.pause();
        continue;
      }
      const url = absolute(item.clipUrl);
      if (loaded.current[slot] !== url) {
        loaded.current[slot] = url;
        void player.replaceAsync(authedSource(url)).then(() => {
          // A browser starts whatever it loads, so the clips waiting off screen must be told not to.
          if (playing.current === slot) player.play();
          else player.pause();
        });
      } else if (offset === 0 && active) {
        player.play();
      } else {
        player.pause();
      }
    }
    if (!active) pool.forEach((p) => p.pause());
  }, [items, index, active, p0, p1, p2]);

  useEffect(() => {
    [p0, p1, p2].forEach((p) => setMuted(p, muted));
  }, [muted, p0, p1, p2]);

  /** The player assigned to item i, or null when i is outside the current window. */
  const playerFor = (i: number): VideoPlayer | null => (Math.abs(i - index) <= 1 ? players[slotOf(i)] : null);
  return { playerFor };
}
