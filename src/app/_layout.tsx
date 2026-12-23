import { endTour, useTour } from '../lib/tour';
import { Tour } from '../components/Tour';
import { listenForInstall } from '../lib/install';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SignIn } from '../components/SignIn';
import { useStore } from '../lib/store';
import { signOut, startSync, useAuth, useSync } from '../lib/sync';
import { refreshPush } from '../lib/push';
import { refreshBell } from '../lib/bell';
import { installReadOnlyGuard, refreshPlan, setReadOnlyHandler, usePlan } from '../lib/plan';
import { DESTINATIONS } from '../lib/nav';
import { useWide } from '../lib/layout';
import { reloadApp } from '../lib/scheme';
import { colors, isDark, isNight, schemePref } from '../lib/theme';

const TAB_PATHS = new Set(DESTINATIONS.map((d) => d.path));

/** Screens that slide up on a phone and open as a centered window on a computer. */
const MODALS = new Set(['add', 'category', 'account', 'asset', 'security', 'transfer', 'recurring', 'recurring-edit', 'recurring-confirm', 'debt-edit', 'debt-detail', 'debt-plan', 'debt-autopay', 'contrib', 'more', 'goal', 'goal-edit', 'goal-move', 'notifications', 'alerts', 'plans', 'install', 'confirm-email']);

/** Computer: a pop-up screen as a window over the dimmed page (click outside to close). */
// Open pop-up windows, newest last: Esc closes only the top one.
const windows: number[] = [];
let nextWindow = 1;

function CenteredWindow({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const id = nextWindow++;
    windows.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || windows[windows.length - 1] !== id || e.defaultPrevented) return;
      if (useTour.getState().open) return endTour(); // Esc closes a guide first
      e.preventDefault();
      if (router.canGoBack()) router.back();
      else router.replace('/');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      windows.splice(windows.indexOf(id), 1);
    };
  }, []);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 14, 40, 0.45)' }}>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityLabel="Close" />
      <View style={{ width: '92%', maxWidth: 580, height: '88%', maxHeight: 900, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.bg, boxShadow: '0px 24px 60px rgba(10, 8, 40, 0.35)' } as any}>{children}</View>
    </View>
  );
}

// View only (trial over, no plan): changes are blocked and open the plans screen instead.
installReadOnlyGuard();
listenForInstall();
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

/** Something went wrong while drawing a screen: a plain message and a way back, never a technical error. */
export function ErrorBoundary({ error }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    (globalThis as any).__appStarted = true;
    console.error(error);
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 44 }}>🕊️</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 12, textAlign: 'center' }}>Something went wrong</Text>
      <Text style={{ fontSize: 15, color: colors.sub, marginTop: 8, marginBottom: 22, textAlign: 'center', lineHeight: 21, maxWidth: 320 }}>Your budget is safe. Reload the app to pick up where you left off.</Text>
      <Pressable
        onPress={() => {
          if (typeof window !== 'undefined' && window.location) window.location.assign('/');
          else void reloadApp();
        }}
        style={{ backgroundColor: colors.brand, borderRadius: 18, paddingHorizontal: 32, height: 54, justifyContent: 'center' }}
      >
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Reload</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const storeReady = useStore((s) => s.hydrated);
  const authReady = useAuth((s) => s.hydrated);
  const token = useAuth((s) => s.token);
  const synced = useSync((s) => s.ready);
  const hydrated = storeReady && authReady;
  const wide = useWide();
  const modal = (wide ? { presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } } : { presentation: 'modal' }) as any;
  const [resetToken, setResetToken] = useState(linkResetToken);
  const [resetReady, setResetReady] = useState(false);
  // A reset link opened while someone is signed in here: sign that account out first (it's saved),
  // so the two budgets never mix.
  useEffect(() => {
    if (!resetToken || !hydrated || resetReady) return;
    (async () => {
      if (useAuth.getState().token) await signOut({ keepUnsaved: true }).catch(() => {});
      setResetReady(true);
    })();
  }, [resetToken, hydrated, resetReady]);
  function resetDone() {
    if (typeof window !== 'undefined') window.history.replaceState(null, '', '/');
    setResetToken(undefined);
  }

  // The page's start-up error screen (postbuild-web.mjs) is only for when the app can't open at all.
  useEffect(() => {
    (globalThis as any).__appStarted = true;
  }, []);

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
    const sub = AppState.addEventListener('change', (st) => st === 'active' && useAuth.getState().token && (void refreshBell(), void refreshPlan(usePlan.getState().emailOk === false)));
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
        <Stack
          screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
          screenLayout={
            wide
              ? ({ children, route }: { children: React.ReactNode; route: { name: string } }) =>
                  MODALS.has(route.name) ? (
                    <CenteredWindow>{children}</CenteredWindow>
                  ) : route.name === 'welcome' || route.name === 'setup' ? (
                    // Sign-up steps: a phone-width column in the middle, not stretched across the screen.
                    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center' }}>
                      <View style={{ flex: 1, width: '100%', maxWidth: 620, boxShadow: '0px 0px 40px rgba(20,20,60,0.08)' } as any}>{children}</View>
                    </View>
                  ) : (
                    (children as React.ReactElement)
                  )
              : undefined
          }
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="welcome" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="setup" options={{ gestureEnabled: false }} />
          <Stack.Screen name="add" options={modal} />
          <Stack.Screen name="category" options={modal} />
          <Stack.Screen name="account" options={modal} />
          <Stack.Screen name="asset" options={modal} />
          <Stack.Screen name="security" options={modal} />
          <Stack.Screen name="transfer" options={modal} />
          <Stack.Screen name="recurring" options={modal} />
          <Stack.Screen name="recurring-edit" options={modal} />
          <Stack.Screen name="recurring-confirm" options={modal} />
          <Stack.Screen name="debt-edit" options={modal} />
          <Stack.Screen name="debt-detail" options={modal} />
          <Stack.Screen name="debt-plan" options={modal} />
          <Stack.Screen name="debt-autopay" options={modal} />
          <Stack.Screen name="contrib" options={modal} />
          <Stack.Screen name="more" options={modal} />
          <Stack.Screen name="goal" options={modal} />
          <Stack.Screen name="goal-edit" options={modal} />
          <Stack.Screen name="goal-move" options={modal} />
          <Stack.Screen name="notifications" options={modal} />
          <Stack.Screen name="alerts" options={modal} />
          <Stack.Screen name="plans" options={modal} />
          <Stack.Screen name="install" options={modal} />
          <Stack.Screen name="confirm-email" options={modal} />
        </Stack>
      )}
      {hydrated && token && synced && !resetToken ? <Tour /> : null}
    </SafeAreaProvider>
  );
}
