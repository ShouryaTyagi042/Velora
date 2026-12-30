import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError, baseUrl } from '@/api/client';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { haptic } from '@/haptics';
import { hitTarget, maxWidth, radius, space, typography, useColors } from '@/theme/theme';

export default function Login() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [reveal, setReveal] = useState(false);
  const [focused, setFocused] = useState<'username' | 'password'>();
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (!username.trim() || !password) return;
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

  const box = (field: typeof focused) => [
    styles.input,
    { backgroundColor: c.surface, borderColor: focused === field ? c.accent : c.surface },
  ];
  const text = [typography.body, styles.bare, { color: c.text }];
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top }]}>
      <View style={styles.form}>
        <View style={styles.brand}>
          <Text variant="display" accessibilityRole="header">
            Velora
          </Text>
          <Text muted>Sign in to your media server.</Text>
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
          submitBehavior="submit"
          onSubmitEditing={() => passwordField.current?.focus()}
          accessibilityLabel="Username"
          onFocus={() => setFocused('username')}
          onBlur={() => setFocused(undefined)}
          style={[box('username'), text]}
        />
        <View style={[box('password'), styles.password]}>
          <TextInput
            ref={passwordField}
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={c.textMuted}
            secureTextEntry={!reveal}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            autoComplete="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel="Password"
            onFocus={() => setFocused('password')}
            onBlur={() => setFocused(undefined)}
            style={[styles.flex, text]}
          />
          <IconButton
            icon={reveal ? 'hide' : 'show'}
            label={reveal ? 'Hide password' : 'Show password'}
            onPress={() => setReveal((r) => !r)}
            color={c.textMuted}
          />
        </View>
        {!!error && (
          <Text variant="meta" color={c.danger} accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button title="Sign in" onPress={submit} busy={busy} disabled={!username.trim() || !password} />
        <Text variant="meta" muted>
          No account? Ask whoever runs this server to add you.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
  form: { padding: space.xl, gap: space.md, width: '100%', maxWidth: maxWidth.form, alignSelf: 'center' },
  flex: { flex: 1, minHeight: hitTarget },
  password: { flexDirection: 'row', alignItems: 'center', paddingRight: 0 },
  brand: { gap: space.xs, marginBottom: space.xl },
  input: { minHeight: hitTarget + 4, borderRadius: radius.md, borderWidth: 2, paddingHorizontal: space.md },
  bare: { outlineWidth: 0 }, // the border shows focus, around the whole field
});
