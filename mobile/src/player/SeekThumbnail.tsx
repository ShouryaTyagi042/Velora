import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import type { Storyboard } from '@/api/media';
import { palette, radius } from '@/theme/theme';

const MAX_WIDTH = 168;
const MAX_HEIGHT = 132; // leaves room above the seek bar with the phone on its side

const scaleOf = (s: Storyboard) => Math.min(MAX_WIDTH / s.tileWidth, MAX_HEIGHT / s.tileHeight);
export const seekThumbnailWidth = (s: Storyboard) => Math.round(s.tileWidth * scaleOf(s));

/** The frame at `seconds`: a window on the film's sheet of thumbnails, so moving it loads nothing. */
export function SeekThumbnail({
  sheet,
  uri,
  seconds,
  onError,
}: {
  sheet: Storyboard;
  uri: string;
  seconds: number;
  onError: () => void;
}) {
  const width = seekThumbnailWidth(sheet);
  const height = Math.round(sheet.tileHeight * scaleOf(sheet));
  const i = Math.min(Math.max(Math.floor((seconds * 1000) / sheet.intervalMs), 0), sheet.count - 1);
  const x = (i % sheet.columns) * width;
  const y = Math.floor(i / sheet.columns) * height;
  return (
    <View style={[styles.window, { width, height }]}>
      <Image
        source={authedSource(uri)}
        style={{
          width: width * sheet.columns,
          height: height * sheet.rows,
          transform: [{ translateX: -x }, { translateY: -y }],
        }}
        contentFit="fill"
        cachePolicy="memory-disk"
        onError={onError}
        accessible={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden', borderRadius: radius.sm, backgroundColor: palette.dark.surfaceAlt },
});
