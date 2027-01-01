import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { SortOrder } from '@/api/media';
import { haptic } from '@/haptics';
import { hitTarget, space, useColors } from '@/theme/theme';

import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Tick } from './Tick';

export type { SortOrder };

export type SortOption<T extends string> = {
  value: T;
  label: string;
  /** What each direction means, for a sort that can be turned around; none for one that can't. */
  ways?: { asc: string; desc: string };
  /** Which way it runs when first chosen. Ascending by default. */
  natural?: SortOrder;
};

type Props<T extends string> = {
  value: T;
  options: SortOption<T>[];
  /** Which way the list runs now; the option's natural way when left out. */
  order?: SortOrder;
  /** A new sort comes with its natural order; choosing the same one again turns it around. */
  onChange: (v: T, order: SortOrder) => void;
};

export const naturalOrder = <T extends string>(o: SortOption<T> | undefined): SortOrder => o?.natural ?? 'asc';
const flip = (o: SortOrder): SortOrder => (o === 'asc' ? 'desc' : 'asc');
const arrow = (o: SortOrder) => (o === 'asc' ? 'ascending' : 'descending');

/**
 * Says what the list is sorted by, and which way, as a music app's playlists do: the arrow turns it
 * around, and in the sheet choosing the sort already chosen turns it around too.
 */
export function SortMenu<T extends string>({ value, options, order, onChange }: Props<T>) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value) ?? options[0];
  const way = order ?? naturalOrder(current);
  const turns = !!current.ways;
  const spoken = `${current.label}${current.ways ? `, ${current.ways[way].toLowerCase()}` : ''}`;
  const choose = (o: SortOption<T>) => {
    haptic.tap();
    onChange(o.value, o.value === value && o.ways ? flip(way) : naturalOrder(o));
  };
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sorted by ${spoken}. Change`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="label" color={c.textMuted}>
          {current.label}
        </Text>
        {!turns && <Icon name="expand" size="sm" color={c.textMuted} />}
      </Pressable>
      {turns && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${current.ways![way]}. Turn around`}
          onPress={() => choose(current)}
          hitSlop={{ left: space.xs, right: space.sm }}
          style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.6 : 1 }]}>
          <Icon name={arrow(way)} size="sm" color={c.textMuted} />
        </Pressable>
      )}
      {open && (
        <Sheet title="Sort by" onClose={() => setOpen(false)}>
          <View accessibilityRole="radiogroup">
            {options.map((o) => {
              const on = o.value === value;
              const shown = on ? way : naturalOrder(o);
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="radio"
                  accessibilityLabel={o.ways ? `${o.label}, ${o.ways[shown].toLowerCase()}` : o.label}
                  accessibilityHint={on && o.ways ? 'Choose again to turn it around' : undefined}
                  aria-checked={on}
                  onPress={() => {
                    choose(o);
                    setOpen(false);
                  }}
                  style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}>
                  <View style={styles.flex}>
                    <Text variant="label" muted={!on}>
                      {o.label}
                    </Text>
                    {on && o.ways && (
                      <Text variant="meta" muted>
                        {o.ways[shown]}
                      </Text>
                    )}
                  </View>
                  {o.ways ? on && <Icon name={arrow(shown)} color={c.accent} /> : <Tick on={on} />}
                </Pressable>
              );
            })}
          </View>
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: hitTarget },
  arrow: { height: hitTarget, minWidth: 28, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget + space.xs },
  flex: { flex: 1 },
});
