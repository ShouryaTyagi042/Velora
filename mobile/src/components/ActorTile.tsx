import { Pressable, StyleSheet, View } from 'react-native';

import type { Actor, ActorTag } from '@/api/media';
import { plural } from '@/format';
import { openActor } from '@/nav';
import { hitTarget, radius, space, useColors } from '@/theme/theme';

import { ActorPortrait } from './ActorPortrait';
import { IconButton } from './IconButton';
import { Text } from './Text';

/** Someone in this film, small: opens their page. While editing, those added by hand can be taken off. */
export function ActorTile({
  tag,
  actor,
  editing,
  onRemove,
  busy,
}: {
  tag: ActorTag;
  actor?: Actor;
  editing: boolean;
  onRemove: () => void;
  busy: boolean;
}) {
  const c = useColors();
  const manual = tag.source === 'manual';
  let detail = actor ? plural(actor.videoCount, 'video') : '';
  if (editing && !manual) detail = 'From the folder’s name';
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tag.name}. ${detail}`}
        onPress={() => openActor(tag.name)}
        style={({ pressed }) => [styles.person, { opacity: pressed ? 0.6 : 1 }]}>
        <ActorPortrait
          actor={actor ?? { name: tag.name, videoCount: 0, durationMs: 0 }}
          size="tile"
          style={styles.portrait}
        />
        <View style={styles.words}>
          <Text variant="label" numberOfLines={1}>
            {tag.name}
          </Text>
          <Text variant="meta" muted numberOfLines={1}>
            {detail}
          </Text>
        </View>
      </Pressable>
      {editing && manual && (
        <IconButton icon="remove" label={`Remove ${tag.name}`} onPress={onRemove} disabled={busy} color={c.textMuted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget, paddingRight: space.md },
  portrait: { width: 48, height: 64, borderRadius: radius.sm },
  words: { flexShrink: 1, maxWidth: 220 },
});
