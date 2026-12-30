import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/theme';

import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export type Question = { title: string; detail: string; action: string; onConfirm: () => void };

/** Asks before something that can't be undone. Closing it any other way than the red button means no. */
export function ConfirmDialog({ question, onClose }: { question?: Question; onClose: () => void }) {
  if (!question) return null;
  return (
    <Sheet title={question.title} onClose={onClose}>
      <Text muted>{question.detail}</Text>
      <View style={styles.actions}>
        <Button title="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
        <Button
          title={question.action}
          variant="destroy"
          onPress={() => {
            onClose();
            question.onConfirm();
          }}
          style={styles.flex}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  flex: { flex: 1 },
});
