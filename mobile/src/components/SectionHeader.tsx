import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { hitTarget, space, useColors, useGutter } from '@/theme/theme';

import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  action?: { title: string; onPress: () => void };
  /** Controls at the far end. */
  children?: ReactNode;
  /** The parent already keeps the page's margin. */
  flush?: boolean;
};

/** Names a section and, when there is more than fits, leads to all of it. */
export function SectionHeader({ title, action, children, flush }: Props) {
  const c = useColors();
  const gutter = useGutter();
  return (
    <View style={[styles.row, !flush && { paddingHorizontal: gutter }]}>
      <Text variant="section" accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {children}
      {action && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${action.title}: ${title}`}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="label" color={c.textMuted}>
            {action.title}
          </Text>
          <Icon name="chevron" size="sm" color={c.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: hitTarget },
  title: { flex: 1 },
  action: { flexDirection: 'row', alignItems: 'center', height: hitTarget, paddingLeft: space.md },
});
