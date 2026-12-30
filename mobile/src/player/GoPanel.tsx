import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { leaveForDetails, leaveForHome } from '@/nav';
import { hitTarget, palette, space } from '@/theme/theme';

import { Panel } from './Panel';

const c = palette.dark;

/** Where to go from the film. */
export function GoPanel({ mediaId, onClose }: { mediaId: string; onClose: () => void }) {
  return (
    <Panel title="Leave the video for" onClose={onClose}>
      <Place icon="info" title="Video details" onPress={() => leaveForDetails(mediaId)} />
      <Place icon="home" title="Home" onPress={leaveForHome} />
    </Panel>
  );
}

function Place({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [styles.place, { opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} color={c.text} />
      <Text variant="label" color={c.text} style={styles.flex}>
        {title}
      </Text>
      <Icon name="chevron" size="sm" color={c.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  place: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget + space.xs },
});
