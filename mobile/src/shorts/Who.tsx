import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { openActor } from '@/nav';
import { hitTarget, palette, space } from '@/theme/theme';

/** Who is in a short, each leading to their page. */
export function Who({ names }: { names?: string[] }) {
  if (!names?.length) return null;
  return (
    <View style={styles.row} pointerEvents="box-none">
      {names.slice(0, 3).map((name) => (
        <Pressable
          key={name}
          accessibilityRole="link"
          accessibilityLabel={`Actor: ${name}`}
          onPress={() => openActor(name)}
          style={({ pressed }) => [styles.name, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="label" color={palette.dark.text} numberOfLines={1}>
            {name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg },
  name: { minHeight: hitTarget - space.sm, justifyContent: 'center' },
});
