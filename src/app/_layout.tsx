import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Appearance, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SignIn } from '../components/SignIn';
import { useStore } from '../lib/store';
import { startSync, useAuth, useSync } from '../lib/sync';
import { colors, isDark, reloadApp, schemePref } from '../lib/theme';

export default function RootLayout() {
  const storeReady = useStore((s) => s.hydrated);
  const authReady = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const synced = useSync((s) => s.ready);
  const hydrated = storeReady && authReady;

  // On Automatic, restart in the other scheme when the device switches between light and dark.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      // Page edges (behind the bottom bar and the phone's home strip) and the browser's bar color.
      document.documentElement.style.backgroundColor = colors.bg;
      document.body.style.backgroundColor = colors.bg;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', isDark ? colors.bg : '#F4F5FA'));
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    }
    if (schemePref !== 'auto') return;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => mq.matches !== isDark && void reloadApp();
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    const sub = Appearance.addChangeListener(({ colorScheme }) => (colorScheme === 'dark') !== isDark && void reloadApp());
    return () => sub.remove();
  }, []);

  // Signed in: download the latest budget, then keep this device and the account in step.
  useEffect(() => {
    if (hydrated && token) void startSync();
  }, [hydrated, token]);

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {hydrated && !token ? (
        <SignIn />
      ) : !hydrated || !synced ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="category" options={{ presentation: 'modal' }} />
          <Stack.Screen name="account" options={{ presentation: 'modal' }} />
          <Stack.Screen name="asset" options={{ presentation: 'modal' }} />
          <Stack.Screen name="security" options={{ presentation: 'modal' }} />
          <Stack.Screen name="transfer" options={{ presentation: 'modal' }} />
          <Stack.Screen name="recurring" options={{ presentation: 'modal' }} />
          <Stack.Screen name="recurring-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="recurring-confirm" options={{ presentation: 'modal' }} />
          <Stack.Screen name="debt-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="debt-detail" options={{ presentation: 'modal' }} />
          <Stack.Screen name="debt-plan" options={{ presentation: 'modal' }} />
          <Stack.Screen name="debt-autopay" options={{ presentation: 'modal' }} />
          <Stack.Screen name="contrib" options={{ presentation: 'modal' }} />
          <Stack.Screen name="more" options={{ presentation: 'modal' }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
