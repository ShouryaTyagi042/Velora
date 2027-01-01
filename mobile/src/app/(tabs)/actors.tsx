import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Actor } from '@/api/media';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { ActorCard, ActorRow } from '@/components/ActorCard';
import { AlphabetWheel, WHEEL_WIDTH } from '@/components/AlphabetWheel';
import { Button } from '@/components/Button';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { Screen } from '@/components/Screen';
import { SearchInput } from '@/components/SearchInput';
import { CardGridSkeleton } from '@/components/Skeleton';
import { naturalOrder, SortMenu, type SortOption, type SortOrder } from '@/components/SortMenu';
import { TextTabs } from '@/components/TextTabs';
import { useActive } from '@/hooks/useActive';
import { MAX_LIVE, useActorClips } from '@/hooks/useActorClips';
import { useActors } from '@/hooks/useActors';
import { WORDS, type Filing } from '@/library/kinds';
import { byLetter, letterOf, letterStarts } from '@/library/letters';
import { matching } from '@/library/match';
import { useRescan } from '@/library/useRescan';
import type { ActorOrder } from '@/nav';
import { fill, motion, space, useColors, useGrid, useGutter, useReduceMotion, useTabInset } from '@/theme/theme';

const ORDERS: SortOption<ActorOrder>[] = [
  { value: 'name', label: 'Name', ways: { asc: 'A to Z', desc: 'Z to A' } },
  { value: 'count', label: 'Videos', ways: { asc: 'Fewest first', desc: 'Most first' }, natural: 'desc' },
  { value: 'recent', label: 'Recently added', ways: { asc: 'Oldest first', desc: 'Newest first' }, natural: 'desc' },
];

const SERIES_ORDERS = ORDERS.map((o) => (o.value === 'count' ? { ...o, label: 'Episodes' } : o));

/** With fewer, they are all a flick away. */
const FIND_FROM = 12;

/** A name in the list the wheel turns, with the space under it. Fixed, so the list can jump. */
const ROW = 84;
/** The cards follow once the wheel rests on a letter, so they are drawn by the time it is let go. */
const REST_MS = 120;

/**
 * Everyone in the library, or every anime series, one to a row; the front few play, like on Home. While the wheel of
 * letters is held the cards shrink into a list of names, and grow back where it is let go.
 */
export default function ActorsTab() {
  // In the address, so that Home can lead to the newest, and to the series.
  const params = useLocalSearchParams<{ order?: ActorOrder; of?: Filing; way?: SortOrder }>();
  const chosen = ORDERS.find((o) => o.value === params.order);
  const order = chosen?.value ?? 'name';
  const way = params.way === 'asc' || params.way === 'desc' ? params.way : naturalOrder(chosen ?? ORDERS[0]);
  const filing = params.of === 'series' ? 'series' : 'actor';
  return <Library key={filing} filing={filing} order={order} way={way} />;
}

function Library({ filing, order, way }: { filing: Filing; order: ActorOrder; way: SortOrder }) {
  const words = WORDS[filing];
  // The switch between the two is there when there is anime to switch to.
  const { actors: series } = useActors('series');
  const folder = useMediaFolder();
  const tabInset = useTabInset();
  const { actors, state, refetch } = useActors(filing);
  const { clips, refetch: refetchClips } = useActorClips(filing);
  const rescan = useRescan(() => {
    refetch();
    refetchClips();
  });
  const setOrder = (next: ActorOrder, nextWay: SortOrder) => router.setParams({ order: next, way: nextWay });
  const [find, setFind] = useState('');
  const finding = find.trim() !== '';
  const total = actors?.length ?? 0;
  // Only when the list, the search or the order changes: this screen draws again at every step of a
  // scroll and every letter the wheel passes, and sorting hundreds of names each time made it stutter.
  const { people, letters, starts } = useMemo(() => {
    const list = matching(byLetter(actors ?? []), find);
    const letters = [...new Set(list.map((a) => letterOf(a.name)))];
    if (order === 'count') list.sort((a, b) => b.videoCount - a.videoCount);
    // ISO dates sort as plain strings.
    if (order === 'recent')
      list.sort((a, b) => ((b.addedAt ?? '') > (a.addedAt ?? '') ? 1 : b.addedAt === a.addedAt ? 0 : -1));
    // Each sort above runs its natural way; the other way is the same list turned around.
    if (way !== naturalOrder(ORDERS.find((o) => o.value === order))) list.reverse();
    return { people: list, letters, starts: letterStarts(list) };
  }, [actors, find, order, way]);
  // Letters lead nowhere in a list that isn't in their order.
  const lettered = order === 'name' && way === 'asc' && !finding && letters.length > 1;

  const gutter = useGutter();
  const end = lettered ? WHEEL_WIDTH : gutter;
  const { columns, cardWidth, gap } = useGrid(360, { fewest: 1, end });
  const reduce = useReduceMotion();
  const active = useActive();
  const [front, setFront] = useState<string[]>([]);
  // A FlatList can't be given another one later.
  const [onViewable] = useState(() => ({ viewableItems }: { viewableItems: { item: Actor }[] }) => {
    setFront(viewableItems.slice(0, MAX_LIVE).map((v) => v.item.name));
  });

  // Every row is as tall as the next. Knowing that, the cards can jump to rows not drawn yet.
  const cards = useRef<FlatList<Actor>>(null);
  const kind = `${columns}x${cardWidth}`;
  const [row, setRow] = useState({ kind, height: 0 });
  const [barHeight, setBarHeight] = useState(0);
  const measured = row.kind === kind && row.height > 0 && barHeight > 0;
  const startOf = (letter: string) => starts.get(letter) ?? 0;
  const goTo = (letter: string) => {
    const index = Math.floor(startOf(letter) / columns);
    if (index === 0) cards.current?.scrollToOffset({ offset: 0, animated: false });
    else if (measured) cards.current?.scrollToIndex({ index, animated: false });
  };

  // The letter it is turned to; after letting go, until the cards are back.
  const [wheel, setWheel] = useState<{ letter: string; held: boolean }>();
  const held = wheel?.held;
  const letter = wheel?.letter;
  const turning = wheel !== undefined; // all the cards need to know: they don't draw again at each letter
  const release = () => {
    if (letter) goTo(letter);
    setWheel((w) => w && { ...w, held: false });
  };
  const follow = useEffectEvent(goTo);
  useEffect(() => {
    if (!held || !letter) return;
    const t = setTimeout(() => follow(letter), REST_MS);
    return () => clearTimeout(t);
  }, [held, letter]);

  /** 0: cards. 1: names. */
  const names = useSharedValue(0);
  useEffect(() => {
    if (held === undefined) return;
    const gone = () => setWheel((w) => (w?.held ? w : undefined));
    names.value = withTiming(held ? 1 : 0, { duration: reduce ? 0 : motion.normal }, (finished) => {
      if (finished && !held) scheduleOnRN(gone);
    });
  }, [held, names, reduce]);
  const cardsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(names.value, [0, 0.7], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(names.value, [0, 1], [1, reduce ? 1 : 0.8]) }],
  }));
  const namesStyle = useAnimatedStyle(() => ({
    opacity: interpolate(names.value, [0.3, 1], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(names.value, [0, 1], [reduce ? 1 : 1.2, 1]) }],
  }));

  const openAll = () => router.push({ pathname: '/videos', params: filing === 'series' ? { of: filing } : {} });

  let body;
  if (!actors)
    body =
      state.status === 'error' ? (
        <ErrorView error={state.error} onRetry={refetch} />
      ) : (
        <CardGridSkeleton columns={columns} cardWidth={cardWidth} aspect={1.1} gap={gap} gutter={gutter} bare />
      );
  else
    body = (
      <View style={styles.body}>
        <Animated.View style={[styles.cards, cardsStyle]} pointerEvents={turning ? 'none' : 'auto'}>
          <FlatList
            ref={cards}
            key={columns} // a FlatList can't change its column count in place
            data={people}
            keyExtractor={(a) => a.name}
            getItemLayout={
              measured ? (_, i) => ({ length: row.height, offset: barHeight + row.height * i, index: i }) : undefined
            }
            renderItem={({ item }) => (
              <View
                onLayout={(e) => {
                  const { height } = e.nativeEvent.layout;
                  setRow((r) => (r.kind === kind && r.height === height ? r : { kind, height }));
                }}
                // Part of the row, not a gap between rows, so that rows add up.
                style={[{ paddingBottom: space.md }, columns === 1 && { paddingLeft: gutter }]}>
                <ActorCard
                  actor={item}
                  width={cardWidth}
                  large
                  clips={active && !reduce && !turning && front.includes(item.name) ? clips?.get(item.name) : undefined}
                />
              </View>
            )}
            // Cards are tall and hold pictures: two screens each way, not the usual ten.
            initialNumToRender={3 * columns}
            windowSize={5}
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
            numColumns={columns}
            columnWrapperStyle={columns > 1 && { gap, paddingLeft: gutter }}
            contentContainerStyle={[styles.content, { paddingBottom: tabInset + space.sm }]}
            showsVerticalScrollIndicator={!lettered}
            refreshControl={rescan.control}
            ListHeaderComponent={
              <View onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
                {rescan.status}
                {total >= FIND_FROM && (
                  <View style={{ paddingLeft: gutter, paddingRight: end }}>
                    <SearchInput
                      value={find}
                      onChange={setFind}
                      placeholder={filing === 'series' ? 'Find a series' : 'Find an actor'}
                    />
                  </View>
                )}
                {total > 0 && (
                  <View style={[styles.bar, { paddingLeft: gutter, paddingRight: end - space.lg }]}>
                    <SortMenu
                      value={order}
                      order={way}
                      options={filing === 'series' ? SERIES_ORDERS : ORDERS}
                      onChange={setOrder}
                    />
                    <Button title={`All ${words.video}s`} variant="quiet" onPress={openAll} />
                  </View>
                )}
              </View>
            }
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              finding ? (
                <EmptyView
                  icon="search"
                  title={`${filing === 'series' ? 'No series' : 'Nobody'} called “${find.trim()}”`}
                  detail="Check the spelling."
                />
              ) : (
                <EmptyView
                  title={filing === 'series' ? 'No anime yet' : 'No actors yet'}
                  detail={`Videos in ${folder}${words.folder} get their ${words.one} from the folder. You can also add one on a video’s page.`}
                  action={{ title: `All ${words.video}s`, onPress: openAll }}
                />
              )
            }
          />
        </Animated.View>
        {wheel && (
          <Animated.View style={[fill, namesStyle]} pointerEvents="none">
            <Names people={people} letter={wheel.letter} start={startOf(wheel.letter)} />
          </Animated.View>
        )}
        {lettered && (
          <View style={[styles.edge, { bottom: tabInset + space.md }]} pointerEvents="box-none">
            <AlphabetWheel
              letters={letters}
              current={letter ?? letterOf(front[0] ?? people[0].name)}
              onTurn={(l) => setWheel({ letter: l, held: true })}
              onRelease={release}
              onStep={goTo}
            />
          </View>
        )}
      </View>
    );
  return (
    <Screen title={words.title} detail={total ? total.toLocaleString() : undefined} trailing={rescan.button}>
      {(filing === 'series' || !!series?.length) && (
        <View style={{ paddingHorizontal: gutter }}>
          <TextTabs
            value={filing}
            onChange={(of) => router.setParams({ of })}
            tabs={[
              { value: 'actor', label: WORDS.actor.title },
              { value: 'series', label: WORDS.series.title },
            ]}
          />
        </View>
      )}
      {body}
    </Screen>
  );
}

/** What the wheel turns: everyone by name, from the first under its letter. */
function Names({ people, letter, start }: { people: Actor[]; letter: string; start: number }) {
  const c = useColors();
  const gutter = useGutter();
  const list = useRef<FlatList<Actor>>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    list.current?.scrollToOffset({ offset: start * ROW, animated: false });
  }, [start, box.height]); // the last letters reach the top only once there is room under them
  return (
    <View style={[styles.names, { backgroundColor: c.bg }]} onLayout={(e) => setBox(e.nativeEvent.layout)}>
      {box.height > 0 && (
        <FlatList
          ref={list}
          data={people}
          keyExtractor={(a) => a.name}
          extraData={letter}
          getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
          initialScrollIndex={start}
          initialNumToRender={Math.ceil(box.height / ROW) + 1}
          contentContainerStyle={{ paddingBottom: Math.max(box.height - ROW, 0) }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={[styles.name, { paddingLeft: gutter }, letterOf(item.name) !== letter && styles.other]}>
              {/* Short of the letters, which come out over the page. */}
              <ActorRow actor={item} width={box.width - gutter - WHEEL_WIDTH * 2.5} />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, overflow: 'hidden' },
  cards: { flex: 1 },
  content: { flexGrow: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space.sm },
  edge: { position: 'absolute', top: 0, right: 0, width: WHEEL_WIDTH },
  names: { flex: 1 },
  name: { height: ROW, overflow: 'hidden' },
  other: { opacity: 0.4 },
});
