import { StyleSheet, View } from 'react-native';

import type { Media } from '@/api/media';
import { palette } from '@/theme/theme';

const c = palette.dark; // always over a picture

export function fraction(m: Media): number | undefined {
  const p = m.progress;
  if (!p || p.completed) return undefined;
  if (p.durationMs) return Math.min(1, (p.positionMs ?? 0) / p.durationMs);
  if (p.pageCount) return Math.min(1, (p.page ?? 0) / p.pageCount);
  return undefined;
}

/** A thin bar along the bottom of a poster; nothing when not started or finished. */
export function ProgressBar({ media }: { media: Media }) {
  const f = fraction(media);
  if (f === undefined) return null;
  return (
    <View style={styles.track} accessibilityLabel={`${Math.round(f * 100)}% done`} accessibilityRole="progressbar">
      <View style={[styles.fill, { width: `${Math.max(f * 100, 2)}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: c.overlay },
  fill: { height: '100%', backgroundColor: c.accent },
});
