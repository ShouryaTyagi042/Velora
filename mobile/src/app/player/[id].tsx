import Slider from '@react-native-community/slider';
import { useEventListener } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StatusBar, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authedSource } from '@/api/client';
import { streamUrl } from '@/api/media';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Surface } from '@/components/Surface';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { formatTime, usePlayerStatus } from '@/hooks/usePlayerStatus';
import { useProgressSync } from '@/progress/useProgressSync';
import { hitTarget, palette, radius, space } from '@/theme/theme';

const HIDE_AFTER_MS = 3000;
const SKIP_S = 10;
// The player is always on black, whatever the system theme.
const c = palette.dark;

/** Seeking is assigning currentTime; kept out of the component so the compiler sees no mutation of hook state. */
function seekTo(player: VideoPlayer, seconds: number) {
  player.currentTime = seconds;
}

function RoundButton({
  icon,
  label,
  onPress,
  big,
  hidden,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  big?: boolean;
  hidden: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={hidden} hitSlop={8}>
      <Surface role="control" dark interactive hidden={hidden} style={[styles.round, big && styles.roundBig]}>
        {!hidden && <Icon name={icon} size={big ? 'xl' : 'lg'} color={c.text} />}
      </Surface>
    </Pressable>
  );
}

export default function Player() {
  const { id, title, at } = useLocalSearchParams<{ id: string; title?: string; at?: string }>();
  const insets = useSafeAreaInsets();
  const viewRef = useRef<VideoView>(null);

  const player = useVideoPlayer(authedSource(streamUrl(id)), (p) => {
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
  // Hiding switches the glass off and drops the content; nothing animates opacity.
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

  const seekAndSave = (seconds: number) => {
    const t = Math.min(Math.max(seconds, 0), s.duration || seconds);
    seekTo(player, t); // one seek: one new 206 in the server log
    if (s.duration > 0) {
      progress.report({ positionMs: Math.round(t * 1000), durationMs: Math.round(s.duration * 1000) });
      progress.flush();
    }
  };

  if (s.status === 'error') {
    return (
      <View style={[styles.root, styles.center]}>
        <Text variant="headline" color={c.text}>
          This video won&apos;t play
        </Text>
        <Text color={c.textMuted} style={styles.errorDetail}>
          {s.error?.message ??
            'The file may have moved, or it is in a format this phone can’t decode (iPhone can’t play MKV or WebM).'}
        </Text>
        <View style={styles.errorActions}>
          <Button title="Try again" onPress={() => player.replace(authedSource(streamUrl(id)))} />
          <Button title="Close" variant="secondary" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  const hidden = !visible;
  const shown = scrub ?? s.currentTime;
  return (
    <View style={styles.root}>
      <StatusBar hidden={hidden} barStyle="light-content" />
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
        accessibilityRole="button"
        accessibilityLabel={hidden ? 'Show controls' : 'Hide controls'}
      />

      {s.buffering && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator size="large" color={c.text} accessibilityLabel="Buffering" />
        </View>
      )}

      <View pointerEvents={hidden ? 'none' : 'box-none'} style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <RoundButton icon="close" label="Close player" onPress={() => router.back()} hidden={hidden} />
        <Text variant="headline" color={c.text} numberOfLines={1} style={styles.flex}>
          {hidden ? '' : (title ?? '')}
        </Text>
        <RoundButton
          icon="fullscreen"
          label="Full screen"
          onPress={() => viewRef.current?.enterFullscreen()}
          hidden={hidden}
        />
      </View>

      <View
        pointerEvents={hidden ? 'none' : 'box-none'}
        style={[StyleSheet.absoluteFill, styles.center, styles.transport]}>
        <RoundButton
          icon="back10"
          label={`Back ${SKIP_S} seconds`}
          onPress={() => seekAndSave(s.currentTime - SKIP_S)}
          hidden={hidden}
        />
        <RoundButton
          big
          icon={s.playing ? 'pause' : 'play'}
          label={s.playing ? 'Pause' : 'Play'}
          onPress={() => {
            haptic.impact();
            if (s.playing) player.pause();
            else player.play();
          }}
          hidden={hidden}
        />
        <RoundButton
          icon="fwd10"
          label={`Forward ${SKIP_S} seconds`}
          onPress={() => seekAndSave(s.currentTime + SKIP_S)}
          hidden={hidden}
        />
      </View>

      <View
        pointerEvents={hidden ? 'none' : 'auto'}
        style={[styles.bottomWrap, { paddingBottom: insets.bottom + space.md }]}>
        <Surface role="bar" dark hidden={hidden} style={styles.bottom}>
          {!hidden && (
            <>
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
                  seekAndSave(v);
                  setScrub(null);
                }}
                minimumTrackTintColor={c.accent}
                maximumTrackTintColor={c.progressTrack}
                thumbTintColor={c.text}
                accessibilityLabel={`Position ${formatTime(shown)} of ${formatTime(s.duration)}`}
              />
              <Text variant="caption" color={c.text} style={styles.time}>
                {formatTime(s.duration)}
              </Text>
            </>
          )}
        </Surface>
      </View>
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
  transport: { flexDirection: 'row', gap: space.xxl },
  round: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundBig: { width: 84, height: 84 },
  bottomWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.md },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    minHeight: hitTarget + space.md,
    borderRadius: radius.lg,
    gap: space.sm,
  },
  time: { minWidth: 48, textAlign: 'center', fontVariant: ['tabular-nums'] },
  errorDetail: { textAlign: 'center', paddingHorizontal: space.xl },
  errorActions: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
});
