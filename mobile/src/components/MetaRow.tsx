import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/theme';

import { Text } from './Text';

/** Short facts side by side, set apart by space alone. Falsy ones drop out. */
export function MetaRow({ facts, color }: { facts: (string | false | undefined)[]; color?: string }) {
  const shown = facts.filter((f): f is string => !!f);
  if (shown.length === 0) return null;
  return (
    <View style={styles.row}>
      {shown.map((f) => (
        <Text key={f} muted color={color}>
          {f}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg } });
