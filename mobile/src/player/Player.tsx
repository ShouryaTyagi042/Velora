import { useEventListener } from 'expo';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authedSource } from '@/api/client';
import { storyboardUrl, streamUrl, type Media } from '@/api/media';
import { authHeaders } from '@/auth/token';
import { Icon } from '@/components/Icon';
import { SwapIcon } from '@/components/IconMotion';
import { IconButton } from '@/components/IconButton';
import { Scrubber } from '@/components/Scrubber';
import { Text } from '@/components/Text';
import { Tap } from '@/components/Tap';
import { haptic } from '@/haptics';
import { useKeys } from '@/hooks/useKeys';
import { formatTime, usePlayerStatus } from '@/hooks/usePlayerStatus';
import { filingOf } from '@/library/kinds';
import { close } from '@/nav';
import { useProgressSync } from '@/progress/useProgressSync';
import { fill, hitTarget, motion, palette, radius, scrim, space } from '@/theme/theme';

import { EndCard } from './EndCard';
import { FacePanel } from './FacePanel';
import { GoPanel } from './GoPanel';
import { OptionsPanel } from './OptionsPanel';
import { PlayerError } from './PlayerError';
import { SeekThumbnail, seekThumbnailWidth } from './SeekThumbnail';
import { TapLayer } from './TapLayer';
import type { Fullscreen } from './useFullscreen';

const HIDE_AFTER_MS = 3000;
export const SKIP_S = 10;
/** Back, this far into a film or more, starts it again instead of going to the one before. */
const RESTART_S = 3;
const web = Platform.OS === 'web';
// The player is always on black, whatever the system theme.
const c = palette.dark;

// Setters live outside the component so the compiler sees no mutation of hook state.
const seekTo = (p: VideoPlayer, seconds: number) => {
  p.currentTime = seconds;
};
const setRateOf = (p: VideoPlayer, rate: number) => {
  p.playbackRate = rate;
};
const setSoundOf = (p: VideoPlayer, volume: number, muted: boolean) => {
  p.volume = volume;
  p.muted = muted;
};

/** Kept from one film to the next while the player is open. */
export type Tuning = { rate: number; volume: number; muted: boolean };

type Props = {
  media: Media;
  /** Seconds. */
  start: number;
  /** The film or episode before this one, and after it. */
  previous?: Media;
  next?: Media;
  onRetry: (at: number) => void;
  tuning: Tuning;
  onTune: (t: Tuning) => void;
  full: Fullscreen;
};

