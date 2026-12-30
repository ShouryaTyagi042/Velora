import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fill, radius, space, useColors, useReduceMotion, useWide } from '@/theme/theme';

import { Button } from './Button';
import { Text } from './Text';

/** A short question or list over the page: from the bottom edge on a phone, centred on a desktop. */
export function Sheet({
  title,
  onClose,
  children,
  tall,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Fills the page, for a list with a field over it: it shrinks above the keyboard. Closed with Done. */
  tall?: boolean;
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
      <KeyboardAvoidingView behavior="padding" enabled={tall} style={[styles.root, wide && styles.centred]}>
        <Pressable
          style={[fill, { backgroundColor: c.overlay }]}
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
            wide
              ? [styles.dialog, tall && styles.tallDialog]
              : [
                  styles.bottom,
                  tall
                    ? [styles.fills, { marginTop: insets.top + space.xl }]
                    : { paddingBottom: insets.bottom + space.lg },
                ],
          ]}>
          <View style={styles.head}>
            <Text
              variant="headline"
              accessibilityRole="header"
              numberOfLines={tall ? 1 : undefined}
              style={styles.title}>
              {title}
            </Text>
            {tall && <Button title="Done" variant="quiet" onPress={onClose} style={styles.done} />}
          </View>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  centred: { justifyContent: 'center', alignItems: 'center' },
  panel: { padding: space.xl, gap: space.md },
  bottom: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  fills: { flex: 1, paddingTop: space.md, paddingBottom: 0 },
  tallDialog: { height: 600, maxHeight: '90%' },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
  done: { paddingRight: 0 },
  dialog: { width: 420, borderRadius: radius.lg },
});
