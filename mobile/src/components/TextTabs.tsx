import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { haptic } from '@/haptics';
import { hitTarget, space, useColors } from '@/theme/theme';

import { Text } from './Text';

export type TextTab<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  tabs: TextTab<T>[];
  value: T;
  onChange: (v: T) => void;
  /** Over a picture: one colour for all, set apart by weight and the line. */
  color?: string;
};

/** Parts of a page as words in a row, the current one underlined. Scrolls sideways when they don't fit. */
export function TextTabs<T extends string>({ tabs, value, onChange, color }: Props<T>) {
  const c = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable
            key={t.value}
            accessibilityRole="tab"
            aria-selected={on}
            onPress={() => {
              if (on) return;
              haptic.tap();
              onChange(t.value);
            }}
            style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}>
            <Text variant="label" color={color ?? (on ? c.text : c.textMuted)}>
              {t.label}
            </Text>
            <View style={[styles.line, on && { backgroundColor: color ?? c.text }]} />
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  row: { gap: space.lg },
  tab: { height: hitTarget, justifyContent: 'center', gap: 3 },
  line: { height: 2, borderRadius: 1 },
});
