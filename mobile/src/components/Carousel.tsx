import { useRef, useState, type ReactElement, type ReactNode } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';

import { MAX_LIVE } from '@/hooks/useActorClips';
import { useLiveList, type Box } from '@/live/Live';
import { space, useColors, useGutter, useWide } from '@/theme/theme';

import { IconButton } from './IconButton';
import { SectionHeader } from './SectionHeader';

type Props<T> = {
  title: string;
  items: T[];
  keyOf: (item: T) => string;
  itemWidth: number;
  /** `live`: play. It is one of the front cards on screen, and this row is its screen's live one. */
  render: (item: T, live: boolean) => ReactElement;
  action?: { title: string; onPress: () => void };
  trailing?: ReactNode;
};

/**
 * A titled row of cards that scrolls sideways and stops at a card. A finger or trackpad needs no
 * help; a mouse gets two arrows, only while there is somewhere to go.
 */
export function Carousel<T>({ title, items, keyOf, itemWidth, render, action, trailing }: Props<T>) {
  const c = useColors();
  const gutter = useGutter();
  const wide = useWide();
  const list = useRef<FlatList<T>>(null);
  const box = useRef<Box>(null);
  const { live, take } = useLiveList(title, box);
  const at = useRef({ x: 0, view: 0, content: 0 }); // current even when two events land together
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const [edge, setEdge] = useState({ start: true, end: false });
  const [seen, setSeen] = useState({ first: 0, last: -1 });
  const step = itemWidth + space.md;

  const place = (change: Partial<typeof at.current>) => {
    if (change.x !== undefined && Math.abs(change.x - at.current.x) > 1) take();
    Object.assign(at.current, change);
    const { x, view: width, content: total } = at.current;
    if (width === 0 || total === 0) return; // not laid out yet
    const next = { start: x < 2, end: x + width > total - 2 };
    if (next.start !== edge.start || next.end !== edge.end) setEdge(next);
    const middle = gutter + itemWidth / 2; // of the first card
    const first = Math.max(Math.ceil((x - middle) / step), 0);
    const last = Math.floor((x + width - middle) / step);
    if (first !== seen.first || last !== seen.last) setSeen({ first, last });
  };
  const page = (dir: 1 | -1) => {
    const by = Math.max(Math.floor((view - gutter) / step), 1) * step;
    list.current?.scrollToOffset({ offset: Math.max(at.current.x + dir * by, 0), animated: true });
  };
  const arrows = Platform.OS === 'web' && wide && content > view + 2;

  return (
    <View ref={box} collapsable={false} style={styles.section}>
      <SectionHeader title={title} action={action}>
        {trailing}
        {arrows && (
          <View style={styles.arrows}>
            <IconButton
              icon="previous"
              label={`Back in ${title}`}
              onPress={() => page(-1)}
              disabled={edge.start}
              color={c.textMuted}
            />
            <IconButton
              icon="chevron"
              label={`Forward in ${title}`}
              onPress={() => page(1)}
              disabled={edge.end}
              color={c.textMuted}
            />
          </View>
        )}
      </SectionHeader>
      <FlatList
        ref={list}
        horizontal
        data={items}
        keyExtractor={keyOf}
        renderItem={({ item, index }) =>
          render(item, live && index >= seen.first && index <= Math.min(seen.last, seen.first + MAX_LIVE - 1))
        }
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, gap: space.md }}
        snapToInterval={step}
        decelerationRate="fast"
        onLayout={(e) => {
          setView(e.nativeEvent.layout.width);
          place({ view: e.nativeEvent.layout.width });
        }}
        onContentSizeChange={(w) => {
          setContent(w);
          place({ content: w });
        }}
        onScroll={(e) => place({ x: e.nativeEvent.contentOffset.x })}
        scrollEventThrottle={32}
        initialNumToRender={8}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.xs },
  arrows: { flexDirection: 'row' },
});
