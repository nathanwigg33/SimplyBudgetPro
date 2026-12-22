import { canEdit, isPro, refreshPlan } from './plan';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api, ApiError } from './api';
import { docsEqual, merge, SyncDoc } from './merge';
import { toISO } from './format';
import { useStore } from './store';
import { adoptOrphans } from './cleanup';

// ---------- who is signed in ----------

interface AuthState {
  token: string | null;
  email: string | null;
  hydrated: boolean;
}

export const useAuth = create<AuthState>()(
  persist(() => ({ token: null, email: null, hydrated: false }) as AuthState, {
    name: 'simplybudgetpro-auth',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ token, email }) => ({ token, email }),
    onRehydrateStorage: () => () => useAuth.setState({ hydrated: true }),
  }),
);

// ---------- sync status (shown on the You tab) ----------

export type SyncStatus = 'idle' | 'syncing' | 'offline' | 'error';
export const useSync = create<{ ready: boolean; status: SyncStatus; lastSynced?: number; error?: string }>(() => ({
  ready: false,
  status: 'idle',
}));

// What this device last agreed on with the server, kept so edits from two devices can be merged.
interface Meta {
  email: string | null;
  rev: number;
  base: SyncDoc | null;
}
const META_KEY = 'simplybudgetpro-sync';
let meta: Meta = { email: null, rev: 0, base: null };

async function loadMeta(email: string) {
  try {
    const raw = await AsyncStorage.getItem(META_KEY);
    const m = raw ? (JSON.parse(raw) as Meta) : null;
    meta = m && m.email === email ? m : { email, rev: 0, base: null };
  } catch {
    meta = { email, rev: 0, base: null };
  }
}
async function saveMeta() {
  try {
    await AsyncStorage.setItem(META_KEY, JSON.stringify(meta));
  } catch {
    // storage full or unavailable: next launch will simply re-download
  }
}

export function docOf(s = useStore.getState()): SyncDoc {
  return {
    onboarded: s.onboarded,
    name: s.name,
    warnAt: s.warnAt,
    categories: s.categories,
    accounts: s.accounts,
    txns: s.txns,
    worthItems: s.worthItems,
    transfers: s.transfers,
    recurring: s.recurring,
    goals: s.goals,
    debtPlan: s.debtPlan,
    navFavorites: s.navFavorites,
    notify: s.notify,
    setupTodo: s.setupTodo,
    snapshots: s.snapshots,
    retirement: s.retirement,
  };
}

function apply(doc: SyncDoc) {
  // Copies saved before transfers existed simply have none.
  useStore.setState({ ...(doc as any), transfers: doc.transfers ?? [], recurring: doc.recurring ?? [], goals: doc.goals ?? [], debtPlan: doc.debtPlan ?? useStore.getState().debtPlan, navFavorites: doc.navFavorites ?? useStore.getState().navFavorites });
}

// ---------- the engine ----------

let running = false;
let unsubStore: (() => void) | null = null;
let appStateSub: { remove: () => void } | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let pushing = false;
let pushAgain = false;

const token = () => useAuth.getState().token;

function fail(e: unknown) {
  if (e instanceof ApiError && e.status === 401) {
    // Session ended (signed out elsewhere or password changed): back to sign-in.
    // Anything not saved yet is kept aside and added back when this account signs in here again.
    void signOut({ skipServer: true, keepUnsaved: true });
    return;
  }
  const offline = e instanceof ApiError && e.status === 0;
  useSync.setState({ status: offline ? 'offline' : 'error', error: e instanceof Error ? e.message : String(e) });
  schedulePush(offline ? 15000 : 30000);
}

export function schedulePush(ms = 1200) {
  if (!running) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), ms);
}

/** Changes made here that haven't reached the account yet. */
export function hasUnsaved() {
  if (!running || !canEdit()) return false;
  const doc = docOf();
  return meta.base ? !docsEqual(doc, meta.base) : doc.onboarded;
}

