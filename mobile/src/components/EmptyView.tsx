import { StyleSheet, View } from 'react-native';

import { maxWidth, space, useColors } from '@/theme/theme';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

type Props = { title: string; detail?: string; icon?: IconName; action?: { title: string; onPress: () => void } };

export function EmptyView({ title, detail, icon, action }: Props) {
  const c = useColors();
  return (
    <View style={styles.center}>
      {icon && <Icon name={icon} size="xl" color={c.textFaint} />}
      <Text variant="headline" style={styles.text}>
        {title}
      </Text>
      {detail && (
        <Text muted style={styles.text}>
          {detail}
        </Text>
      )}
      {action && <Button title={action.title} variant="secondary" onPress={action.onPress} style={styles.action} />}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.sm },
  text: { textAlign: 'center', maxWidth: maxWidth.form },
  action: { marginTop: space.md },
});
