import { StyleSheet, View } from 'react-native';

import type { Media } from '@/api/media';
import { radius, useColors } from '@/theme/theme';

export function fraction(m: Media): number | undefined {
  const p = m.progress;
  if (!p || p.completed) return undefined;
  if (p.durationMs) return Math.min(1, (p.positionMs ?? 0) / p.durationMs);
  if (p.pageCount) return Math.min(1, (p.page ?? 0) / p.pageCount);
  return undefined;
}

/** A thin bar along the bottom of a poster; nothing when not started or finished. */
export function ProgressBar({ media }: { media: Media }) {
  const c = useColors();
  const f = fraction(media);
  if (f === undefined) return null;
  return (
    <View
      style={[styles.track, { backgroundColor: c.progressTrack }]}
      accessibilityLabel={`${Math.round(f * 100)}% done`}
      accessibilityRole="progressbar">
      <View style={[styles.fill, { width: `${Math.max(f * 100, 2)}%`, backgroundColor: c.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: radius.md,
    overflow: 'hidden',
  },
  fill: { height: '100%' },
});