export function Player({ media, start, previous, next, onRetry, tuning, onTune, full }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const player = useVideoPlayer(authedSource(streamUrl(media.id)), (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.keepScreenOnWhilePlaying = true;
    p.staysActiveInBackground = false;
    p.audioMixingMode = 'doNotMix';
    p.playbackRate = tuning.rate;
    p.volume = tuning.volume;
    p.muted = tuning.muted;
    if (start > 0) p.currentTime = start;
    p.play();
  });
  const s = usePlayerStatus(player);
  const duration = s.duration || (media.video?.durationMs ?? 0) / 1000;

  // In a browser neither the start position nor play() reaches a video element that isn't there yet.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || s.status !== 'readyToPlay') return;
    placed.current = true;
    if (start > 0 && player.currentTime < start - 2) seekTo(player, start);
    if (web) player.play();
  }, [player, s.status, start]);

  // Progress: report on every time update (throttled inside), flush on pause.
  const progress = useProgressSync(media.id);
  useEffect(() => {
    if (s.duration > 0 && s.currentTime > 0) {
      progress.report({ positionMs: Math.round(s.currentTime * 1000), durationMs: Math.round(s.duration * 1000) });
    }
  }, [s.currentTime, s.duration, progress]);

  const [ended, setEnded] = useState(false);
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (isPlaying) setEnded(false);
    else progress.flush();
  });
  useEventListener(player, 'playToEnd', () => setEnded(true));

  // Only a real trip to the background pauses. Control Center, a banner or a call sheet makes the
  // app "inactive" for a moment, and that must not stop the film.
  useEffect(() => {
    if (web) return; // a browser tab keeps playing when another window is in front
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') player.pause();
    });
    return () => sub.remove();
  }, [player]);

  // Controls hide after 3 s of playing untouched. `activity` restarts the countdown.
  const [visible, setVisible] = useState(true);
  const [activity, setActivity] = useState(0);
  const [scrub, setScrub] = useState<number | null>(null);
  const [options, setOptions] = useState(false);
  /** Choosing where to go from here. */
  const [going, setGoing] = useState(false);
  /** Choosing whose face the frame at this time is. */
  const [face, setFace] = useState<number>();

  // Fetched with the film, so the first drag already has pictures.
  const sheet = media.video?.storyboard;
  const sheetUri = sheet && storyboardUrl(media);
  const [noSheet, setNoSheet] = useState(false);
  useEffect(() => {
    if (sheetUri) Image.prefetch(sheetUri, { cachePolicy: 'memory-disk', headers: authHeaders() }).catch(() => {}); // dragging tries again
  }, [sheetUri]);
  const spoken = useScreenReader();
  const pinned = !s.playing || scrub !== null || options || going || face !== undefined || ended || spoken;
  useEffect(() => {
    if (!visible || pinned) return;
    const t = setTimeout(() => setVisible(false), HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [visible, pinned, activity]);
  const touch = () => {
    setVisible(true);
    setActivity((n) => n + 1);
  };

  const toggle = () => {
    haptic.impact();
    if (ended) player.replay();
    else if (s.playing) player.pause();
    else player.play();
    touch();
  };

  const seek = (seconds: number) => {
    const t = Math.min(Math.max(seconds, 0), duration || seconds);
    seekTo(player, t); // one seek: one new 206 in the server log
    s.jumped(t);
    if (t < duration) setEnded(false);
    if (s.duration > 0) {
      progress.report({ positionMs: Math.round(t * 1000), durationMs: Math.round(s.duration * 1000) });
      progress.flush();
    }
  };
  // Skips in quick succession add up from the last target: the player's own clock lags a seek.
  const target = useRef({ at: 0, seconds: 0 });
  const skip = (delta: number) => {
    const now = Date.now();
    const from = now - target.current.at < 1000 ? target.current.seconds : player.currentTime;
    const to = Math.min(Math.max(from + delta, 0), duration || from + delta);
    target.current = { at: now, seconds: to };
    seek(to);
  };

  // Double-taps and keys say what they did; the count adds up while they keep coming.
  const [flash, setFlash] = useState<{ seconds: number; n: number }>();
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(undefined), 700);
    return () => clearTimeout(t);
  }, [flash]);
  const skipLoud = (delta: number) => {
    haptic.tap();
    skip(delta);
    setFlash((f) => ({
      seconds: f && Math.sign(f.seconds) === Math.sign(delta) ? f.seconds + delta : delta,
      n: (f?.n ?? 0) + 1,
    }));
  };

  const { rate, ...sound } = tuning;
  const changeSound = (volume: number, muted: boolean) => {
    onTune({ rate, volume, muted });
    setSoundOf(player, volume, muted);
  };
  const [remaining, setRemaining] = useState(false);

  const playNext = () => next && router.setParams({ id: next.id, at: undefined });
  // As a music player's back button: a few seconds in, it starts this one again; at its start, the one before.
  const playPrevious = () => {
    haptic.tap();
    if (s.currentTime > RESTART_S || !previous) seek(0);
    else router.setParams({ id: previous.id, at: undefined });
  };

  useKeys((key) => {
    if (s.status === 'error') return false;
    if (key === 'Escape') {
      if (face !== undefined) setFace(undefined);
      else if (options) setOptions(false);
      else if (going) setGoing(false);
      else close();
      return true;
    }
    if (options || going || face !== undefined) return false;
    const volume = (d: number) => changeSound(Math.min(Math.max(sound.volume + d, 0), 1), false);
    if (key === ' ' || key === 'k') toggle();
    else if (key === 'ArrowLeft' || key === 'j') skipLoud(-SKIP_S);
    else if (key === 'ArrowRight' || key === 'l') skipLoud(SKIP_S);
    else if (key === 'ArrowUp') volume(0.1);
    else if (key === 'ArrowDown') volume(-0.1);
    else if (key === 'm') changeSound(sound.volume, !sound.muted);
    else if (key === 'f') full.toggle();
    else if (key === 'n' && next) playNext();
    else if (key === 'p') playPrevious();
    else if (/^[0-9]$/.test(key)) seek((duration * Number(key)) / 10);
    else {
      if (key === 'Tab') touch(); // hidden controls can't take the focus
      return false;
    }
    touch();
    return true;
  });

  if (s.status === 'error') {
    return <PlayerError media={media} error={s.error} onRetry={() => onRetry(s.currentTime || start)} />;
  }

  const shown = scrub ?? s.currentTime;
  const side = { paddingLeft: insets.left + space.md, paddingRight: insets.right + space.md };
  const actor = media.actors?.[0]?.name;
  return (
    <View style={[styles.root, !visible && web && styles.noCursor]} onPointerMove={web ? touch : undefined}>
      <StatusBar hidden={!visible} barStyle="light-content" />
      <VideoView player={player} style={fill} contentFit="contain" nativeControls={false} />
      <TapLayer
        width={width}
        controls={visible}
        onToggleControls={() => (visible ? setVisible(false) : touch())}
        onTogglePlay={toggle}
        onSkip={(dir) => skipLoud(dir * SKIP_S)}
        onFullscreen={full.toggle}
      />

      {flash && (
        <View
          key={flash.n}
          pointerEvents="none"
          style={[styles.flash, flash.seconds < 0 ? styles.flashLeft : styles.flashRight, { top: height / 2 - 36 }]}
          accessibilityLiveRegion="polite">
          <Icon name={flash.seconds < 0 ? 'back10' : 'fwd10'} color={c.text} />
          <Text variant="caption" color={c.text}>
            {flash.seconds > 0 ? '+' : '−'}
            {Math.abs(flash.seconds)} s
          </Text>
        </View>
      )}
      {!visible && s.buffering && (
        <View pointerEvents="none" style={[fill, styles.center]}>
          <ActivityIndicator size="large" color={c.text} accessibilityLabel="Buffering" />
        </View>
      )}

      {visible && (
        <Animated.View
          entering={FadeIn.duration(motion.fast)}
          exiting={FadeOut.duration(motion.fast)}
          style={[fill, { backgroundColor: scrim.veil }]}
          pointerEvents="box-none">
          <View pointerEvents="none" style={[styles.scrimTop, { backgroundImage: scrim.down }]} />
          <View pointerEvents="none" style={[styles.scrimBottom, { backgroundImage: scrim.up }]} />

          {/* Under the bars, so its shade doesn't dim the way out. */}
          {/* Out of the way of the seek thumbnail while dragging. */}
          {scrub !== null ? null : ended ? (
            <EndCard next={next} onReplay={toggle} onNext={playNext} />
          ) : (
            <View pointerEvents="box-none" style={[fill, styles.center, styles.transport]}>
              <IconButton
                icon="back10"
                size="xl"
                label={`Back ${SKIP_S} seconds`}
                onPress={() => {
                  skip(-SKIP_S);
                  touch();
                }}
                color={c.text}
              />
              <Tap
                accessibilityRole="button"
                accessibilityLabel={s.playing ? 'Pause' : 'Play'}
                aria-busy={s.buffering}
                onPress={toggle}
                pressedScale={0.82}
                pressedOpacity={0.85}
                style={styles.play}>
                {s.buffering ? (
                  <ActivityIndicator size="large" color={c.text} accessibilityLabel="Buffering" />
                ) : (
                  <SwapIcon
                    name={s.playing ? 'pause' : 'play'}
                    render={(n) => <Icon name={n} size="xl" color={c.text} />}
                  />
                )}
              </Tap>
              <IconButton
                icon="fwd10"
                size="xl"
                label={`Forward ${SKIP_S} seconds`}
                onPress={() => {
                  skip(SKIP_S);
                  touch();
                }}
                color={c.text}
              />
            </View>
          )}

          <View pointerEvents="box-none" style={[styles.top, side, { paddingTop: insets.top + space.xs }]}>
            <IconButton icon="close" label="Close player" onPress={close} color={c.text} />
            <View style={styles.flex} pointerEvents="none">
              <Text variant="headline" color={c.text} numberOfLines={1} accessibilityRole="header">
                {media.title}
              </Text>
              {!!actor && (
                <Text variant="meta" color={c.textMuted} numberOfLines={1}>
                  {actor}
                </Text>
              )}
            </View>
            {!!media.actors?.length && !s.playing && !s.buffering && !ended && s.status === 'readyToPlay' && (
              <IconButton
                icon="face"
                label={media.anime ? 'Set this frame as the series’ picture' : 'Set this frame as an actor’s face'}
                text={media.anime ? 'Set as picture' : 'Set as face'}
                onPress={() => setFace(player.currentTime)}
                color={c.text}
              />
            )}
            <IconButton icon="info" label="Video details or Home" onPress={() => setGoing(true)} color={c.text} />
          </View>

          <View pointerEvents="box-none" style={[styles.bottom, side, { paddingBottom: insets.bottom + space.sm }]}>
            <Scrubber
              value={s.currentTime}
              max={Math.max(duration, 0.1)}
              buffered={s.bufferedPosition}
              step={SKIP_S}
              label="Position"
              format={(v) => `${formatTime(v)}`}
              onScrub={setScrub}
              onCommit={seek}
              bubble
              preview={
                sheet && sheetUri && !noSheet
                  ? {
                      width: seekThumbnailWidth(sheet),
                      render: (v) => (
                        <SeekThumbnail sheet={sheet} uri={sheetUri} seconds={v} onError={() => setNoSheet(true)} />
                      ),
                    }
                  : undefined
              }
            />
            <View style={styles.row}>
              <Text variant="caption" color={c.text} style={styles.time}>
                {formatTime(shown)}
              </Text>
              <Pressable
                onPress={() => {
                  setRemaining((r) => !r);
                  touch();
                }}
                hitSlop={space.md}
                accessibilityRole="button"
                accessibilityLabel={
                  remaining ? `${formatTime(duration - shown)} left` : `${formatTime(duration)} in total`
                }
                accessibilityHint="Switches between total and remaining time">
                <Text variant="caption" color={c.textMuted} style={styles.time}>
                  {remaining ? `−${formatTime(duration - shown)}` : `/ ${formatTime(duration)}`}
                </Text>
              </Pressable>
              {web && (
                <>
                  <IconButton
                    icon={sound.muted || sound.volume === 0 ? 'mute' : 'sound'}
                    label={sound.muted ? 'Unmute' : 'Mute'}
                    onPress={() => changeSound(sound.volume || 1, !sound.muted)}
                    color={c.text}
                  />
                  {width >= 560 && (
                    <Scrubber
                      style={styles.volume}
                      value={sound.muted ? 0 : sound.volume}
                      max={1}
                      step={0.1}
                      label="Volume"
                      format={(v) => `${Math.round(v * 100)}%`}
                      onCommit={(v) => changeSound(v, false)}
                      live
                    />
                  )}
                </>
              )}
              <View style={styles.flex} pointerEvents="none" />
              {(previous || next) && (
                <IconButton
                  icon="previousTrack"
                  label={previous && s.currentTime <= RESTART_S ? `Previous: ${previous.title}` : 'Back to the start'}
                  onPress={playPrevious}
                  color={c.text}
                />
              )}
              {next && !ended && (
                <IconButton icon="next" label={`Next: ${next.title}`} onPress={playNext} color={c.text} />
              )}
              <IconButton
                icon="options"
                label={`Playback options, speed ${rate}×`}
                text={rate === 1 ? undefined : `${rate}×`}
                onPress={() => setOptions(true)}
                color={c.text}
              />
              {!web && (
                <IconButton
                  icon={full.locked ? 'rotationLocked' : 'lockRotation'}
                  label={full.locked ? 'Unlock rotation' : 'Lock rotation'}
                  onPress={() => {
                    haptic.tap();
                    full.toggleLock();
                    touch();
                  }}
                  color={full.locked ? c.accent : c.text}
                />
              )}
              <IconButton
                icon={web ? (full.active ? 'exitFullscreen' : 'fullscreen') : 'rotate'}
                label={full.label}
                onPress={() => {
                  full.toggle();
                  touch();
                }}
                color={c.text}
              />
            </View>
          </View>
        </Animated.View>
      )}

      {face !== undefined && !!media.actors && (
        <FacePanel
          mediaId={media.id}
          at={face}
          actors={media.actors}
          filing={filingOf(media)}
          onClose={() => {
            setFace(undefined);
            touch();
          }}
        />
      )}
      {going && (
        <GoPanel
          mediaId={media.id}
          onClose={() => {
            setGoing(false);
            touch();
          }}
        />
      )}
      {options && (
        <OptionsPanel
          player={player}
          rate={rate}
          onRate={(r) => {
            onTune({ ...tuning, rate: r });
            setRateOf(player, r);
          }}
          onClose={() => {
            setOptions(false);
            touch();
          }}
        />
      )}
    </View>
  );
}

/** With VoiceOver or TalkBack on, controls stay up: a button that vanishes can't be found. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (web) return; // browsers don't say
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((v) => alive && setOn(v));
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  noCursor: { cursor: 'none' as 'auto' }, // web only
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  scrimTop: { position: 'absolute', left: 0, right: 0, top: 0, height: 140 },
  scrimBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 200 },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  transport: { flexDirection: 'row', gap: space.xxl },
  play: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.overlay,
  },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: hitTarget },
  time: { fontVariant: ['tabular-nums'] },
  volume: { width: 96 },
  flash: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: scrim.badge,
  },
  flashLeft: { left: '12%' },
  flashRight: { right: '12%' },
});
