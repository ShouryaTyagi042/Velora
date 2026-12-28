import Slider from '@react-native-community/slider';
import { useEventListener } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { streamUrl } from '@/api/media';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { formatTime, usePlayerStatus } from '@/hooks/usePlayerStatus';
import { useProgressSync } from '@/progress/useProgressSync';
import { hitTarget, palette, radius, space } from '@/theme/theme';

const HIDE_AFTER_MS = 3000;
// The player is always on black, whatever the system theme.
const c = palette.dark;

/** Seeking is assigning currentTime; kept out of the component so the compiler sees no mutation of hook state. */
function seekTo(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

export default function Player() {
  const { id, title, at } = useLocalSearchParams<{ id: string; title?: string; at?: string }>();
  const insets = useSafeAreaInsets();
  const viewRef = useRef<VideoView>(null);

  const player = useVideoPlayer(streamUrl(id), (p) => {
    p.timeUpdateEventInterval = 0.5;
    p.keepScreenOnWhilePlaying = true;
    p.staysActiveInBackground = false;
    p.audioMixingMode = 'doNotMix';
    const start = Number(at);
    if (start > 0) p.currentTime = start;
    p.play();
  });
  const s = usePlayerStatus(player);

  // Progress: report on every time update (throttled inside), flush on pause.
  const progress = useProgressSync(id);
  useEffect(() => {
    if (s.duration > 0 && s.currentTime > 0) {
      progress.report({ positionMs: Math.round(s.currentTime * 1000), durationMs: Math.round(s.duration * 1000) });
    }
  }, [s.currentTime, s.duration, progress]);
  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (!isPlaying) progress.flush();
  });

  // Controls: shown on tap, hidden after 3 s while playing. Dragging keeps them up.
  const [visible, setVisible] = useState(true);
  const [scrub, setScrub] = useState<number | null>(null);
  useEffect(() => {
    if (!visible || !s.playing || scrub !== null) return;
    const t = setTimeout(() => setVisible(false), HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [visible, s.playing, scrub]);

  // Pause when the app leaves the foreground; the user resumes deliberately.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') player.pause();
    });
    return () => sub.remove();
  }, [player]);

  if (s.status === 'error') {
    return (
      <View style={[styles.root, styles.center]}>
        <Text variant="headline" color={c.text}>
          Can&apos;t play this video
        </Text>
        <Text color={c.textMuted} style={styles.errorDetail}>
          {s.error?.message ?? 'The file may be missing or in a format this phone cannot decode.'}
        </Text>
        <View style={styles.errorActions}>
          <Button title="Try again" onPress={() => player.replace(streamUrl(id))} />
          <Button title="Close" variant="secondary" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const shown = scrub ?? s.currentTime;
  return (
    <View style={styles.root}>
      <StatusBar hidden={!visible} barStyle="light-content" />
      <VideoView
        ref={viewRef}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={false}
      />
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setVisible((v) => !v)}
        accessibilityLabel="Show or hide controls"
      />

      {s.buffering && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator size="large" color={c.text} />
        </View>
      )}

      {visible && (
        <>
          <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close player"
              onPress={() => router.back()}
              style={styles.iconBtn}>
              <Text variant="title" color={c.text}>
                ✕
              </Text>
            </Pressable>
            <Text variant="headline" color={c.text} numberOfLines={1} style={styles.flex}>
              {title ?? ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Full screen"
              onPress={() => viewRef.current?.enterFullscreen()}
              style={styles.iconBtn}>
              <Text variant="title" color={c.text}>
                ⤢
              </Text>
            </Pressable>
          </View>

          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={s.playing ? 'Pause' : 'Play'}
              onPress={() => (s.playing ? player.pause() : player.play())}
              style={[styles.playBtn, { backgroundColor: c.overlay }]}>
              <Text variant="largeTitle" color={c.text}>
                {s.playing ? '❚❚' : '▶'}
              </Text>
            </Pressable>
          </View>

          <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md, backgroundColor: c.overlay }]}>
            <Text variant="caption" color={c.text} style={styles.time}>
              {formatTime(shown)}
            </Text>
            <Slider
              style={styles.flex}
              minimumValue={0}
              maximumValue={Math.max(s.duration, 0.1)}
              value={shown}
              onSlidingStart={(v) => setScrub(v)}
              onValueChange={(v) => {
                if (scrub !== null) setScrub(v);
              }}
              onSlidingComplete={(v) => {
                seekTo(player, v); // one seek per release: one new 206 in the server log
                setScrub(null);
                if (s.duration > 0) {
                  progress.report({ positionMs: Math.round(v * 1000), durationMs: Math.round(s.duration * 1000) });
                  progress.flush();
                }
              }}
              minimumTrackTintColor={c.accent}
              maximumTrackTintColor={c.progressTrack}
              thumbTintColor={c.text}
              accessibilityLabel="Seek"
            />
            <Text variant="caption" color={c.text} style={styles.time}>
              {formatTime(s.duration)}
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.md,
    gap: space.sm,
  },
  iconBtn: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
  playBtn: { width: 88, height: 88, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.sm,
  },
  time: { minWidth: 48, textAlign: 'center', fontVariant: ['tabular-nums'] },
  errorDetail: { textAlign: 'center', paddingHorizontal: space.xl },
  errorActions: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
});
