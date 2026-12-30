import { Pressable, StyleSheet, View } from 'react-native';

import { openTag } from '@/nav';
import { hitTarget, radius, space, useColors } from '@/theme/theme';

import { Text } from './Text';

/** Tags, each leading to everything that has it. */
export function TagLinks({ names }: { names: string[] }) {
  const c = useColors();
  return (
    <View style={styles.row}>
      {names.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="link"
          accessibilityLabel={`Tag: ${name}`}
          onPress={() => openTag(name)}
          style={({ pressed }) => [styles.tag, { backgroundColor: c.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="label" numberOfLines={1}>
            {name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tag: {
    minHeight: hitTarget - space.xs,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
});
