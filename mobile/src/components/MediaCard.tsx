import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Media } from '@/api/media';
import { radius, space, useColors } from '@/theme/theme';

import { Text } from './Text';

type Props = { media: Media; width: number };

function MediaCardImpl({ media, width }: Props) {
  const c = useColors();
  const aspect = media.kind === 'video' ? 16 / 9 : 2 / 3;
  const subtitle =
    media.kind === 'video' ? (media.actors?.[0]?.name ?? 'Video') : `${media.comic?.pageCount ?? 0} pages`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${media.title}, ${media.kind === 'video' ? 'video' : 'comic'}`}
      onPress={() => router.push({ pathname: '/media/[id]', params: { id: media.id } })}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.75 : 1 }]}>
      <View style={[styles.poster, { aspectRatio: aspect, backgroundColor: c.surfaceAlt }]}>
        <Text variant="title" muted>
          {media.kind === 'video' ? '▶' : '▤'}
        </Text>
      </View>
      <Text variant="headline" numberOfLines={1} style={styles.title}>
        {media.title}
      </Text>
      <Text variant="caption" muted numberOfLines={1}>
        {subtitle}
      </Text>
    </Pressable>
  );
}

export const MediaCard = memo(MediaCardImpl);

const styles = StyleSheet.create({
  poster: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  title: { marginTop: space.sm },
});
