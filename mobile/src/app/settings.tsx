import { router } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { baseUrl } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { messageFor } from '@/components/ErrorView';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { useScan } from '@/hooks/useScan';
import { useSettings, type ReadingDirection } from '@/settings/settings';
import { hitTarget, maxWidth, radius, space, useColors, useGutter } from '@/theme/theme';

// react-native-web paints the knob its own teal when on; the prop exists only there.
const webThumb = Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : undefined;

/** Related settings on one surface, told apart by hairlines. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={styles.section}>
      <Text variant="label" muted accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.group, { backgroundColor: c.surface }]}>
        {Children.toArray(children).map((row, i) => (
          <View key={i} style={i > 0 && [styles.ruled, { borderTopColor: c.border }]}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

function Row({ label, detail, children }: { label: string; detail?: string; children?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text variant="label">{label}</Text>
        {detail && (
          <Text variant="meta" muted accessibilityLiveRegion="polite">
            {detail}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

/** A row that leads somewhere: all of it can be pressed. */
function LinkRow({ label, detail, onPress }: { label: string; detail: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Row label={label} detail={detail}>
        <Icon name="chevron" color={c.textMuted} />
      </Row>
    </Pressable>
  );
}

const DIRECTIONS: { value: ReadingDirection; label: string }[] = [
  { value: 'horizontal', label: 'Sideways' },
  { value: 'vertical', label: 'Down' },
];

/** Two named choices, so both can be read; a switch would only say on or off. */
function DirectionPicker() {
  const c = useColors();
  const { readingDirection, setReadingDirection } = useSettings();
  return (
    <View style={[styles.segments, { backgroundColor: c.surfaceAlt }]} accessibilityRole="radiogroup">
      {DIRECTIONS.map(({ value, label }) => {
        const on = value === readingDirection;
        return (
          <Pressable
            key={value}
            accessibilityRole="radio"
            aria-checked={on}
            onPress={() => {
              haptic.tap();
              setReadingDirection(value);
            }}
            style={[styles.segment, on && { backgroundColor: c.primary }]}>
            <Text variant="caption" color={on ? c.primaryText : c.textMuted}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Rescan() {
  const { scan, scanning, job, error, finished } = useScan(() => {});
  let detail = 'Finds files added, moved or removed on the server.';
  if (scanning) detail = job && job.total > 0 ? `Scanning… ${job.done} found` : 'Scanning…';
  else if (error) detail = `Didn’t finish. ${messageFor(error).title}.`;
  else if (finished) detail = 'Up to date.';
  return (
    <Row label="Rescan library" detail={detail}>
      <Button title={error ? 'Try again' : 'Rescan'} variant="secondary" onPress={() => void scan()} busy={scanning} />
    </Row>
  );
}

export default function Settings() {
  const c = useColors();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const { state, signOut } = useAuth();
  const s = useSettings();
  const user = state.status === 'signedIn' ? state.user : null;
  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.content, { paddingHorizontal: gutter, paddingBottom: insets.bottom + space.xxl }]}
      contentInsetAdjustmentBehavior="automatic">
      <Section title="Watching">
        <Row label="Long-press previews" detail="Hold a video to start a short silent montage.">
          <Switch
            value={s.previewsEnabled}
            onValueChange={s.setPreviewsEnabled}
            accessibilityLabel="Long-press previews"
            trackColor={{ true: c.accent, false: c.border }}
            {...webThumb}
          />
        </Row>
        <Row
          label="Sound on Home’s films"
          detail="The film at the top of Home and its big cards. Also their speaker buttons.">
          <Switch
            value={s.heroSound}
            onValueChange={s.setHeroSound}
            accessibilityLabel="Sound on Home’s films"
            trackColor={{ true: c.accent, false: c.border }}
            {...webThumb}
          />
        </Row>
        <Row label="Sound on cards" detail="Clips playing on cards. One card is heard at a time.">
          <Switch
            value={s.cardSound}
            onValueChange={s.setCardSound}
            accessibilityLabel="Sound on cards"
            trackColor={{ true: c.accent, false: c.border }}
            {...webThumb}
          />
        </Row>
      </Section>
      <Section title="Reading">
        <Row label="Turn pages" detail="Also in the reader’s motion controls.">
          <DirectionPicker />
        </Row>
        <Row label="Covers in Shorts" detail="Start each comic short with the comic’s cover.">
          <Switch
            value={s.shortsCovers}
            onValueChange={s.setShortsCovers}
            accessibilityLabel="Covers in Shorts"
            trackColor={{ true: c.accent, false: c.border }}
            {...webThumb}
          />
        </Row>
      </Section>
      <Section title="Library">
        <Rescan />
        <LinkRow label="Bin" detail="Put videos back, or delete them for good." onPress={() => router.push('/bin')} />
      </Section>
      <Section title="Account">
        <Row label={user?.username ?? 'Signed in'} detail={baseUrl}>
          <Button title="Sign out" variant="secondary" onPress={() => void signOut()} />
        </Row>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.md, gap: space.xl, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center' },
  section: { gap: space.sm },
  group: { borderRadius: radius.md, paddingHorizontal: space.lg },
  ruled: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, minHeight: 68 },
  flex: { flex: 1, gap: 2 },
  segments: { flexDirection: 'row', borderRadius: radius.md },
  segment: {
    minHeight: hitTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
