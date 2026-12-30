import { StyleSheet, View } from 'react-native';

import { ApiError, baseUrl } from '@/api/client';
import { palette, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

/** What happened, why, and what to do next — in words a person can act on. */
export function messageFor(error: Error): { title: string; detail: string; offline: boolean } {
  if (error instanceof ApiError) {
    if (error.status === 0)
      return {
        title: "Can't reach your Velora server",
        detail: `Tried ${baseUrl}. Check the server is running and this phone is on the same network.`,
        offline: true,
      };
    if (error.status === 404)
      return {
        title: 'This is no longer in your library',
        detail: 'It may have been moved or renamed. A rescan will pick up the new location.',
        offline: false,
      };
    if (error.status === 401) return { title: 'Signed out', detail: 'Sign in again to keep watching.', offline: false };
    if (error.status === 429)
      return {
        title: 'Slow down a little',
        detail: 'Too many requests at once. Try again in a moment.',
        offline: false,
      };
    if (error.status === 503)
      return {
        title: 'Velora is starting up or its database is down',
        detail: 'Try again in a few seconds.',
        offline: false,
      };
    if (error.status >= 500)
      return {
        title: 'The server hit a problem',
        detail: 'Try again in a moment. If it keeps happening, check the server log.',
        offline: false,
      };
    return { title: 'That didn’t work', detail: error.message, offline: false };
  }
  return { title: 'Something went wrong', detail: error.message, offline: false };
}

export function ErrorView({ error, onRetry, dark }: { error: Error; onRetry?: () => void; dark?: boolean }) {
  const theme = useColors();
  const c = dark ? palette.dark : theme;
  const { title, detail, offline } = messageFor(error);
  return (
    <View style={styles.center} accessibilityRole="alert">
      <Icon name={offline ? 'wifiOff' : 'refresh'} size="xl" color={c.textMuted} />
      <Text variant="headline" color={c.text} style={styles.text}>
        {title}
      </Text>
      <Text color={c.textMuted} style={styles.text}>
        {detail}
      </Text>
      {onRetry && <Button title="Try again" variant="secondary" onPress={onRetry} dark={dark} />}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
  text: { textAlign: 'center' },
});
