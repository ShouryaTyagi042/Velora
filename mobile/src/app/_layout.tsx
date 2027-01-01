import { Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { reconcile } from '@/progress/store';
import { SettingsProvider } from '@/settings/settings';
import { font, useNavigationTheme } from '@/theme/theme';

/**
 * iOS 26 makes a header see-through and lets the page run under it, which only works out for a page
 * that is one scroll view. A page with controls above its list, or a list inside other views, starts
 * below it instead.
 */
const SOLID = { headerTransparent: false };

/** A page opened from a link or reloaded in the browser gets Home behind it, and so a Back button. */
export const unstable_settings = { anchor: '(tabs)' };

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Navigator() {
  const { state } = useAuth();
  const signedIn = state.status === 'signedIn';

  useEffect(() => {
    if (state.status !== 'loading') void SplashScreen.hideAsync().catch(() => {});
    // Push any progress saved locally but never acknowledged (the app was killed mid-film).
    if (signedIn) void reconcile();
  }, [state.status, signedIn]);

  if (state.status === 'loading') return null; // the splash screen stays up while the token loads

  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerShadowVisible: false,
        orientation: 'portrait_up',
      }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Velora' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="bin" options={{ title: 'Bin' }} />
        <Stack.Screen name="videos" options={{ title: 'Videos', ...SOLID }} />
        <Stack.Screen name="actor/[name]" options={{ title: 'Actor', headerShown: false }} />
        <Stack.Screen name="series/[name]" options={{ title: 'Series', headerShown: false }} />
        <Stack.Screen name="tag/[name]" options={{ title: 'Tag', headerShown: false }} />
        <Stack.Screen name="media/[id]" options={{ title: 'Details', headerShown: false }} />
        <Stack.Screen
          name="player/[id]"
          // The only screen that follows the phone sideways; the player can also force it.
          options={{ orientation: 'default', headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen
          name="reader/[id]"
          options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false, animation: 'fade' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const theme = useNavigationTheme();
  const [loaded, failed] = useFonts({
    [font.regular]: require('../../assets/fonts/InstrumentSans-Regular.ttf'),
    [font.medium]: require('../../assets/fonts/InstrumentSans-Medium.ttf'),
    [font.semibold]: require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
  });
  if (!loaded && !failed) return null; // the splash screen is still up; without them, the system's typeface does
  return (
    <GestureHandlerRootView style={styles.root}>
      <AuthProvider>
        <SettingsProvider>
          <ThemeProvider value={theme}>
            <Navigator />
          </ThemeProvider>
        </SettingsProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
