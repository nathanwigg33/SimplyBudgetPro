/**
 * Turning push notifications on and off on this phone/computer, and the alerts list (the bell).
 * Web only for now: on iPhone this works once the app is added to the Home Screen (iOS 16.4+).
 */
import { Platform } from 'react-native';
import { api } from './api';
import { useStore } from './store';
import { useAuth } from './sync';

export type PushState = 'on' | 'off' | 'blocked' | 'needs-home-screen' | 'unsupported';

const token = () => useAuth.getState().token;
const w = () => (typeof window !== 'undefined' ? (window as any) : undefined);

/** iPhone/iPad in a Safari tab (not opened from the Home Screen icon). */
function iosNotInstalled() {
  const nav = w()?.navigator;
  if (!nav) return false;
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  const standalone = nav.standalone === true || w()?.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
}

async function registration() {
  const sw = w()?.navigator?.serviceWorker;
  if (!sw) return undefined;
  return (await sw.getRegistration('/')) ?? (await sw.register('/sw.js', { scope: '/' }));
}

export async function pushState(): Promise<PushState> {
  if (Platform.OS !== 'web') return 'unsupported';
  if (iosNotInstalled()) return 'needs-home-screen';
  const win = w();
  if (!win?.navigator?.serviceWorker || !('PushManager' in win) || !('Notification' in win)) return 'unsupported';
  if (win.Notification.permission === 'denied') return 'blocked';
  const reg = await win.navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub && win.Notification.permission === 'granted' ? 'on' : 'off';
}

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

/** Ask for permission (must come from a tap) and register this device for notifications. */
export async function enablePush(): Promise<PushState> {
  const st = await pushState();
  if (st === 'needs-home-screen' || st === 'unsupported' || st === 'blocked') return st;
  const win = w();
  const perm = await win.Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await registration();
  if (!reg) return 'unsupported';
  await win.navigator.serviceWorker.ready;
  const { publicKey } = await api<{ publicKey: string }>('/api/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await api('/api/push/subscribe', { method: 'POST', token: token(), body: { subscription: sub.toJSON() } });
  // The server sends at your hour in your time zone.
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && useStore.getState().notify.tz !== tz) useStore.getState().setNotify({ tz });
  } catch {}
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const reg = await w()?.navigator?.serviceWorker?.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api('/api/push/unsubscribe', { method: 'POST', token: token(), body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return 'off';
}

/** Re-send this device's subscription (if the browser renewed it) so alerts keep arriving. */
export async function refreshPush() {
  if ((await pushState()) !== 'on' || !token()) return;
  const reg = await w()?.navigator?.serviceWorker?.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await api('/api/push/subscribe', { method: 'POST', token: token(), body: { subscription: sub.toJSON() } }).catch(() => {});
}

export async function testPush() {
  return api<{ sent: number; failed: number }>('/api/push/test', { method: 'POST', token: token() });
}

export interface AlertRow {
  dkey: string;
  kind: 'bills' | 'budget' | 'logs' | 'goals';
  title: string;
  body: string;
  url: string | null;
  created_at: number;
  read: number;
}

export async function fetchAlerts() {
  if (!token()) return [] as AlertRow[];
  return (await api<{ alerts: AlertRow[] }>('/api/alerts', { token: token() })).alerts;
}

export async function clearAlerts(which: { key: string } | { all: true }) {
  await api('/api/alerts/clear', { method: 'POST', token: token(), body: which });
}

export async function markAlertsRead() {
  if (!token()) return;
  await api('/api/alerts/read', { method: 'POST', token: token() }).catch(() => {});
}
