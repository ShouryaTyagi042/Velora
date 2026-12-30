import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fill, radius, space, useColors, useReduceMotion, useWide } from '@/theme/theme';

import { Text } from './Text';

/** A short question or list over the page: from the bottom edge on a phone, centred on a desktop. */
export function Sheet({
  title,
  onClose,
  children,
  clear,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The page behind isn't dimmed: what is done here shows there. */
  clear?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const reduce = useReduceMotion();
  return (
    <Modal
      visible
      transparent
      animationType={reduce ? 'none' : 'fade'}
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      <View style={[styles.root, wide && styles.centred]}>
        <Pressable
          style={[fill, !clear && { backgroundColor: c.overlay }]}
          onPress={onClose}
          focusable={false}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            { backgroundColor: c.surface },
            wide ? styles.dialog : [styles.bottom, { paddingBottom: insets.bottom + space.lg }],
          ]}>
          <Text variant="headline" accessibilityRole="header">
            {title}
          </Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  centred: { justifyContent: 'center', alignItems: 'center' },
  panel: { padding: space.xl, gap: space.md },
  bottom: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  dialog: { width: 420, borderRadius: radius.lg },
});
