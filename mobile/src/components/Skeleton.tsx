import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { radius, space, useColors, useReduceMotion } from '@/theme/theme';

/** A grey block in the shape of what's loading, so nothing jumps when it arrives. */
export function Skeleton({
  width,
  height,
  aspectRatio,
  round,
}: {
  width?: DimensionValue;
  height?: DimensionValue;
  aspectRatio?: number;
  round?: boolean;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = reduce ? 1 : withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [o, reduce]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      style={[
        { width, height, aspectRatio, backgroundColor: c.skeleton, borderRadius: round ? radius.pill : radius.sm },
        style,
      ]}
    />
  );
}

/** A grid of card skeletons for Library/Search. */
export function CardGridSkeleton({
  columns,
  cardWidth,
  aspect,
  gap,
  gutter,
  bare,
}: {
  columns: number;
  cardWidth: number;
  aspect: number;
  gap: number;
  gutter: number;
  /** Large cards: nothing under the picture. */
  bare?: boolean;
}) {
  return (
    <View
      style={[styles.grid, { gap, paddingHorizontal: gutter }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar">
      {Array.from({ length: columns * 3 }, (_, i) => (
        <View key={i} style={{ width: cardWidth, gap: space.sm }}>
          <Skeleton width="100%" aspectRatio={aspect} />
          {!bare && <Skeleton width="70%" height={14} />}
          {!bare && <Skeleton width="40%" height={10} />}
        </View>
      ))}
    </View>
  );
}

/** The same for a list of rows. */
export function ListSkeleton({
  columns,
  rowWidth,
  thumb,
  aspect,
  gap,
  gutter,
}: {
  columns: number;
  rowWidth: number;
  thumb: number;
  aspect: number;
  gap: number;
  gutter: number;
}) {
  return (
    <View
      style={[styles.grid, { columnGap: gap, rowGap: space.md, paddingHorizontal: gutter }]}
      accessibilityLabel="Loading"
      accessibilityRole="progressbar">
      {Array.from({ length: columns * 8 }, (_, i) => (
        <View key={i} style={[styles.row, { width: rowWidth }]}>
          <Skeleton width={thumb} aspectRatio={aspect} />
          <View style={styles.lines}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="40%" height={10} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lines: { flex: 1, gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
});
