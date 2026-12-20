import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SignIn } from '../components/SignIn';
import { useStore } from '../lib/store';
import { signOut, startSync, useAuth, useSync } from '../lib/sync';
import { refreshPush } from '../lib/push';
import { refreshBell } from '../lib/bell';
import { installReadOnlyGuard, refreshPlan, setReadOnlyHandler } from '../lib/plan';
import { DESTINATIONS } from '../lib/nav';
import { reloadApp } from '../lib/scheme';
import { colors, isDark, isNight, schemePref } from '../lib/theme';

const TAB_PATHS = new Set(DESTINATIONS.map((d) => d.path));

// View only (trial over, no plan): changes are blocked and open the plans screen instead.
installReadOnlyGuard();
let lastBlocked = 0;
setReadOnlyHandler(() => {
  if (Date.now() - lastBlocked < 1500) return;
  lastBlocked = Date.now();
  setTimeout(() => router.push('/plans'), 0);
});

/** A "choose a new password" link from the reset email: /reset?token=… (web). */
function linkResetToken() {
  if (typeof window === 'undefined' || !window.location) return undefined;
  if (window.location.pathname.replace(/\/+$/, '') !== '/reset') return undefined;
  return new URLSearchParams(window.location.search).get('token') || undefined;
}

export default function RootLayout() {
  const storeReady = useStore((s) => s.hydrated);
  const authReady = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const synced = useSync((s) => s.ready);
  const hydrated = storeReady && authReady;
  const [resetToken, setResetToken] = useState(linkResetToken);
  const [resetReady, setResetReady] = useState(false);
  // A reset link opened while someone is signed in here: sign that account out first (it's saved),
  // so the two budgets never mix.
  useEffect(() => {
    if (!resetToken || !hydrated || resetReady) return;
    (async () => {
      if (useAuth.getState().token) await signOut().catch(() => {});
      setResetReady(true);
    })();
  }, [resetToken, hydrated, resetReady]);
  function resetDone() {
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    setResetToken(undefined);
  }

  // On Automatic, switch between Colorful and Dark at 7am and 7pm.
  useEffect(() => {
    if (typeof document !== 'undefined') {
      // Page edges (behind the bottom bar and the phone's home strip) and the browser's bar color.
      document.documentElement.style.backgroundColor = colors.bg;
      document.body.style.backgroundColor = colors.bg;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', isDark ? colors.bg : '#F4F5FA'));
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    }
    if (schemePref !== 'auto') return;
    const due = () => isNight() !== isDark;
    // Switch right away when coming back to the app; while it's open, switch on the main
    // screens only, so nothing being typed on an add or edit screen is lost.
    const onTab = () => typeof window === 'undefined' || !window.location || TAB_PATHS.has(window.location.pathname);
    const timer = setInterval(() => due() && onTab() && void reloadApp(), 60_000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && due() && void reloadApp());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  // Signed in: download the latest budget, then keep this device and the account in step.
  useEffect(() => {
    if (hydrated && token) {
      void startSync();
      // Keep this device's notification setup fresh, and the 🔔 count current.
      void refreshPush();
      void refreshBell(true);
      void refreshPlan(true);
    }
  }, [hydrated, token]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && useAuth.getState().token && void refreshBell());
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {resetToken ? (
        resetReady ? (
          <SignIn resetToken={resetToken} onResetDone={resetDone} />
        ) : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
            <ActivityIndicator color={colors.brand} />
          </View>
        )
      ) : hydrated && !token ? (
        <SignIn />
      ) : !hydrated || !synced ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
          <ActivityIndicator color={colors.brand} />
        </View>
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="setup" options={{ gestureEnabled: false }} />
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
          <Stack.Screen name="goal" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goal-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goal-move" options={{ presentation: 'modal' }} />
          <Stack.Screen name="notifications" options={{ presentation: 'modal' }} />
          <Stack.Screen name="alerts" options={{ presentation: 'modal' }} />
          <Stack.Screen name="plans" options={{ presentation: 'modal' }} />
        </Stack>
      )}
    </SafeAreaProvider>
  );
}
