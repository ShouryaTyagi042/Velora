import { StyleSheet, View } from 'react-native';

import { radius, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { Text } from './Text';

/** Something went wrong beside content that is still usable. */
export function Notice({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.box, { backgroundColor: c.surfaceAlt }]} accessibilityRole="alert">
      <Text style={styles.text}>{text}</Text>
      <Button title={action} variant="quiet" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingLeft: space.md },
  text: { flex: 1, paddingVertical: space.sm },
});
