import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Actor } from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { ActorCard, ActorRow, ROW_PORTRAIT } from '@/components/ActorCard';
import { Button } from '@/components/Button';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { LayoutMenu } from '@/components/LayoutMenu';
import { CardGridSkeleton, ListSkeleton } from '@/components/Skeleton';
import { Sheet } from '@/components/Sheet';
import { SortMenu, type SortOption } from '@/components/SortMenu';
import { Text } from '@/components/Text';
import { Wheel } from '@/components/Wheel';
import { plural } from '@/format';
import { useActive } from '@/hooks/useActive';
import { MAX_LIVE, useActorClips } from '@/hooks/useActorClips';
import { useActors } from '@/hooks/useActors';
import { useSettings } from '@/settings/settings';
import { hitTarget, radius, space, useColors, useGrid, useReduceMotion } from '@/theme/theme';

type Order = 'name' | 'count';
const ORDERS: SortOption<Order>[] = [
  { value: 'name', label: 'Name' },
  { value: 'count', label: 'Most videos' },
];
const inOrder = (actors: Actor[], order: Order) =>
  order === 'name' ? actors : [...actors].sort((a, b) => b.videoCount - a.videoCount);

/** Fewer than this are found by looking. */
const WHEEL_FROM = 6;

/** Everyone in the library. The first few on screen play, like on Home; a list is too small to. */
export default function Actors() {
  const c = useColors();
  const folder = useMediaFolder();
  const insets = useSafeAreaInsets();
  const { actorLayout: layout, setActorLayout } = useSettings();
  const { columns, cardWidth, gap, gutter } = useGrid(360, { fewest: 1, rail: false });
  const { actors, state, refetch } = useActors();
  const [order, setOrder] = useState<Order>('name');
  const { clips } = useActorClips();
  const reduce = useReduceMotion();
  const live = useActive() && !reduce;
  const [front, setFront] = useState<string[]>([]);
  const [wheel, setWheel] = useState(false);
  const list = useRef<FlatList<Actor>>(null);
  // Every row is as tall as the first. Knowing that, the list can jump to rows it hasn't drawn yet.
  const kind = `${layout}${columns}`;
  const [row, setRow] = useState({ kind, height: 0 });
  const [barHeight, setBarHeight] = useState(0);
  const measured = row.kind === kind && row.height > 0 && barHeight > 0;
  // A FlatList can't be given another one later.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Actor }[] }) => {
    setFront(viewableItems.slice(0, MAX_LIVE).map((v) => v.item.name));
  });

  if (!actors)
    return state.status === 'error' ? (
      <ErrorView error={state.error} onRetry={refetch} />
    ) : (
      <View style={styles.loading}>
        {layout === 'list' ? (
          <ListSkeleton
            columns={columns}
            rowWidth={cardWidth}
            thumb={ROW_PORTRAIT}
            aspect={3 / 4}
            gap={gap}
            gutter={gutter}
          />
        ) : (
          <CardGridSkeleton columns={columns} cardWidth={cardWidth} aspect={1.1} gap={gap} gutter={gutter} />
        )}
      </View>
    );
  const people = inOrder(actors, order);
  return (
    <View style={[styles.page, { backgroundColor: c.bg }]}>
      <FlatList
        ref={list}
        key={kind} // a FlatList can't change its column count in place
        data={people}
        getItemLayout={
          measured ? (_, i) => ({ length: row.height, offset: barHeight + row.height * i, index: i }) : undefined
        }
        keyExtractor={(a) => a.name}
        renderItem={({ item, index }) => (
          <View
            onLayout={index === 0 ? (e) => setRow({ kind, height: e.nativeEvent.layout.height }) : undefined}
            style={[
              // Part of the row, not a gap between rows, so that rows add up.
              { paddingBottom: layout === 'list' ? space.md : space.xl },
              columns === 1 && { paddingHorizontal: gutter },
            ]}>
            {layout === 'list' ? (
              <ActorRow actor={item} width={cardWidth} />
            ) : (
              <ActorCard
                actor={item}
                width={cardWidth}
                large
                clips={live && front.includes(item.name) ? clips?.get(item.name) : undefined}
              />
            )}
          </View>
        )}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        numColumns={columns}
        columnWrapperStyle={columns > 1 && { gap, paddingHorizontal: gutter }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + hitTarget + space.xl }]}
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          actors.length > 0 ? (
            <View
              style={[styles.bar, { paddingHorizontal: gutter }]}
              onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
              <SortMenu value={order} options={ORDERS} onChange={setOrder} />
              <View style={styles.end}>
                <Text variant="meta" muted>
                  {plural(actors.length, 'person', 'people')}
                </Text>
                <LayoutMenu value={layout} onChange={setActorLayout} without="grid" />
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <EmptyView
            title="No actors yet"
            detail={`Films in ${folder}movies/<actor>/ get their actor from the folder. You can also add one on a video’s page.`}
          />
        }
      />
      {people.length >= WHEEL_FROM && (
        <Button
          title="Go to actor"
          icon="wheel"
          variant="secondary"
          onPress={() => setWheel(true)}
          style={[styles.go, { right: gutter, bottom: insets.bottom + space.md }]}
        />
      )}
      {wheel && (
        <Sheet title="Go to actor" onClose={() => setWheel(false)} clear>
          <Wheel
            names={people.map((a) => a.name)}
            initial={Math.max(
              people.findIndex((a) => a.name === front[0]),
              0,
            )}
            onSettle={(i) => {
              if (measured) list.current?.scrollToIndex({ index: Math.floor(i / columns), animated: false });
            }}
          />
          <Button title="Done" onPress={() => setWheel(false)} />
        </Sheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { paddingTop: space.lg },
  page: { flex: 1 },
  content: { flexGrow: 1 },
  go: { position: 'absolute', borderRadius: radius.pill },
  end: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginRight: -space.md },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space.sm },
});
