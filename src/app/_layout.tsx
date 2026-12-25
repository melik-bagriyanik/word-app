import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastHost } from '@/components/ui/Toast';
import { notifyDataChanged } from '@/db';
import { useAppReady } from '@/hooks/useAppReady';
import { rescheduleReminders, useReminderNavigation } from '@/services/notifications';
import { syncNow } from '@/sync/engine';
import { useTheme } from '@/theme/useTheme';

SplashScreen.preventAutoHideAsync();

/**
 * A deep link straight to a word or a story still has the tabs underneath,
 * so "back" lands somewhere sensible.
 */
export const unstable_settings = {
  anchor: '(tabs)',
};

/**
 * Foreground: the day may have rolled over since the app was last seen, so
 * every live query re-reads; then other devices' progress is pulled.
 * Background: the outbox is flushed and tomorrow's reminder is rewritten
 * with today's counts.
 */
function useAppLifecycle(ready: boolean) {
  useEffect(() => {
    if (!ready) {
      return;
    }
    void syncNow();
    void rescheduleReminders();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        notifyDataChanged();
        void syncNow();
      } else if (state === 'background') {
        void syncNow();
        void rescheduleReminders();
      }
    });
    return () => subscription.remove();
  }, [ready]);
}

export default function RootLayout() {
  const { c, isDark } = useTheme();
  const ready = useAppReady();
  useAppLifecycle(ready);
  useReminderNavigation(ready);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
          }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(onboarding)" options={{ gestureEnabled: false }} />
          {/* Plan §6: a sheet over the card at 60%, drag up for the full page. */}
          <Stack.Screen
            name="word/[id]"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: [0.6, 0.92],
              sheetGrabberVisible: true,
              sheetCornerRadius: 20,
              sheetExpandsWhenScrolledToEdge: true,
              contentStyle: { backgroundColor: c.surface },
            }}
          />
          <Stack.Screen name="story/[id]" />
          {/* Focused tasks rather than destinations. */}
          <Stack.Screen name="review" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="account" options={{ presentation: 'modal' }} />
          <Stack.Screen name="saved" />
          <Stack.Screen name="unknown" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="category/[slug]" />
          <Stack.Screen name="stats" />
          <Stack.Screen name="tree" />
          <Stack.Screen name="notebook/index" />
          <Stack.Screen name="notebook/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="settings" />
          <Stack.Screen name="dev/tokens" />
          <Stack.Screen name="dev/seed" />
        </Stack>
        <ToastHost />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
