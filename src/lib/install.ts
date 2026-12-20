/**
 * "Add Dove Dollar to your Home Screen": which phone/browser this is, whether the app is already
 * opened from its icon, and Android's one-tap install (Chrome's beforeinstallprompt).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type Device = 'ios-safari' | 'ios-chrome' | 'ios-other' | 'android' | 'desktop';

const w = () => (typeof window !== 'undefined' ? (window as any) : undefined);

export function detectDevice(): Device {
  const nav = w()?.navigator;
  if (!nav) return 'desktop';
  const ua: string = nav.userAgent ?? '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (ios) {
    if (/CriOS/.test(ua)) return 'ios-chrome';
    if (/FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\//.test(ua)) return 'ios-other';
    return 'ios-safari';
  }
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Opened from the Home Screen icon (or an installed desktop app), not a browser tab. */
export function isInstalled() {
  const win = w();
  if (!win) return Platform.OS !== 'web';
  return win.navigator?.standalone === true || !!win.matchMedia?.('(display-mode: standalone)').matches;
}

type InstallState = { dismissed: boolean; canPrompt: boolean };
export const useInstall = create<InstallState>()(
  persist(() => ({ dismissed: false, canPrompt: false }) as InstallState, {
    name: 'dovedollar-install',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (s) => ({ dismissed: s.dismissed }) as InstallState,
  }),
);

export const dismissInstallCard = () => useInstall.setState({ dismissed: true });

let deferred: any = null;

/** Call once at startup: remembers Chrome's install offer so a button can use it later. */
export function listenForInstall() {
  const win = w();
  if (Platform.OS !== 'web' || !win) return;
  win.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferred = e;
    useInstall.setState({ canPrompt: true });
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    useInstall.setState({ canPrompt: false, dismissed: true });
  });
}

/** Android/desktop Chrome: shows the browser's own "Install app?" box. True if they said yes. */
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  useInstall.setState({ canPrompt: false });
  e.prompt();
  const choice = await e.userChoice.catch(() => null);
  return choice?.outcome === 'accepted';
}

/** Show the Home card: a phone browser tab that isn't installed and hasn't been dismissed. */
export function useShowInstallCard() {
  const dismissed = useInstall((s) => s.dismissed);
  if (Platform.OS !== 'web' || dismissed || isInstalled()) return false;
  return detectDevice() !== 'desktop';
}