/** Saves everything now. False if some of it couldn't be saved (no internet). */
async function flush(): Promise<boolean> {
  if (pushTimer) clearTimeout(pushTimer);
  for (let i = 0; i < 40 && hasUnsaved(); i++) {
    if (pushing) {
      await new Promise((r) => setTimeout(r, 250)); // a save is already on its way
      continue;
    }
    await push();
    const st = useSync.getState().status;
    if (st === 'offline' || st === 'error') break;
  }
  return !hasUnsaved();
}

// Unsaved changes set aside when a session ends by itself, so signing back in picks them up.
const STASH_KEY = 'simplybudgetpro-unsaved';
async function stashUnsaved() {
  if (!hasUnsaved()) return;
  await AsyncStorage.setItem(STASH_KEY, JSON.stringify({ meta, doc: docOf() })).catch(() => {});
}
async function restoreUnsaved(email: string) {
  try {
    const raw = await AsyncStorage.getItem(STASH_KEY);
    const st = raw ? (JSON.parse(raw) as { meta: Meta; doc: SyncDoc }) : null;
    if (!st || st.meta.email !== email || !st.meta.base) return;
    meta = st.meta;
    apply(st.doc); // the first download folds these into whatever the account has now
    await saveMeta();
    await AsyncStorage.removeItem(STASH_KEY);
  } catch {
    // nothing usable kept
  }
}

async function push() {
  if (!running) return;
  if (pushing) {
    pushAgain = true;
    return;
  }
  if (!canEdit()) return; // view only: nothing to save
  const doc = docOf();
  if (meta.base ? docsEqual(doc, meta.base) : !doc.onboarded) return; // nothing new to save
  pushing = true;
  useSync.setState({ status: 'syncing' });
  try {
    const res = await api<{ rev: number }>('/api/data', { method: 'PUT', token: token(), body: { data: doc, baseRev: meta.rev } });
    meta = { ...meta, rev: res.rev, base: doc };
    await saveMeta();
    useSync.setState({ status: 'idle', lastSynced: Date.now(), error: undefined });
  } catch (e) {
    if (e instanceof ApiError && e.status === 409 && e.body?.data) {
      // Another device saved first: fold our changes into theirs and save again.
      const remote = e.body.data as SyncDoc;
      apply(merge(meta.base, docOf(), remote));
      meta = { ...meta, rev: e.body.rev, base: remote };
      await saveMeta();
      pushAgain = true;
    } else if (e instanceof ApiError && e.status === 402) {
      // Trial over: the server keeps the last saved copy; the app switches to view only.
      void refreshPlan(true);
      useSync.setState({ status: 'idle', error: undefined });
    } else fail(e);
  } finally {
    pushing = false;
    if (pushAgain) {
      pushAgain = false;
      schedulePush(200);
    }
  }
}

/** Gets the latest from the server and folds it into this device. */
export async function pull() {
  if (!running) return;
  useSync.setState({ status: 'syncing' });
  try {
    const q = meta.base ? `?since=${meta.rev}` : '';
    const res = await api<{ data?: SyncDoc | null; rev: number; unchanged?: boolean }>(`/api/data${q}`, { token: token() });
    if (!res.unchanged) {
      if (!res.data) {
        // Brand-new account: whatever is on this device becomes the account's data.
        meta = { ...meta, rev: 0, base: null };
      } else if (!meta.base) {
        // First sync on this device: the account's data wins. Keep a copy of anything that was here.
        const local = docOf();
        if (local.onboarded && local.txns.length && !docsEqual(local, res.data)) {
          await AsyncStorage.setItem('simplybudgetpro-device-backup', JSON.stringify({ savedAt: new Date().toISOString(), ...local })).catch(() => {});
        }
        apply(res.data);
        meta = { ...meta, rev: res.rev, base: res.data };
      } else {
        apply(merge(meta.base, docOf(), res.data));
        meta = { ...meta, rev: res.rev, base: res.data };
      }
      await saveMeta();
    }
    useSync.setState({ status: 'idle', lastSynced: Date.now(), error: undefined });
  } catch (e) {
    fail(e);
  }
  // Log recurring items whose day has come: after downloading, so a payday another device
  // already logged isn't logged twice (ids are also fixed per date, as a backstop).
  // (Bills and paychecks are a Pro feature, so Basic doesn't log them.)
  void refreshPlan();
  if (running && canEdit()) {
    const fixed = adoptOrphans(useStore.getState());
    if (fixed) useStore.setState(fixed);
  }
  if (running && isPro()) useStore.getState().runRecurring(toISO(new Date()));
  schedulePush(300); // send anything changed here (including edits made while offline)
}

