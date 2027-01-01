import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import type { VideoShortItem } from '@/api/shorts';
import { IconButton } from '@/components/IconButton';
import { OnPicture } from '@/components/OnPicture';
import { SectionHeader } from '@/components/SectionHeader';
import { openDetails } from '@/nav';
import { useSettings } from '@/settings/settings';
import { radius, space, useColors, useGutter, useWide } from '@/theme/theme';

import { FilmClip, useClipTurn } from './FilmClip';

type Props = {
  title: string;
  /** The film to show. The one before stays until this one plays. */
  item: VideoShortItem;
  /** In view, and nothing else was asked to play. */
  active: boolean;
  onShuffle: () => void;
  onLayout: (e: LayoutChangeEvent) => void;
};

/** A second film at random, further down Home, as wide as the page. */
export function FilmCard({ title, item: picked, active, onShuffle, onLayout }: Props) {
  const c = useColors();
  const wide = useWide();
  const gutter = useGutter();
  const wanted = useClipTurn(picked, active);
  const [item, setItem] = useState(wanted);
  const { heroSound, setHeroSound } = useSettings();
  return (
    <View onLayout={onLayout} style={styles.section}>
      <SectionHeader title={title}>
        <View style={styles.shuffle}>
          <IconButton
            icon={heroSound ? 'sound' : 'mute'}
            label={heroSound ? `${title}: mute` : `${title}: play with sound`}
            onPress={() => setHeroSound(!heroSound)}
            color={c.textMuted}
          />
          <IconButton
            icon="shuffle"
            label={`${title}: show another`}
            onPress={onShuffle}
            color={c.textMuted}
            disabled={item.mediaId !== picked.mediaId}
          />
        </View>
      </SectionHeader>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          item.anime ? [item.title, item.actors?.[0]].filter(Boolean).join(', ') : `${item.title}, video`
        }
        onPress={() => openDetails(item.mediaId)}
        style={({ pressed }) => [
          styles.frame,
          {
            marginHorizontal: gutter,
            aspectRatio: wide ? 21 / 9 : 16 / 9,
            backgroundColor: c.surfaceAlt,
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        <FilmClip film={item} wanted={wanted} run={active} sound={heroSound} onShow={setItem} />
        {/* “Episode 1” says little without its series. */}
        <OnPicture title={item.title} detail={item.anime ? item.actors?.[0] : undefined} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs },
  shuffle: { flexDirection: 'row', marginRight: -space.sm },
  frame: { borderRadius: radius.md, overflow: 'hidden' },
});
