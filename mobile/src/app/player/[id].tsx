import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { getMedia, listMedia, type Media } from '@/api/media';
import { ErrorView } from '@/components/ErrorView';
import { IconButton } from '@/components/IconButton';
import { Loading } from '@/components/Loading';
import { useAsync } from '@/hooks/useAsync';
import { filingOf, WORDS } from '@/library/kinds';
import { close } from '@/nav';
import { Player, type Tuning } from '@/player/Player';
import { useFullscreen } from '@/player/useFullscreen';
import { resumePoint } from '@/progress/resume';
import { palette } from '@/theme/theme';

const c = palette.dark;

/**
 * The films either side of this one by the same actor, or episodes of the series, in title order;
 * undefined before the first and after the last.
 */
type Neighbours = { previous?: Media; next?: Media };

async function findNeighbours(m: Media, signal: AbortSignal): Promise<Neighbours> {
  const actor = m.actors?.[0]?.name;
  if (!actor) return {};
  let past = false;
  let previous: Media | undefined;
  let after: string | undefined;
  do {
    const page = await listMedia(
      { kind: WORDS[filingOf(m)].kind, actor, sort: 'title', limit: 200, after },
      { signal },
    );
    for (const x of page.items) {
      if (x.id === m.id) past = true;
      else if (x.unreadable) continue;
      else if (past) return { previous, next: x };
      else previous = x;
    }
    after = page.nextCursor;
  } while (after);
  return past ? { previous } : {};
}

/**
 * With a provider of its own: the app's sits on the page underneath, which this one covers and which
 * doesn't turn with the phone, so it would never say where the notch is sideways.
 */
export default function PlayerRoute() {
  return (
    <SafeAreaProvider style={styles.root}>
      <Film />
    </SafeAreaProvider>
  );
}

/**
 * Loads the film and where to start, then hands over to the player. `at` (seconds) wins; without
 * it the film resumes where the user left off.
 */
function Film() {
  const full = useFullscreen(); // here, so that a locked rotation holds for the next film too
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const { state, refetch } = useAsync(
    async (signal) => {
      const media = await getMedia(id, { signal });
      const start = at !== undefined ? Number(at) || 0 : ((await resumePoint(media)).positionMs ?? 0) / 1000;
      return { media, start };
    },
    [id, at],
  );
  const data = state.data?.media.id === id ? state.data : undefined;
  // Not worth delaying or failing the film for.
  const near = useAsync(
    async (signal) => (data ? findNeighbours(data.media, signal) : ({} as Neighbours)),
    [data?.media.id],
  );
  // A retry remounts the player at the position it failed at.
  const [retry, setRetry] = useState<{ id: string; n: number; start: number }>();

  const [tuning, setTuning] = useState<Tuning>({ rate: 1, volume: 1, muted: false });

  if (!data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.close}>
          <IconButton icon="close" label="Close player" onPress={close} color={c.text} />
        </View>
        {state.status === 'error' ? <ErrorView error={state.error} onRetry={refetch} dark /> : <Loading />}
      </SafeAreaView>
    );
  }
  const again = retry?.id === id ? retry : undefined;
  return (
    <>
      <Stack.Screen options={{ orientation: full.orientation }} />
      <Player
        key={`${id}:${again?.n ?? 0}`}
        media={data.media}
        start={again?.start ?? data.start}
        previous={near.state.data?.previous}
        next={near.state.data?.next}
        tuning={tuning}
        onTune={setTuning}
        full={full}
        onRetry={(start) => setRetry({ id, n: (again?.n ?? 0) + 1, start })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  close: { alignItems: 'flex-start' },
});
