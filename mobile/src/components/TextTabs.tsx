import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { haptic } from '@/haptics';
import { hitTarget, space, typography, useColors, useReduceMotion } from '@/theme/theme';

import { Text } from './Text';

export type TextTab<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  tabs: TextTab<T>[];
  value: T;
  /** Where the line slides in from when the tabs first show; otherwise it starts in place. */
  from?: T;
  onChange: (v: T) => void;
  /** Over a picture: one colour for all, set apart by weight and the line. */
  color?: string;
};

const LINE = 2;
const GAP = 3;
/** Where the line sits: under the word, the pair centred in the touch target. */
const LINE_TOP = (hitTarget - (typography.label.lineHeight + GAP + LINE)) / 2 + typography.label.lineHeight + GAP;

/**
 * Parts of a page as words in a row, the current one underlined. The line slides from one to the
 * next. Scrolls sideways when they don't fit.
 */
export function TextTabs<T extends string>({ tabs, value, from, onChange, color }: Props<T>) {
  const c = useColors();
  const reduce = useReduceMotion();
  const [boxes, setBoxes] = useState<Partial<Record<string, { x: number; width: number }>>>({});
  const box = boxes[value];
  const start = from !== undefined && from !== value ? boxes[from] : undefined;
  const waiting = from !== undefined && from !== value && !start; // for the tab it comes from
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useSharedValue(false);
  useEffect(() => {
    if (!box || (waiting && !placed.get())) return;
    const spring = (v: number) => withSpring(v, { damping: 18, stiffness: 220, mass: 0.7 });
    if (!placed.get()) {
      // First showing: in place, or sliding over from the tab that was left.
      placed.set(true);
      if (start && !reduce) {
        x.set(start.x);
        width.set(start.width);
        x.set(spring(box.x));
        width.set(spring(box.width));
      } else {
        x.set(box.x);
        width.set(box.width);
      }
      return;
    }
    x.set(reduce ? box.x : spring(box.x));
    width.set(reduce ? box.width : spring(box.width));
  }, [box, start, waiting, reduce, x, width, placed]);
  const line = useAnimatedStyle(() => ({
    opacity: placed.get() ? 1 : 0,
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.value === value;
        const tint = color ?? (on ? c.text : c.textMuted);
        return (
          <Pressable
            key={t.value}
            accessibilityRole="tab"
            aria-selected={on}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              setBoxes((b) =>
                b[t.value]?.x === x && b[t.value]?.width === width ? b : { ...b, [t.value]: { x, width } },
              );
            }}
            onPress={() => {
              if (on) return;
              haptic.tap();
              onChange(t.value);
            }}
            style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}>
            <Text variant="label" color={tint}>
              {t.label}
            </Text>
            <View style={styles.space} />
          </Pressable>
        );
      })}
      <Animated.View
        pointerEvents="none"
        style={[styles.line, { top: LINE_TOP, backgroundColor: color ?? c.text }, line]}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  row: { gap: space.lg },
  tab: { height: hitTarget, justifyContent: 'center', gap: GAP },
  space: { height: LINE },
  line: { position: 'absolute', left: 0, height: LINE, borderRadius: LINE / 2 },
});
