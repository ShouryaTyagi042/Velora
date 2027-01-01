import { useEventListener } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { palette, radius, space } from '@/theme/theme';

const c = palette.dark;

type Props = {
  /** How many pieces: pages, or a film's clips. */
  count: number;
  /** The one showing: those before it are full. */
  at: number;
  top: number;
  /** A clip's player: the piece showing fills as it plays. None: it is full, as a page is. */
  player?: VideoPlayer | null;
};

/** Across the top of a short: how far through its pages or clips it is. */
export function Segments({ count, at, top, player }: Props) {
  return (
    <View
      style={[styles.bars, { top }]}
      pointerEvents="none"
      accessibilityRole="progressbar"
      accessibilityLabel={`${at + 1} of ${count}`}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[styles.bar, { backgroundColor: i < at || (i === at && !player) ? c.text : c.progressTrack }]}>
          {i === at && player && <Filling key={at} player={player} />}
        </View>
      ))}
    </View>
  );
}

/** How often a playing clip says where it is; the bar glides between. */
export const TICK_S = 0.25;

function Filling({ player }: { player: VideoPlayer }) {
  const done = useSharedValue(0);
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    const f = player.duration > 0 ? Math.min(1, currentTime / player.duration) : 0;
    // Back to the start (a clip that starts again) jumps; forward glides until the next word.
    done.set(f < done.get() ? f : withTiming(f, { duration: TICK_S * 1000, easing: Easing.linear }));
  });
  const style = useAnimatedStyle(() => ({ width: `${done.get() * 100}%` }));
  return <Animated.View style={[styles.fill, style]} />;
}

const styles = StyleSheet.create({
  bars: { position: 'absolute', left: space.md, right: space.md, flexDirection: 'row', gap: space.xs },
  bar: { flex: 1, height: 3, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: c.text },
});
