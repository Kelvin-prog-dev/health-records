import {
  AtkinsonHyperlegible_400Regular,
  AtkinsonHyperlegible_700Bold,
  useFonts,
} from '@expo-google-fonts/atkinson-hyperlegible';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { useEffect } from 'react';

import { migrate } from '@/db/schema';
import { SessionProvider, useSession } from '@/session';
import { SyncProvider } from '@/sync/use-auto-sync';
import { ToastProvider } from '@/ui/toast';
import { color } from '@/ui/tokens';

SplashScreen.preventAutoHideAsync();

const theme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, primary: color.maroon, background: color.page, card: color.page, text: color.ink, border: color.rule },
};

function Gate() {
  const { ready, facility, user } = useSession();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SyncProvider enabled={!!facility}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={!facility}>
          <Stack.Screen name="setup" />
        </Stack.Protected>
        <Stack.Protected guard={!!facility && !user}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!!facility && !!user}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="patient/new" />
          <Stack.Screen name="patient/[id]/index" />
          <Stack.Screen name="patient/[id]/edit" />
          <Stack.Screen name="visit/new" />
          <Stack.Screen name="staff" />
          <Stack.Screen name="conflicts" />
        </Stack.Protected>
      </Stack>
    </SyncProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ AtkinsonHyperlegible_400Regular, AtkinsonHyperlegible_700Bold });

  useEffect(() => {
    // If the font fails to load the app still works with the system font.
    if (fontError) SplashScreen.hideAsync();
  }, [fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    // All data lives in this on-phone SQLite file first; Firebase is only for syncing.
    <SQLiteProvider databaseName="health-records.db" onInit={migrate}>
      <ThemeProvider value={theme}>
        <SessionProvider>
          <ToastProvider>
            <Gate />
          </ToastProvider>
        </SessionProvider>
      </ThemeProvider>
    </SQLiteProvider>
  );
}
