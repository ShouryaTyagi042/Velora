import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import type { Media } from '@/api/media';
import { usePreview } from '@/preview/PreviewProvider';
import { formatDuration } from '@/format';
import { space } from '@/theme/theme';

import { Poster } from './Poster';
import { Text } from './Text';

/** previewKey: needed when the same media can be on screen twice; defaults to its id. */
type Props = { media: Media; width: number; previewKey?: string };

function MediaCardImpl({ media, width, previewKey = media.id }: Props) {
  const preview = usePreview();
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
      onLongPress={preview && media.video?.hasPreview ? () => preview.start(media, previewKey) : undefined}
      delayLongPress={350}
      accessibilityHint={media.video?.hasPreview ? 'Press and hold to preview' : undefined}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.75 : 1 }]}>
      <Poster media={media} previewKey={previewKey} />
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
