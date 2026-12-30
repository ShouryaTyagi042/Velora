import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { authedSource } from '@/api/client';
import { thumbnailUrl, type Media } from '@/api/media';
import { PreviewOverlay } from '@/preview/PreviewProvider';
import { motion, radius, space, useColors, useReduceMotion } from '@/theme/theme';

import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';
import { Text } from './Text';

/** The card/detail image: the thumbnail when there is one, a kind icon while pending or on error. */
export function Poster({
  media,
  style,
  large,
  previewKey = media.id,
}: {
  media: Media;
  style?: ViewStyle;
  large?: boolean;
  previewKey?: string;
}) {
  const c = useColors();
  const reduce = useReduceMotion();
  const uri = thumbnailUrl(media);
  const [failed, setFailed] = useState<string>();
  const aspect = media.kind === 'video' ? 16 / 9 : 2 / 3;
  const pending = media.kind === 'video' && !media.video?.hasThumbnail && !media.unreadable;
  return (
    <View style={[styles.frame, { aspectRatio: aspect, backgroundColor: c.surfaceAlt }, style]}>
      {uri && failed !== uri ? (
        <Image
          source={authedSource(uri)}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="disk"
          transition={reduce ? 0 : motion.fast}
          onError={() => setFailed(uri)}
          accessible={false}
        />
      ) : (
        <View style={styles.center}>
          <Icon name={media.kind} size={large ? 'xl' : 'lg'} color={c.textMuted} />
          {pending && (
            <Text variant="caption" muted>
              Preparing preview…
            </Text>
          )}
          {media.unreadable && (
            <Text variant="caption" muted>
              Can’t read this file
            </Text>
          )}
        </View>
      )}
      <PreviewOverlay previewKey={previewKey} />
      <ProgressBar media={media} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', borderRadius: radius.md, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs },
});
