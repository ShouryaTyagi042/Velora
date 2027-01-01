import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import type { Mark, MediaKind } from '@/api/media';
import { haptic } from '@/haptics';
import { setMark, useMarks } from '@/marks';
import { iconSize, useColors } from '@/theme/theme';

import { Icon } from './Icon';
import { StackButton } from './StackButton';

type Props = {
  item: { id: string; kind: MediaKind; favorite?: boolean; watchLater?: boolean };
  mark: Mark;
  /** On always-dark content: the colours for off and on. */
  colors?: { off: string; on: string };
  /** Little room for the word. */
  short?: boolean;
};

/** Puts something on Favourites or Watch later, or takes it off. */
export function MarkButton({ item, mark, colors, short }: Props) {
  const c = useColors();
  const on = useMarks().get(item.id)?.[mark] ?? !!item[mark];
  const [failed, setFailed] = useState(false);
  const busy = useRef(false); // two requests could arrive in either order
  const motion = useMarkMotion(mark, on);
  const press = async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    motion.play(!on);
    if (on) haptic.tap();
    else haptic.impact();
    try {
      await setMark(item.id, mark, !on);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };
  const favorite = mark === 'favorite';
  const later = item.kind === 'comic' ? 'Read later' : 'Watch later';
  const name = favorite ? 'Favourite' : later;
  const tint = on ? (colors?.on ?? c.accent) : (colors?.off ?? c.text);
  return (
    <StackButton
      icon={favorite ? (on ? 'favoriteOn' : 'favorite') : on ? 'laterOn' : 'later'}
      iconNode={<MarkIcon mark={mark} tint={tint} motion={motion} />}
      text={failed ? 'Not saved' : short && !favorite ? 'Later' : name}
      label={failed ? `${name}. Couldn’t be saved, try again` : name}
      on={on}
      onPress={() => void press()}
      color={tint}
    />
  );
}

type Motion = ReturnType<typeof useMarkMotion>;

/**
 * Turning a mark on plays its own gesture: a heart fills from its middle, grows and sends out a
 * ring; a bookmark fills from the top down while it shakes. Turning it off just empties it.
 */
function useMarkMotion(mark: Mark, on: boolean) {
  const fill = useSharedValue(on ? 1 : 0);
  const pop = useSharedValue(1);
  const shake = useSharedValue(0);
  const ring = useSharedValue(0);
  // What the last press asked for; a change from anywhere else (the request failed, another
  // screen) is shown at once, without the gesture.
  const asked = useRef(on);
  useEffect(() => {
    if (asked.current !== on) {
      asked.current = on;
      fill.set(on ? 1 : 0);
    }
  }, [on, fill]);

  const play = (to: boolean) => {
    asked.current = to;
    if (!to) {
      fill.set(withTiming(0, { duration: 160 }));
      pop.set(withSequence(withTiming(0.85, { duration: 90 }), withSpring(1, { damping: 12, stiffness: 300 })));
      return;
    }
    if (mark === 'favorite') {
      fill.set(0);
      fill.set(withSpring(1, { damping: 9, stiffness: 220 }));
      pop.set(
        withSequence(
          withTiming(0.75, { duration: 80 }),
          withSpring(1.3, { damping: 5, stiffness: 320 }),
          withSpring(1, { damping: 10, stiffness: 240 }),
        ),
      );
      ring.set(0);
      ring.set(withDelay(60, withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) })));
    } else {
      fill.set(0);
      fill.set(withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) }));
      const step = { duration: 55 };
      shake.set(
        withSequence(
          withTiming(-14, step),
          withTiming(12, step),
          withTiming(-9, step),
          withTiming(6, step),
          withTiming(-3, step),
          withTiming(0, step),
        ),
      );
      pop.set(withSequence(withTiming(1.18, { duration: 120 }), withSpring(1, { damping: 10, stiffness: 260 })));
    }
  };
  return { fill, pop, shake, ring, play };
}

const PX = iconSize.md;
/**
 * Drawn this large and shown at PX: a symbol scaled past the size it was drawn at blurs, so the
 * grow of a press is a scale back up toward 1, never past it.
 */
const BIG = Math.round(PX * 1.35);
const REST = PX / BIG;
const SPARKS = [0, 60, 120, 180, 240, 300];

function MarkIcon({ mark, tint, motion }: { mark: Mark; tint: string; motion: Motion }) {
  const favorite = mark === 'favorite';
  const { fill, pop, shake, ring } = motion;
  const whole = useAnimatedStyle(() => ({
    transform: [{ scale: Math.min(1, REST * pop.get()) }, { rotate: `${shake.get()}deg` }],
  }));
  // The heart grows out of its middle; the bookmark is uncovered from the top.
  const heart = useAnimatedStyle(() => ({
    opacity: fill.get() > 0.02 ? 1 : 0,
    transform: [{ scale: Math.min(1, Math.max(0, fill.get())) }],
  }));
  const ribbon = useAnimatedStyle(() => ({ height: BIG * Math.min(1, Math.max(0, fill.get())) }));
  const circle = useAnimatedStyle(() => ({
    opacity: ring.value > 0 && ring.value < 1 ? 0.7 * (1 - ring.value) : 0,
    transform: [{ scale: 0.6 + ring.value * 1.2 }],
  }));
  return (
    <View style={styles.box}>
      {favorite && (
        <>
          <Animated.View style={[styles.ring, { borderColor: tint }, circle]} pointerEvents="none" />
          {SPARKS.map((deg) => (
            <Spark key={deg} deg={deg} ring={ring} color={tint} />
          ))}
        </>
      )}
      <Animated.View style={[styles.big, whole]}>
        <Icon name={favorite ? 'favorite' : 'later'} px={BIG} color={tint} />
        {favorite ? (
          <Animated.View style={[styles.layer, heart]}>
            <Icon name="favoriteOn" px={BIG} color={tint} />
          </Animated.View>
        ) : (
          <Animated.View style={[styles.layer, styles.clip, ribbon]}>
            <Icon name="laterOn" px={BIG} color={tint} />
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

/** One of the dots thrown out of a heart as it fills. */
function Spark({ deg, ring, color }: { deg: number; ring: SharedValue<number>; color: string }) {
  const rad = (deg * Math.PI) / 180;
  const style = useAnimatedStyle(() => {
    const d = 6 + ring.value * 14;
    return {
      opacity: ring.value > 0 && ring.value < 1 ? 1 - ring.value : 0,
      transform: [
        { translateX: Math.cos(rad) * d },
        { translateY: Math.sin(rad) * d },
        { scale: 1 - ring.value * 0.6 },
      ],
    };
  });
  return <Animated.View style={[styles.spark, { backgroundColor: color }, style]} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  box: { width: PX, height: PX, alignItems: 'center', justifyContent: 'center' },
  big: { width: BIG, height: BIG },
  layer: { position: 'absolute', top: 0, left: 0, width: BIG },
  clip: { overflow: 'hidden', height: 0 },
  ring: {
    position: 'absolute',
    width: PX + 8,
    height: PX + 8,
    borderRadius: (PX + 8) / 2,
    borderWidth: 2,
  },
  spark: { position: 'absolute', width: 4, height: 4, borderRadius: 2 },
});
