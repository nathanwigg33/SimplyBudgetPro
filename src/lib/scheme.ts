import { SCHEME_KEY, SchemePref } from './theme';

// Kept apart from theme.ts so the server (which reuses the budget math) never pulls in the app runtime.

/** Restart the app (used when the scheme changes, or Automatic switches between day and night). */
export async function reloadApp() {
  if (typeof window !== 'undefined' && window.location) window.location.reload();
  else {
    const { reloadAppAsync } = await import('expo');
    await reloadAppAsync();
  }
}

/** Remember a scheme on this device and restart the app in it. */
export async function applyScheme(next: SchemePref) {
  try {
    globalThis.localStorage?.setItem(SCHEME_KEY, next);
  } catch {}
  await reloadApp();
}
