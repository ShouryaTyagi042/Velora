import { Pressable, StyleSheet, View } from 'react-native';

import { haptic } from '@/haptics';
import { hitTarget, space, useColors } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Tick } from './Tick';

export type Option<T extends string> = { value: T; label: string; icon?: IconName };

type Props<T extends string> = {
  title: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  onClose: () => void;
};

/** One of a few: choosing closes it. */
export function OptionSheet<T extends string>({ title, value, options, onChange, onClose }: Props<T>) {
  const c = useColors();
  return (
    <Sheet title={title} onClose={onClose}>
      <View accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              aria-checked={on}
              onPress={() => {
                haptic.tap();
                onChange(o.value);
                onClose();
              }}
              style={({ pressed }) => [styles.option, { opacity: pressed ? 0.6 : 1 }]}>
              {o.icon && <Icon name={o.icon} color={on ? c.text : c.textMuted} />}
              <Text variant="label" muted={!on} style={styles.flex}>
                {o.label}
              </Text>
              <Tick on={on} />
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget + space.xs },
  flex: { flex: 1 },
});
