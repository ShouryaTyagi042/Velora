import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import type { Actor } from '@/api/media';
import { ActorPortrait } from '@/components/ActorPortrait';
import { Button } from '@/components/Button';
import { MediaCarousel } from '@/components/MediaCarousel';
import { Sheet } from '@/components/Sheet';
import { Text } from '@/components/Text';
import { formatDuration, plural } from '@/format';
import { usePagedList } from '@/hooks/usePagedList';
import { space, useGutter } from '@/theme/theme';

import { WORDS, type Filing } from './kinds';

/** As many as a row shows without feeling endless; the count says how many there are in all. */
const ROW = 20;
const PICTURE = 96;

type Props = {
  actor: Actor;
  filing: Filing;
  /** Leave for the list of their videos to choose the cover from. */
  onChooseCover: () => void;
  onClose: () => void;
};

/**
 * Who this is, to the user: their picture, what of theirs is on Favourites and on Watch later, and
 * the way to change the video that plays on their page. Opened from their picture at the top right.
 */
export function ActorProfile({ actor, filing, onChooseCover, onClose }: Props) {
  const words = WORDS[filing];
  const gutter = useGutter();
  const of = { kind: words.kind, actor: actor.name, sort: 'saved', limit: ROW } as const;
  // On a list, by when they were put on it: the last saved first. Taking one off hides it at once.
  const favorites = usePagedList({ ...of, list: 'favorites' });
  const later = usePagedList({ ...of, list: 'watch-later' });
  const loading = !favorites.items || !later.items;
  const none = !loading && !favorites.items?.length && !later.items?.length;
  const facts = [
    plural(actor.videoCount, words.video),
    actor.durationMs > 0 && `${formatDuration(actor.durationMs, true)} in all`,
  ].filter(Boolean);
  return (
    <Sheet title={actor.name} onClose={onClose} tall>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.who}>
          <ActorPortrait actor={actor} size="tile" style={styles.picture} />
          <View style={styles.words}>
            <Text variant="meta" muted>
              {facts.join(' · ')}
            </Text>
            <Button
              title="Change cover video"
              icon="picture"
              variant="secondary"
              onPress={onChooseCover}
              style={styles.cover}
            />
          </View>
        </View>
        {/* The rows run to the sheet's edges, as they do to the page's. */}
        <View style={styles.edge}>
          {loading ? (
            <ActivityIndicator style={styles.wait} />
          ) : none ? (
            <Text muted style={[styles.none, { paddingHorizontal: gutter }]}>
              {`Nothing ${filing === 'series' ? 'from this series' : 'of theirs'} is on Favourites or Watch later yet. Use the heart or the bookmark on a ${words.video}’s page.`}
            </Text>
          ) : (
            <View style={styles.rows}>
              {!!favorites.items?.length && (
                <MediaCarousel
                  title={`Favourites ${favorites.total ?? favorites.items.length}`}
                  items={favorites.items}
                  on={actor.name}
                />
              )}
              {!!later.items?.length && (
                <MediaCarousel
                  title={`Watch later ${later.total ?? later.items.length}`}
                  items={later.items}
                  on={actor.name}
                />
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, paddingBottom: space.xxl },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  picture: { width: PICTURE, height: PICTURE, borderRadius: PICTURE / 2 },
  words: { flex: 1, gap: space.sm, alignItems: 'flex-start' },
  cover: { alignSelf: 'flex-start' },
  edge: { marginHorizontal: -space.xl }, // the sheet's own padding
  rows: { gap: space.xl },
  wait: { paddingVertical: space.xl },
  none: { paddingVertical: space.md },
});
