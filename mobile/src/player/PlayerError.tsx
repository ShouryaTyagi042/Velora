import type { PlayerError as VideoError } from 'expo-video';
import { Platform, StyleSheet, View } from 'react-native';

import type { Media } from '@/api/media';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { close } from '@/nav';
import { palette, space } from '@/theme/theme';

const c = palette.dark;

function reason(m: Media): string {
  if (m.unreadable) return 'The file looks damaged: the server couldn’t read it either. Try replacing it.';
  if (Platform.OS === 'ios' && /matroska|webm/.test(m.mimeType ?? ''))
    return 'iPhone can’t play MKV or WebM files. Converting it to MP4 will fix it.';
  if (Platform.OS === 'web')
    return 'Browsers can’t sign in to Velora’s video stream yet. Watch it in the phone app instead.';
  return 'The connection may have dropped, or the file is in a format this phone can’t play.';
}

/** Why it stopped and what to do. The decoder's own words are last, for whoever has to fix it. */
export function PlayerError({ media, error, onRetry }: { media: Media; error?: VideoError; onRetry: () => void }) {
  return (
    <View style={styles.root} accessibilityRole="alert">
      <Text variant="title" color={c.text} style={styles.text}>
        This film won’t play
      </Text>
      <Text color={c.text} style={styles.text}>
        {reason(media)}
      </Text>
      <View style={styles.actions}>
        <Button title="Try again" onPress={onRetry} dark />
        <Button title="Close" variant="secondary" onPress={close} dark />
      </View>
      {!!error?.message && (
        <Text variant="caption" color={c.textMuted} numberOfLines={3} style={styles.text}>
          {error.message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: c.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    gap: space.md,
  },
  text: { textAlign: 'center', maxWidth: 420 },
  actions: { flexDirection: 'row', gap: space.md, marginVertical: space.md },
});
