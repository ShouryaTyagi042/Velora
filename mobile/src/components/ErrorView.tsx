import { StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { space } from '@/theme/theme';

import { Button } from './Button';
import { Text } from './Text';

export function messageFor(error: Error): { title: string; detail: string } {
  if (error instanceof ApiError) {
    if (error.status === 0)
      return { title: "Can't reach Velora", detail: `${error.message}. Is the server running and on the same Wi-Fi?` };
    if (error.status === 404) return { title: 'Not found', detail: error.message };
    return { title: 'Something went wrong', detail: error.message };
  }
  return { title: 'Something went wrong', detail: error.message };
}

export function ErrorView({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { title, detail } = messageFor(error);
  return (
    <View style={styles.center} accessibilityRole="alert">
      <Text variant="headline">{title}</Text>
      <Text muted style={styles.detail}>
        {detail}
      </Text>
      {onRetry && <Button title="Try again" variant="secondary" onPress={onRetry} />}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.md },
  detail: { textAlign: 'center' },
});
