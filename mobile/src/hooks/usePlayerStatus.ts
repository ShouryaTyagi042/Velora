import { useEventListener } from 'expo';
import type { PlayerError, VideoPlayer, VideoPlayerStatus } from 'expo-video';
import { useState } from 'react';

export type PlayerState = {
  /** idle | loading | readyToPlay | error — "playing" is a separate axis, not a status. */
  status: VideoPlayerStatus;
  playing: boolean;
  /** Ready but not advancing while asked to play: show a spinner. */
  buffering: boolean;
  currentTime: number;
  duration: number;
  bufferedPosition: number;
  error?: PlayerError;
  /** Show a seek straight away, before the next time update confirms it. */
  jumped: (seconds: number) => void;
};

/**
 * Turns the player's events into React state. Status, playing and time come from three
 * different events because they change independently: a playing player can be buffering,
 * a paused one can be seeking.
 */
export function usePlayerStatus(player: VideoPlayer): PlayerState {
  const [status, setStatus] = useState<VideoPlayerStatus>(player.status);
  const [error, setError] = useState<PlayerError | undefined>();
  const [playing, setPlaying] = useState(player.playing);
  const [time, setTime] = useState({ currentTime: 0, bufferedPosition: 0 });
  const [duration, setDuration] = useState(player.duration || 0);

  useEventListener(player, 'statusChange', ({ status, error }) => {
    setStatus(status);
    setError(error);
    if (status === 'readyToPlay') setDuration(player.duration);
  });
  useEventListener(player, 'sourceLoad', ({ duration }) => setDuration(duration));
  useEventListener(player, 'playingChange', ({ isPlaying }) => setPlaying(isPlaying));
  useEventListener(player, 'timeUpdate', ({ currentTime, bufferedPosition }) =>
    setTime({ currentTime, bufferedPosition }),
  );

  return {
    status,
    playing,
    buffering: status === 'loading',
    currentTime: time.currentTime,
    duration,
    bufferedPosition: time.bufferedPosition,
    error,
    jumped: (currentTime) => setTime((t) => ({ ...t, currentTime })),
  };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const s = Math.floor(seconds % 60);
  const m = Math.floor((seconds / 60) % 60);
  const h = Math.floor(seconds / 3600);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
