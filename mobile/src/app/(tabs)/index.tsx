import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View, type ListRenderItem } from 'react-native';

import { getContinue, listMedia, type Media } from '@/api/media';
import { PreviewProvider, usePreview } from '@/preview/PreviewProvider';
import { useMediaFolder } from '@/auth/useMediaFolder';
import { EmptyView } from '@/components/EmptyView';
import { Icon } from '@/components/Icon';
import { ErrorView } from '@/components/ErrorView';
import { Skeleton } from '@/components/Skeleton';
import { MediaCard } from '@/components/MediaCard';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Hero } from '@/home/Hero';
import { useFeatured } from '@/home/useFeatured';
import { useAsync } from '@/hooks/useAsync';
import { space, useColors } from '@/theme/theme';

const RECENT = 10;

function Row({ title, items }: { title: string; items: Media[] }) {
  const renderItem: ListRenderItem<Media> = useCallback(
    ({ item }) => (
      <MediaCard media={item} width={item.kind === 'video' ? 220 : 120} previewKey={`${title}:${item.id}`} />
    ),
    [title],
  );
  return (
    <View style={styles.section}>
      <Text variant="title" accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowContent}
      />
    </View>
  );
}

export default function Home() {
  return (
    <PreviewProvider>
      <HomeScreen />
    </PreviewProvider>
  );
}

function HomeScreen() {
  const c = useColors();
  const folder = useMediaFolder();
  const preview = usePreview();
  const { featured, shuffle } = useFeatured();
  // Recently added (sorted and limited by the server, on an index), plus Continue.
  const { state, refetch } = useAsync(async (signal) => {
    const [{ items: recent }, cont] = await Promise.all([
      listMedia({ sort: 'recent', limit: RECENT }, { signal }),
      getContinue({ signal }),
    ]);
    return { recent, ...cont };
  }, []);
  // Progress changes while the player is open; refresh when Home comes back into view.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Pulling down also picks another film for the top; coming back to Home does not.
  const refresh = () => {
    preview?.stop();
    shuffle();
    refetch();
  };

  let body;
  if (state.status === 'error' && !state.data) body = <ErrorView error={state.error} onRetry={refetch} />;
  else if (!state.data)
    body = (
      <View style={styles.skeleton} accessibilityLabel="Loading" accessibilityRole="progressbar">
        <Skeleton width="50%" height={22} />
        <View style={styles.skeletonRow}>
          <Skeleton width={220} aspectRatio={16 / 9} />
          <Skeleton width={220} aspectRatio={16 / 9} />
        </View>
      </View>
    );
  else if (state.data.recent.length === 0)
    body = (
      <EmptyView
        title="Your library is empty"
        detail={`Put videos in ${folder}movies/<actor>/ and comics in ${folder}comics/<title>/ in the server's library, then rescan.`}
      />
    );
  else
    body = (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={state.status === 'loading'} onRefresh={refresh} />}>
        {featured && <Hero key={featured.clipUrl} item={featured} />}
        {state.data.watching.length > 0 && <Row title="Continue Watching" items={state.data.watching} />}
        {state.data.reading.length > 0 && <Row title="Continue Reading" items={state.data.reading} />}
        <Row title="Recently added" items={state.data.recent} />
      </ScrollView>
    );

  return (
    <Screen
      title="Velora"
      trailing={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push('/settings')}
          hitSlop={12}>
          <Icon name="settings" color={c.textMuted} />
        </Pressable>
      }>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space.xxl, gap: space.xl },
  section: { gap: space.md },
  sectionTitle: { paddingHorizontal: space.lg },
  rowContent: { paddingHorizontal: space.lg, gap: space.md },
  skeleton: { padding: space.lg, gap: space.md },
  skeletonRow: { flexDirection: 'row', gap: space.md, overflow: 'hidden' },
});
