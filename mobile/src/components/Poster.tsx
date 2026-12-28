import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { thumbnailUrl, type Media } from '@/api/media';
import { radius, useColors } from '@/theme/theme';

import { ProgressBar } from './ProgressBar';
import { Text } from './Text';

/** The card/detail image: the thumbnail when there is one, a kind glyph while pending or on error. */
export function Poster({ media, style, large }: { media: Media; style?: ViewStyle; large?: boolean }) {
  const c = useColors();
  const uri = thumbnailUrl(media);
  const [failed, setFailed] = useState<string>();
  const aspect = media.kind === 'video' ? 16 / 9 : 2 / 3;
  const pending = media.kind === 'video' && !media.video?.hasThumbnail;
  return (
    <View style={[styles.frame, { aspectRatio: aspect, backgroundColor: c.surfaceAlt }, style]}>
      {uri && failed !== uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          transition={150}
          onError={() => setFailed(uri)}
        />
      ) : (
        <View style={styles.center}>
          <Text variant={large ? 'largeTitle' : 'title'} muted>
            {media.kind === 'video' ? '▶' : '▤'}
          </Text>
          {pending && (
            <Text variant="caption" muted>
              Preparing…
            </Text>
          )}
        </View>
      )}
      <ProgressBar media={media} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', borderRadius: radius.md, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
});
