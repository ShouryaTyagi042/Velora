import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptic } from '@/haptics';
import { hitTarget, radius, space, useColors } from '@/theme/theme';

import { Text } from './Text';

const ROW = hitTarget;
/** Names above and below the one in the middle. */
const AROUND = 2;
const SETTLE_MS = 120;

type Props = {
  names: string[];
  /** Where it starts. */
  initial: number;
  /** It came to rest on another one. */
  onSettle: (index: number) => void;
};

/** Names on a wheel: spin it, or press one, to bring it to the middle. */
export function Wheel({ names, initial, onSettle }: Props) {
  const c = useColors();
  const list = useAnimatedRef<Animated.FlatList<string>>();
  const y = useSharedValue(initial * ROW);
  const [middle, setMiddle] = useState(initial);
  const last = names.length - 1;

  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const turn = (i: number) => {
    haptic.tap();
    setMiddle(i);
  };
  useAnimatedReaction(
    () => Math.min(Math.max(Math.round(y.value / ROW), 0), last),
    (i, before) => {
      if (before !== null && i !== before) scheduleOnRN(turn, i);
    },
  );

  const goTo = (i: number) => list.current?.scrollToOffset({ offset: i * ROW, animated: true });
  const rested = useRef(initial);
  const rest = useEffectEvent((i: number) => {
    if (Platform.OS === 'web') goTo(i); // a browser doesn't stop at a name by itself
    if (rested.current === i) return;
    rested.current = i;
    onSettle(i);
  });
  useEffect(() => {
    const t = setTimeout(() => rest(middle), SETTLE_MS);
    return () => clearTimeout(t);
  }, [middle]);

  return (
    <View style={styles.wheel}>
      <View style={[styles.band, { backgroundColor: c.surfaceAlt }]} pointerEvents="none" />
      <Animated.FlatList
        ref={list}
        data={names}
        keyExtractor={(n) => n}
        renderItem={({ item, index }) => (
          <Name name={item} index={index} y={y} chosen={index === middle} onPress={() => goTo(index)} />
        )}
        getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
        initialScrollIndex={initial}
        initialNumToRender={AROUND * 2 + 3}
        contentContainerStyle={styles.ends}
        snapToInterval={ROW}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />
    </View>
  );
}

function Name({
  name,
  index,
  y,
  chosen,
  onPress,
}: {
  name: string;
  index: number;
  y: SharedValue<number>;
  chosen: boolean;
  onPress: () => void;
}) {
  const turned = useAnimatedStyle(() => {
    const off = index - y.value / ROW;
    return {
      opacity: interpolate(Math.abs(off), [0, 1, 2.5], [1, 0.55, 0.12], 'clamp'),
      transform: [{ perspective: 500 }, { rotateX: `${interpolate(off, [-3, 3], [60, -60], 'clamp')}deg` }],
    };
  });
  return (
    <Pressable accessibilityRole="button" aria-selected={chosen} accessibilityLabel={name} onPress={onPress}>
      <Animated.View style={[styles.name, turned]}>
        <Text variant="section" numberOfLines={1}>
          {name}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wheel: { height: ROW * (AROUND * 2 + 1) },
  band: { position: 'absolute', left: 0, right: 0, top: ROW * AROUND, height: ROW, borderRadius: radius.md },
  ends: { paddingVertical: ROW * AROUND },
  name: { height: ROW, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
});
