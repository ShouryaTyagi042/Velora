import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import { baseUrl } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Text } from '@/components/Text';
import { useSettings } from '@/settings/settings';
import { hitTarget, radius, space, useColors } from '@/theme/theme';

function Row({ label, detail, children }: { label: string; detail?: string; children?: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.row, { backgroundColor: c.surface }]}>
      <View style={styles.flex}>
        <Text>{label}</Text>
        {detail && (
          <Text variant="caption" muted>
            {detail}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

export default function Settings() {
  const c = useColors();
  const { state, signOut } = useAuth();
  const s = useSettings();
  const user = state.status === 'signedIn' ? state.user : null;
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic">
      <Text variant="caption" muted style={styles.section}>
        PLAYBACK
      </Text>
      <Row label="Long-press previews" detail="Hold a video to start a short silent montage.">
        <Switch
          value={s.previewsEnabled}
          onValueChange={s.setPreviewsEnabled}
          accessibilityLabel="Long-press previews"
          trackColor={{ true: c.accent }}
        />
      </Row>
      <Row label="Comic page turns" detail={s.readingDirection === 'horizontal' ? 'Swipe sideways' : 'Scroll down'}>
        <Switch
          value={s.readingDirection === 'vertical'}
          onValueChange={(v) => s.setReadingDirection(v ? 'vertical' : 'horizontal')}
          accessibilityLabel="Vertical scrolling for comics"
          trackColor={{ true: c.accent }}
        />
      </Row>
      <Text variant="caption" muted style={styles.section}>
        ACCOUNT
      </Text>
      <Row label={user ? `Signed in as ${user.username}` : 'Signed in'} detail={baseUrl} />
      <Button title="Sign out" variant="secondary" onPress={() => void signOut()} style={styles.signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.sm },
  section: { marginTop: space.lg, marginLeft: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    minHeight: hitTarget + space.md,
    borderRadius: radius.md,
  },
  flex: { flex: 1, gap: 2 },
  signOut: { marginTop: space.lg },
});
