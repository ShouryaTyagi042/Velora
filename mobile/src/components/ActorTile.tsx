import { Pressable, StyleSheet, View } from 'react-native';

import type { Actor, ActorTag } from '@/api/media';
import { plural } from '@/format';
import { WORDS, type Filing } from '@/library/kinds';
import { openActor } from '@/nav';
import { hitTarget, radius, space } from '@/theme/theme';

import { ActorPortrait } from './ActorPortrait';
import { Text } from './Text';

/** Someone in this film, or its series, small: opens their page. */
export function ActorTile({ tag, actor, filing }: { tag: ActorTag; actor?: Actor; filing: Filing }) {
  const detail = actor ? plural(actor.videoCount, WORDS[filing].video) : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tag.name}. ${detail}`}
      onPress={() => openActor(tag.name, filing)}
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
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: hitTarget, paddingRight: space.md },
  portrait: { width: 48, height: 64, borderRadius: radius.sm },
  words: { flexShrink: 1, maxWidth: 220 },
});
