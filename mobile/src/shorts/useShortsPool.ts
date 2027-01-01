import { useEventListener } from 'expo';
import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { authedSource } from '@/api/client';
import { absolute, clipsFrom, type Clip, type ShortItem } from '@/api/shorts';

import { TICK_S } from './Segments';

function setup(p: VideoPlayer) {
  // Not looped: at its end a clip gives way to the film's next one, or starts again if it is the only one.
  p.loop = false;
  p.audioMixingMode = 'doNotMix';
  p.timeUpdateEventInterval = TICK_S; // the bar across the top follows it
}

function setMuted(p: VideoPlayer, muted: boolean) {
  p.muted = muted;
}

/** Plays it with the page's sound as it is now, or pauses it. */
function run(p: VideoPlayer, play: boolean, muted: boolean) {
  setMuted(p, muted);
  if (play) p.play();
  else p.pause();
}

function fromStart(p: VideoPlayer, play: boolean, muted: boolean) {
  p.currentTime = 0;
  run(p, play, muted);
}

/** Which of a film's clips a short is on, of how many. */
export type ClipStep = { clip: Clip; at: number; count: number };

/** A player drawn for a short: `key` stays with the player, `shown` is the one on top. */
export type ShortView = { player: VideoPlayer; key: number; shown: boolean };

const slotOf = (i: number) => ((i % 3) + 3) % 3;

/** Which of the four players does what: one for each of three items, and the spare. */
type Roles = { slots: [number, number, number]; spare: number };

/**
 * Players for a swipe feed. The current item plays, one of its film's clips after another; the next
 * item is already loaded (so a swipe lands on a playing frame, not black), the previous one stays
 * loaded for a swipe back. Item i always uses slot i mod 3, so a player is reused, never created,
 * while scrolling.
 *
 * A fourth player, the spare, holds the current film's next clip, loaded and waiting on its first
 * frame under the one playing. When the clip ends, or is swiped on from, the two trade places: the
 * join shows no loading.
 */
export function useShortsPool(items: ShortItem[], index: number, active: boolean, muted: boolean) {
  const p0 = useVideoPlayer(null, setup);
  const p1 = useVideoPlayer(null, setup);
  const p2 = useVideoPlayer(null, setup);
  const p3 = useVideoPlayer(null, setup);
  const pool = [p0, p1, p2, p3];
  const [roles, setRoles] = useState<Roles>({ slots: [0, 1, 2], spare: 3 });
  /** What each player was asked to load, and what it has. */
  const asked = useRef<(string | null)[]>([null, null, null, null]);
  const ready = useRef<(string | null)[]>([null, null, null, null]);
  const current = useRef<number | null>(null); // the player in view, for loads that finish after a swipe
  // Which of its clips, start to end, each film is on; a film not in here is on its first.
  const [steps, setSteps] = useState<Record<string, number>>({});
  // Sound on or off is the page's, not a clip's: every clip that starts, in any player, takes it.
  const hush = useRef(muted);

  const stepOf = (i: number, ahead = 0): ClipStep | null => {
    const item = items[i];
    if (!item || item.kind !== 'video') return null;
    const clips = clipsFrom(item);
    const at = ((((steps[item.mediaId] ?? 0) + ahead) % clips.length) + clips.length) % clips.length;
    return { clip: clips[at], at, count: clips.length };
  };
  const urlOf = useEffectEvent((i: number, ahead = 0) => {
    const step = stepOf(i, ahead);
    return step && absolute(step.clip.url);
  });

  useEffect(() => {
    const players = [p0, p1, p2, p3];
    const load = (n: number, url: string, play: boolean) => {
      const p = players[n];
      if (asked.current[n] === url) {
        if (ready.current[n] === url) run(p, play, hush.current);
        return;
      }
      asked.current[n] = url;
      ready.current[n] = null;
      void p.replaceAsync(authedSource(url)).then(() => {
        if (asked.current[n] !== url) return; // asked for another since
        ready.current[n] = url;
        // A browser starts whatever it loads, so the clips waiting off screen must be told not to.
        run(p, current.current === n, hush.current);
      });
    };
    const here = roles.slots[slotOf(index)];
    current.current = active && stepOf(index) ? here : null;
    for (const offset of [0, 1, -1]) {
      const i = index + offset;
      const n = roles.slots[slotOf(i)];
      const url = urlOf(i);
      if (!url) {
        if (offset === 0) players[n].pause();
        continue;
      }
      load(n, url, offset === 0 && active);
    }
    // The spare waits on the current film's next clip; with only one clip it has nothing to do.
    const step = stepOf(index);
    if (step && step.count > 1) load(roles.spare, urlOf(index, 1)!, false);
    else players[roles.spare].pause();
    if (!active) players.forEach((p) => p.pause());
    // stepOf reads items and steps, both here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, index, active, steps, roles, p0, p1, p2, p3]);

  /** On by `by` clips in the current film: forward to the spare when it is ready, else load in place. */
  const move = (by: number) => {
    const item = items[index];
    const step = stepOf(index);
    if (!item || item.kind !== 'video' || !step) return;
    const here = roles.slots[slotOf(index)];
    if (step.count < 2) return fromStart(pool[here], active, hush.current);
    const next = absolute(stepOf(index, by)!.clip.url);
    if (ready.current[roles.spare] === next) {
      // The spare already shows that clip's first frame: it goes on top and plays, the other waits.
      const slots = [...roles.slots] as Roles['slots'];
      slots[slotOf(index)] = roles.spare;
      pool[here].pause();
      fromStart(pool[roles.spare], active, hush.current);
      current.current = active ? roles.spare : null;
      setRoles({ slots, spare: here });
    }
    setSteps((s) => ({ ...s, [item.mediaId]: (s[item.mediaId] ?? 0) + by }));
  };

  // The clip in view ended: on to the film's next one.
  const ended = (n: number) => {
    if (n === roles.slots[slotOf(index)]) move(1);
  };
  useEventListener(p0, 'playToEnd', () => ended(0));
  useEventListener(p1, 'playToEnd', () => ended(1));
  useEventListener(p2, 'playToEnd', () => ended(2));
  useEventListener(p3, 'playToEnd', () => ended(3));

  useEffect(() => {
    hush.current = muted;
    [p0, p1, p2, p3].forEach((p) => setMuted(p, muted));
  }, [muted, p0, p1, p2, p3]);

  /**
   * The players to draw for item i, or none outside the window: its own, and under it, for the
   * current item, the spare with the next clip. Always in the same order, so a swap moves no view.
   */
  const viewsFor = (i: number): ShortView[] => {
    if (Math.abs(i - index) > 1) return [];
    const own = roles.slots[slotOf(i)];
    const keys = i === index && (stepOf(i)?.count ?? 0) > 1 ? [own, roles.spare] : [own];
    return keys.sort((a, b) => a - b).map((key) => ({ player: pool[key], key, shown: key === own }));
  };
  return { viewsFor, stepOf, move };
}
