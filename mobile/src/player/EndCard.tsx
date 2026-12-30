import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { authedSource } from '@/api/client';
import { thumbnailUrl, type Media } from '@/api/media';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { fill, palette, radius, space } from '@/theme/theme';

const c = palette.dark;

/** What the film leaves you with: the next one by the same actor, or this one again. */
export function EndCard({ next, onReplay, onNext }: { next?: Media; onReplay: () => void; onNext: () => void }) {
  const thumb = next && thumbnailUrl(next);
  return (
    <View style={[fill, styles.wrap]} pointerEvents="box-none">
      {next && (
        <View style={styles.next}>
          {thumb && <Image source={authedSource(thumb)} style={styles.thumb} contentFit="cover" cachePolicy="disk" />}
          <View style={styles.text}>
            <Text variant="meta" color={c.textMuted}>
              Next with {next.actors?.[0]?.name}
            </Text>
            <Text variant="headline" color={c.text} numberOfLines={2}>
              {next.title}
            </Text>
          </View>
        </View>
      )}
      <View style={styles.actions}>
        {next && <Button title="Play next" icon="play" onPress={onNext} dark />}
        <Button title="Watch again" icon="replay" variant="secondary" onPress={onReplay} dark />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    padding: space.lg,
    backgroundColor: c.overlay,
  },
  next: { flexDirection: 'row', alignItems: 'center', gap: space.md, maxWidth: 420 },
  thumb: { width: 160, aspectRatio: 16 / 9, borderRadius: radius.sm, backgroundColor: c.surfaceAlt },
  text: { flexShrink: 1, gap: space.xs },
  actions: { flexDirection: 'row', gap: space.md },
});
