import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/theme';

import { Text } from './Text';

export function EmptyView({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.center}>
      <Text variant="headline">{title}</Text>
      {detail && (
        <Text muted style={styles.detail}>
          {detail}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.sm },
  detail: { textAlign: 'center' },
});
