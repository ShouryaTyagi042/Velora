import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { getJSON } from '@/api/client';

type Health = { status: string };

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; health: Health }
  | { kind: 'error'; message: string };

export default function HealthScreen() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    getJSON<Health>('/health')
      .then((health) => !cancelled && setState({ kind: 'ok', health }))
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
      {state.kind === 'ok' && <Text style={styles.text}>server: {state.health.status}</Text>}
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
