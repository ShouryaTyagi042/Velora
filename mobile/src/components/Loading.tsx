import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useColors } from '@/theme/theme';

export function Loading() {
  const c = useColors();
  return (
    <View style={styles.center} accessibilityLabel="Loading">
      <ActivityIndicator color={c.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 } });