export async function startSync() {
  const { token: t, email } = useAuth.getState();
  if (running || !t || !email) return;
  running = true;
  await loadMeta(email);
  await restoreUnsaved(email);
  await pull();
  useSync.setState({ ready: true });

  let last = docOf();
  unsubStore = useStore.subscribe((s) => {
    // Only react to the parts of the app that are saved to the account.
    const d = docOf(s);
    const changed = (Object.keys(d) as (keyof SyncDoc)[]).some((k) => d[k] !== last[k]);
    last = d;
    if (changed) schedulePush();
  });
  pollTimer = setInterval(() => {
    if (AppState.currentState === 'active') void pull();
  }, 60_000);
  appStateSub = AppState.addEventListener('change', (st) => {
    if (st === 'active') void pull();
    else void push(); // leaving the app: save right away
  });
}

function stopSync() {
  running = false;
  unsubStore?.();
  unsubStore = null;
  appStateSub?.remove();
  appStateSub = null;
  if (pollTimer) clearInterval(pollTimer);
  if (pushTimer) clearTimeout(pushTimer);
  pollTimer = pushTimer = null;
  useSync.setState({ ready: false, status: 'idle', lastSynced: undefined, error: undefined });
}

// ---------- sign in / out ----------

export async function signIn(mode: 'login' | 'signup', email: string, password: string) {
  const res = await api<{ token: string; email: string }>(mode === 'signup' ? '/api/signup' : '/api/login', {
    method: 'POST',
    body: { email, password },
  });
  useAuth.setState({ token: res.token, email: res.email });
  await startSync();
}

/** Emails a "choose a new password" link (the server answers the same whether or not the account exists). */
export async function requestPasswordReset(email: string) {
  await api('/api/forgot', { method: 'POST', body: { email } });
}

/** Sets a new password from an emailed link, then signs in on this device. */
export async function resetPassword(resetToken: string, password: string) {
  const res = await api<{ token: string; email: string }>('/api/reset', { method: 'POST', body: { token: resetToken, password } });
  useAuth.setState({ token: res.token, email: res.email });
  await startSync();
}

/**
 * Signs out and clears this device so the next person doesn't see the budget.
 * Returns false (and stays signed in) when recent changes couldn't be saved first, unless `force`.
 */
export async function signOut(opts: { skipServer?: boolean; force?: boolean; keepUnsaved?: boolean } = {}): Promise<boolean> {
  const t = token();
  if (!opts.skipServer && running) {
    const saved = await flush().catch(() => false);
    if (!saved && !opts.force && !opts.keepUnsaved) return false;
  }
  if (opts.keepUnsaved) await stashUnsaved();
  stopSync();
  if (!opts.skipServer && t) await api('/api/logout', { method: 'POST', token: t }).catch(() => {});
  useAuth.setState({ token: null, email: null });
  meta = { email: null, rev: 0, base: null };
  await AsyncStorage.removeItem(META_KEY).catch(() => {});
  useStore.getState().resetAll();
  return true;
}

export async function changePassword(current: string, next: string) {
  await api('/api/password', { method: 'POST', token: token(), body: { current, next } });
}

export async function deleteAccount(password: string) {
  await api('/api/account', { method: 'DELETE', token: token(), body: { password } });
  await signOut({ skipServer: true });
}
