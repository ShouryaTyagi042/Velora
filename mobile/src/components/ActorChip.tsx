import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import type { ActorTag } from '@/api/media';
import { radius, space, useColors } from '@/theme/theme';

import { Text } from './Text';

type Props = { tag: ActorTag; onRemove?: () => void };

/** Tapping opens Videos filtered by this actor, whatever the tag's source. */
export function ActorChip({ tag, onRemove }: Props) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Videos with ${tag.name}`}
      onPress={() => router.navigate({ pathname: '/videos', params: { actor: tag.name } })}
      style={({ pressed }) => [styles.chip, { backgroundColor: c.surfaceAlt, opacity: pressed ? 0.7 : 1 }]}>
      <Text variant="caption">{tag.name}</Text>
      {onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${tag.name}`}
          hitSlop={12}
          onPress={onRemove}
          style={styles.remove}>
          <Text variant="caption" muted>
            ✕
          </Text>
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    minHeight: 32,
    borderRadius: radius.pill,
  },
  remove: { paddingLeft: space.xs },
});
