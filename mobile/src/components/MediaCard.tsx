import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { Media } from '@/api/media';
import { formatDuration } from '@/format';
import { space } from '@/theme/theme';

import { Poster } from './Poster';
import { Text } from './Text';

type Props = { media: Media; width: number };

function MediaCardImpl({ media, width }: Props) {
  const subtitle =
    media.kind === 'video'
      ? [media.actors?.[0]?.name, media.video && formatDuration(media.video.durationMs)].filter(Boolean).join(' · ') ||
        'Video'
      : `${media.comic?.pageCount ?? 0} pages`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${media.title}, ${media.kind === 'video' ? 'video' : 'comic'}`}
      onPress={() => router.push({ pathname: '/media/[id]', params: { id: media.id } })}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.75 : 1 }]}>
      <Poster media={media} />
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
  title: { marginTop: space.sm },
});
