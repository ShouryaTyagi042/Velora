import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deleteForever, listBin, restoreFromBin, type Media } from '@/api/media';
import { noteRestored } from '@/binned';
import { Button } from '@/components/Button';
import { ConfirmDialog, type Question } from '@/components/ConfirmDialog';
import { EmptyView } from '@/components/EmptyView';
import { ErrorView, messageFor } from '@/components/ErrorView';
import { Loading } from '@/components/Loading';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { formatBytes, plural } from '@/format';
import { haptic } from '@/haptics';
import { useAsync } from '@/hooks/useAsync';
import { maxWidth, space, useColors, useGutter } from '@/theme/theme';

const count = (n: number) => plural(n, 'video');
const sizeOf = (items: Media[]) => formatBytes(items.reduce((sum, m) => sum + m.sizeBytes, 0));

/** Videos the user threw away: put them back, or delete their files from the server for good. */
export default function Bin() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  const [question, setQuestion] = useState<Question>();
  const { state, refetch, refresh, refreshing } = useAsync((signal) => listBin({ signal }), []);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set()); // until the reload lands
  const [busy, setBusy] = useState<string>(); // an id, or 'all'
  const [error, setError] = useState<string>();

  const run = async (what: string, work: () => Promise<string[]>) => {
    setBusy(what);
    setError(undefined);
    try {
      const done = await work();
      setGone((g) => new Set([...g, ...done]));
      if (done.length > 0) haptic.success();
    } catch (e) {
      setError(messageFor(e instanceof Error ? e : new Error(String(e))).title);
    } finally {
      setBusy(undefined);
      refetch();
    }
  };

  const restore = (m: Media) =>
    run(m.id, async () => {
      await restoreFromBin(m.id);
      noteRestored(m.id);
      return [m.id];
    });

  const remove = (targets: Media[], what: string) => {
    const one = targets.length === 1;
    const work = async () => {
      const { deleted, failed } = await deleteForever(targets.map((m) => m.id));
      if (failed.length > 0) setError(`${count(failed.length)} couldn’t be deleted: ${failed[0].message}.`);
      return deleted;
    };
    setQuestion({
      title: one ? `Delete “${targets[0].title}” permanently?` : `Delete ${count(targets.length)} permanently?`,
      detail: `${one ? 'The file is' : 'The files are'} removed from the server, freeing ${sizeOf(targets)}. This can’t be undone.`,
      action: 'Delete',
      onConfirm: () => void run(what, work),
    });
  };

  if (!state.data) return state.status === 'error' ? <ErrorView error={state.error} onRetry={refetch} /> : <Loading />;

  // An item restored and binned again gets a new time; only the reload can tell, so trust it.
  const items = state.status === 'ok' && !busy ? state.data.items : state.data.items.filter((m) => !gone.has(m.id));
  return (
    <>
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: gutter, paddingBottom: insets.bottom + space.xxl },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        data={items}
        keyExtractor={(m) => m.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListHeaderComponent={
          <View style={styles.header}>
            {items.length > 0 && (
              <>
                <View style={styles.summary}>
                  <Text variant="label" style={styles.flex}>
                    {count(items.length)}, {sizeOf(items)}
                  </Text>
                  <Button
                    title="Empty bin"
                    variant="danger"
                    onPress={() => remove(items, 'all')}
                    busy={busy === 'all'}
                    disabled={!!busy}
                    style={styles.edge}
                  />
                </View>
                <Text variant="meta" muted>
                  Hidden from your library. The files stay on the server until you delete them here.
                </Text>
              </>
            )}
            {!!error && (
              <Text color={c.danger} accessibilityRole="alert">
                {error}
              </Text>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyView
            icon="bin"
            title="The bin is empty"
            detail="Videos you move here from their page can be put back, or deleted from the server for good."
          />
        }
        renderItem={({ item: m }) => (
          <View style={styles.row}>
            <Poster media={m} style={styles.poster} />
            <View style={styles.words}>
              <Text variant="label" numberOfLines={2}>
                {m.title}
              </Text>
              <Text variant="meta" muted>
                {formatBytes(m.sizeBytes)}
                {!!m.binnedAt &&
                  `, binned ${new Date(m.binnedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`}
              </Text>
              {/* Words, not two small icons: one of these can't be taken back. */}
              <View style={styles.actions}>
                <Button
                  title="Restore"
                  icon="restore"
                  variant="secondary"
                  label={`Restore ${m.title}`}
                  onPress={() => void restore(m)}
                  disabled={!!busy}
                />
                <Button
                  title="Delete"
                  variant="danger"
                  label={`Delete ${m.title} permanently`}
                  onPress={() => remove([m], m.id)}
                  disabled={!!busy}
                />
              </View>
            </View>
          </View>
        )}
      />
      <ConfirmDialog question={question} onClose={() => setQuestion(undefined)} />
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.xl, flexGrow: 1, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center' },
  header: { gap: space.xs },
  summary: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  edge: { paddingRight: 0 },
  row: { flexDirection: 'row', gap: space.lg },
  poster: { width: 136, alignSelf: 'flex-start' },
  words: { flex: 1, gap: 2 },
  actions: { flexDirection: 'row', gap: space.xs, marginTop: space.sm },
});
