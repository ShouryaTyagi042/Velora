import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authedSource } from '@/api/client';
import { clearTagCover, setTagCover, tagCoverUrl } from '@/api/media';
import { BackButton } from '@/components/BackButton';
import { CoverButton, CoverHero } from '@/components/CoverHero';
import { CoverSheet } from '@/components/CoverSheet';
import { EmptyView } from '@/components/EmptyView';
import { Icon } from '@/components/Icon';
import { useCover } from '@/hooks/useCover';
import { useRefetchOnReturn } from '@/hooks/useRefetchOnReturn';
import { useTags } from '@/hooks/useTags';
import { Collection } from '@/library/Collection';
import { fold } from '@/library/match';
import { LiveScreen } from '@/live/Live';
import { useTopPicture } from '@/live/useTopPicture';
import { close } from '@/nav';
import { radius, useColors } from '@/theme/theme';

/** Everything with one tag, under the video that stands for it. */
function TagPage({ name }: { name: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { tags, refetch } = useTags();
  useRefetchOnReturn(refetch);
  const tag = tags?.find((t) => fold(t.name) === fold(name));
  const cover = tag && tagCoverUrl(tag);
  const [choosing, setChoosing] = useState(false);
  const { from, film } = useCover(tag?.cover);
  const top = useTopPicture(film, choosing);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <Collection
        of={{ tag: name }}
        rail={false}
        bottomInset={insets.bottom}
        top={{
          still: top.still,
          onScrolled: top.onScrolled,
          toTop: top.toTop,
          element: (
            <View onLayout={top.onLayout}>
              <CoverHero
                title={tag?.name ?? name}
                from={from}
                playing={top.playing}
                picture={(style, over) => (
                  <View style={[styles.picture, { backgroundColor: c.surfaceAlt }, style]}>
                    {cover ? (
                      <Image
                        source={authedSource(cover)}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        cachePolicy="disk"
                        accessible={false}
                      />
                    ) : (
                      <Icon name="tag" size="xl" color={c.textFaint} />
                    )}
                    {over}
                  </View>
                )}
              />
            </View>
          ),
        }}
        empty={
          <EmptyView
            icon="tag"
            title={`Nothing is tagged “${name}”`}
            detail="The last thing that had it lost it, or went to the bin."
            action={{ title: 'Go back', onPress: close }}
          />
        }
      />
      <BackButton />
      {tag && <CoverButton label={`Choose the video for ${tag.name}`} onPress={() => setChoosing(true)} />}
      {tag && choosing && (
        <CoverSheet
          title={`Cover video for ${tag.name}`}
          explain="It plays at the top of this page and stands for the tag on Home."
          of={{ tag: tag.name }}
          current={tag.cover?.mediaId}
          onChoose={(id) => setTagCover(tag.name, id)}
          undo={tag.coverChosen ? [{ title: 'Use the newest one', run: () => clearTagCover(tag.name) }] : []}
          onChange={refetch}
          onClose={() => setChoosing(false)}
        />
      )}
    </View>
  );
}

export default function TagRoute() {
  const { name } = useLocalSearchParams<{ name: string }>();
  return (
    <LiveScreen>
      <TagPage key={name} name={name} />
    </LiveScreen>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  picture: { overflow: 'hidden', borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
