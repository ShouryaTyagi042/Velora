import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, baseUrl } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { hitTarget, radius, space, typography, useColors } from '@/theme/theme';

export default function Login() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await signIn(username.trim(), password);
      haptic.success();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setError('That username and password don’t match.');
      else if (e instanceof ApiError && e.status === 429) setError('Too many attempts. Wait a minute and try again.');
      else if (e instanceof ApiError && e.status === 0) setError(`Can’t reach the server at ${baseUrl}.`);
      else setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, typography.body, { color: c.text, backgroundColor: c.surfaceAlt }];
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.form}>
        <View style={styles.brand}>
          <Icon name="play" size="xl" color={c.accent} />
          <Text variant="largeTitle" accessibilityRole="header">
            Velora
          </Text>
          <Text muted style={styles.center}>
            Sign in to your media server.
          </Text>
        </View>
        <TextInput
          value={username}
          onChangeText={setUsername}
          placeholder="Username"
          placeholderTextColor={c.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="username"
          autoComplete="username"
          returnKeyType="next"
          accessibilityLabel="Username"
          style={input}
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={c.textMuted}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          accessibilityLabel="Password"
          style={input}
        />
        {error && (
          <Text variant="caption" color={c.danger} accessibilityRole="alert" style={styles.center}>
            {error}
          </Text>
        )}
        <Button title="Sign in" onPress={submit} busy={busy} disabled={!username.trim() || !password} />
        <Text variant="caption" muted style={styles.center}>
          No account? Ask whoever runs the server: velora-admin create-user.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
  form: { padding: space.xl, gap: space.md },
  brand: { alignItems: 'center', gap: space.sm, marginBottom: space.xl },
  center: { textAlign: 'center' },
  input: { minHeight: hitTarget, borderRadius: radius.md, paddingHorizontal: space.md },
});
