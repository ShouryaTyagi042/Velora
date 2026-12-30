import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { space, useColors, useGutter } from '@/theme/theme';

import { Text } from './Text';

type Props = {
  title: string;
  /** How much there is, beside the title. */
  detail?: string;
  trailing?: ReactNode;
  children: ReactNode;
};

/** A tab screen: safe-area top inset, a page title, optional trailing controls. */
export function Screen({ title, detail, trailing, children }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  return (
    <View style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={[styles.header, { paddingHorizontal: gutter }]}>
        <View style={styles.words}>
          <Text variant="display" accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          {!!detail && (
            <Text variant="meta" muted numberOfLines={1} style={styles.detail}>
              {detail}
            </Text>
          )}
        </View>
        {trailing}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingTop: space.sm,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  words: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  detail: { flexShrink: 1 },
});
