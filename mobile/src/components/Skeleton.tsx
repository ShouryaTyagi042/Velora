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
        { width, height, aspectRatio, backgroundColor: c.skeleton, borderRadius: round ? radius.pill : radius.md },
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
}: {
  columns: number;
  cardWidth: number;
  aspect: number;
}) {
  return (
    <View style={styles.grid} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: columns * 3 }, (_, i) => (
        <View key={i} style={{ width: cardWidth, gap: space.sm }}>
          <Skeleton width="100%" aspectRatio={aspect} />
          <Skeleton width="70%" height={14} />
          <Skeleton width="40%" height={10} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, paddingHorizontal: space.lg },
});
