import { Stack, ThemeProvider } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { reconcile } from '@/progress/store';
import { SettingsProvider } from '@/settings/settings';
import { useNavigationTheme } from '@/theme/theme';

export default function RootLayout() {
  const theme = useNavigationTheme();

  // Push any progress saved locally but never acknowledged (the app was killed mid-film).
  useEffect(() => {
    void reconcile();
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SettingsProvider>
        <ThemeProvider value={theme}>
          <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="media/[id]" options={{ title: '', headerTransparent: true }} />
            <Stack.Screen
              name="player/[id]"
              options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
            />
            <Stack.Screen
              name="reader/[id]"
              options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
            />
          </Stack>
        </ThemeProvider>
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
