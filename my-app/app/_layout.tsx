import React, { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { useUpdateRestartPrompt } from '../hooks/use-app-updates';
import { useColorScheme, useThemeContext, ThemeProvider as CustomThemeProvider } from '../hooks/use-color-scheme';
import { useTripStore } from '../store/useTripStore';
import { collectStoredFileUris, deleteUnreferencedFiles } from '../utils/files';
import { installWebAlert } from '../utils/webAlert';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden (e.g. fast refresh); nothing to do.
});
installWebAlert();

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { isLoaded: isThemeLoaded } = useThemeContext();
  const hydrationStatus = useTripStore((state) => state._hydrationStatus);
  const isReady = isThemeLoaded && hydrationStatus !== 'pending';
  useUpdateRestartPrompt();

  useEffect(() => {
    if (isReady) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [isReady]);

  useEffect(() => {
    if (hydrationStatus === 'failed') {
      Alert.alert(
        "Couldn't load your trips",
        'Your saved data could not be read. To protect it, nothing you change will be saved until the app is restarted.'
      );
      return;
    }

    if (hydrationStatus === 'ready') {
      // Runs once per launch, before any screen has picked new files.
      const { trips, expenses } = useTripStore.getState();
      deleteUnreferencedFiles(collectStoredFileUris({ trips, expenses })).catch(() => undefined);
    }
  }, [hydrationStatus]);

  if (!isReady) {
    return null;
  }

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="create-trip"
          options={{
            presentation: 'fullScreenModal',
            animation: 'slide_from_bottom'
          }}
        />
        <Stack.Screen
          name="trip/[id]"
          options={{
            animation: 'fade',
          }}
        />
        <Stack.Screen
          name="add-expense"
          options={{
            presentation: 'modal',
            animation: 'slide_from_bottom'
          }}
        />
        {/* iOS gets a native half-height sheet. Android keeps the plain modal: its form sheets are
            newer, and this screen opens add-category on top of itself. */}
        <Stack.Screen
          name="select-category"
          options={Platform.OS === 'ios'
            ? { presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true }
            : { presentation: 'modal' }}
        />
        <Stack.Screen
          name="add-category"
          options={{
            presentation: 'modal',
          }}
        />
      </Stack>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <CustomThemeProvider>
      <RootLayoutNav />
    </CustomThemeProvider>
  );
}
