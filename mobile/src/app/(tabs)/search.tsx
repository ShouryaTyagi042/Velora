import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, TextInput, useWindowDimensions, View, type ListRenderItem } from 'react-native';

import { listMedia, type Media } from '@/api/media';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView } from '@/components/ErrorView';
import { Icon } from '@/components/Icon';
import { MediaCard } from '@/components/MediaCard';
import { Screen } from '@/components/Screen';
import { CardGridSkeleton } from '@/components/Skeleton';
import { Surface } from '@/components/Surface';
import { useAsync } from '@/hooks/useAsync';
import { useDebounced } from '@/hooks/useDebounced';
import { hitTarget, radius, space, typography, useColors } from '@/theme/theme';

const COLUMNS = 2;

export default function Search() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const cardWidth = (width - space.lg * 2 - space.md * (COLUMNS - 1)) / COLUMNS;
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);

  const { state, refetch } = useAsync(async (signal) => (q ? (await listMedia({ q }, { signal })).items : []), [q]);
  const renderItem: ListRenderItem<Media> = useCallback(
    ({ item }) => <MediaCard media={item} width={cardWidth} />,
    [cardWidth],
  );

  let body;
  if (!q)
    body = <EmptyView title="Search your library" detail="Type part of a title. Videos and comics both show up." />;
  else if (state.status === 'error' && !state.data) body = <ErrorView error={state.error} onRetry={refetch} />;
  else if (!state.data) body = <CardGridSkeleton columns={COLUMNS} cardWidth={cardWidth} aspect={16 / 9} />;
  else
    body = (
      <FlatList
        data={state.data}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        numColumns={COLUMNS}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <EmptyView title={`Nothing called “${q}”`} detail="Check the spelling, or rescan if you just added it." />
        }
      />
    );

  return (
    <Screen title="Search">
      <Surface role="control" style={styles.field}>
        <View style={styles.fieldRow}>
          <Icon name="search" size="sm" color={c.textMuted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Titles"
            placeholderTextColor={c.textMuted}
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
            accessibilityLabel="Search titles"
            style={[styles.input, typography.body, { color: c.text }]}
          />
        </View>
      </Surface>
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { marginHorizontal: space.lg, marginBottom: space.md, borderRadius: radius.lg },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  input: { flex: 1, minHeight: hitTarget },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.lg, flexGrow: 1 },
  row: { gap: space.md },
});
