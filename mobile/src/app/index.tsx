import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { getJSON } from '@/api/client';
import { listMedia } from '@/api/media';

type Health = { status: string };

type Summary = Health & { mediaCount: number };

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; health: Summary }
  | { kind: 'error'; message: string };

export default function HealthScreen() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    Promise.all([getJSON<Health>('/health'), listMedia()])
      .then(([health, list]) => {
        console.log('GET /api/media', list);
        if (!cancelled) setState({ kind: 'ok', health: { ...health, mediaCount: list.items.length } });
      })
      .catch((e: unknown) =>
        !cancelled && setState({ kind: 'error', message: e instanceof Error ? e.message : String(e) }),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <View style={styles.container}>
      {state.kind === 'loading' && <ActivityIndicator />}
      {state.kind === 'ok' && (
        <>
          <Text style={styles.text}>server: {state.health.status}</Text>
          <Text style={styles.hint}>media items: {state.health.mediaCount}</Text>
        </>
      )}
      {state.kind === 'error' && <Text style={[styles.text, styles.error]}>error: {state.message}</Text>}
      <Text style={styles.hint}>{process.env.EXPO_PUBLIC_API_URL}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  text: { fontSize: 20 },
  error: { color: 'crimson' },
  hint: { fontSize: 12, opacity: 0.5 },
});
