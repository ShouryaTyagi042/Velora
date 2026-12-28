import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StyleSheet, useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { SettingsProvider } from "@/settings/settings";

import { palette } from "@/theme/tokens";

export default function RootLayout() {
  const scheme = useColorScheme();
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  const c = scheme === "dark" ? palette.dark : palette.light;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      background: c.bg,
      card: c.surface,
      text: c.text,
      primary: c.accent,
      border: c.border,
    },
  };
  return (
    <GestureHandlerRootView style={styles.root}>
      <SettingsProvider>
        <ThemeProvider value={theme}>
          <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="media/[id]"
              options={{ title: "", headerTransparent: true }}
            />
            <Stack.Screen
              name="player/[id]"
              options={{
                headerShown: false,
                presentation: "fullScreenModal",
                animation: "fade",
              }}
            />
            <Stack.Screen
              name="reader/[id]"
              options={{
                headerShown: false,
                presentation: "fullScreenModal",
                animation: "fade",
              }}
            />
          </Stack>
        </ThemeProvider>
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
