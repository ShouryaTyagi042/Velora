import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { hitTarget, space, useColors } from '@/theme/theme';

import { Icon } from './Icon';
import { OptionSheet } from './OptionSheet';
import { Text } from './Text';

export type SortOption<T extends string> = { value: T; label: string };

type Props<T extends string> = { value: T; options: SortOption<T>[]; onChange: (v: T) => void };

/** Says what the list is sorted by; pressing it offers the others. */
export function SortMenu<T extends string>({ value, options, onChange }: Props<T>) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const label = (options.find((o) => o.value === value) ?? options[0]).label;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Sorted by ${label.toLowerCase()}. Change`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="label" color={c.textMuted}>
          {label}
        </Text>
        <Icon name="expand" size="sm" color={c.textMuted} />
      </Pressable>
      {open && (
        <OptionSheet
          title="Sort by"
          value={value}
          options={options}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: hitTarget },
});
