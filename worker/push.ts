/**
 * Push notifications: the signing key, saving each phone's subscription, sending, and the hourly
 * job that works out each account's reminders and alerts.
 */
import { buildPushPayload, type PushSubscription, type VapidKeys } from '@block65/webcrypto-web-push';
import { computeAlerts, impliedKeys, type Alert } from '../src/lib/alerts';

export interface PushEnv {
  DB: D1Database;
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/** The push signing key pair: made once, then kept in the database. */
export async function vapidKeys(env: PushEnv, origin?: string): Promise<VapidKeys> {
  const rows = await env.DB.prepare("SELECT k, v FROM push_config WHERE k IN ('vapid_public', 'vapid_private', 'vapid_subject')").all<{ k: string; v: string }>();
  const cfg = Object.fromEntries(rows.results.map((r) => [r.k, r.v]));
  if (cfg.vapid_public && cfg.vapid_private) {
    if (!cfg.vapid_subject && origin) await env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_subject', ?)").bind(origin).run();
    return { subject: cfg.vapid_subject ?? origin ?? 'mailto:support@simplybudgetpro.app', publicKey: cfg.vapid_public, privateKey: cfg.vapid_private };
  }
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  const pub = new Uint8Array([4, ...fromB64url(jwk.x!), ...fromB64url(jwk.y!)]);
  const publicKey = b64url(pub);
  // Two devices racing here: whichever writes first wins, and both read it back.
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_public', ?)").bind(publicKey),
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_private', ?)").bind(jwk.d!),
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_subject', ?)").bind(origin ?? 'mailto:support@simplybudgetpro.app'),
  ]);
  return vapidKeys(env, origin);
}

interface SubRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Send one notification to every phone/browser on an account; forget ones that have gone away. */
export async function pushToUser(env: PushEnv, userId: string, msg: { title: string; body: string; url?: string; tag?: string }) {
  const subs = await env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?').bind(userId).all<SubRow>();
  if (!subs.results.length) return { sent: 0, failed: 0 };
  const vapid = await vapidKeys(env);
  let sent = 0;
  let failed = 0;
  for (const s of subs.results) {
    const sub: PushSubscription = { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } };
    try {
      const payload = await buildPushPayload({ data: JSON.stringify(msg), options: { ttl: 60 * 60 * 12, urgency: 'normal', topic: msg.tag?.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined } }, sub, vapid);
      const res = await fetch(s.endpoint, payload as RequestInit);
      if (res.ok) sent++;
      else {
        failed++;
        // 404/410: that phone unsubscribed or the app was removed from it.
        if (res.status === 404 || res.status === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run();
        else console.warn('push failed', res.status, await res.text().catch(() => ''));
      }
    } catch (e) {
      failed++;
      console.warn('push error', String(e));
    }
  }
  return { sent, failed };
}

export async function saveSubscription(env: PushEnv, userId: string, sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, device: string) {
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth || !/^https:\/\//.test(sub.endpoint)) throw new Error('bad subscription');
  await env.DB.prepare(
    'INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at, device) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth',
  )
    .bind(sub.endpoint, userId, sub.keys.p256dh, sub.keys.auth, Date.now(), device.slice(0, 120))
    .run();
}

/**
 * Work out one account's alerts and send the new ones. Alerts already sent (same key) are skipped,
 * so running this every hour is safe.
 */
export async function runAlertsFor(env: PushEnv, userId: string, doc: any, now = new Date()): Promise<Alert[]> {
  const alerts = computeAlerts(doc, now);
  if (!alerts.length) return [];
  const fresh: Alert[] = [];
  for (const a of alerts) {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO alerts (user_id, dkey, kind, title, body, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(userId, a.key, a.kind, a.title, a.body, a.url, now.getTime())
      .run();
    if (r.meta.changes) {
      fresh.push(a);
      // Reaching 75% also covers 25% and 50%, so those never arrive late.
      for (const k of impliedKeys(a))
        await env.DB.prepare('INSERT OR IGNORE INTO alerts (user_id, dkey, kind, title, body, url, created_at, shown, read) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1)')
          .bind(userId, k, a.kind, a.title, a.body, a.url, now.getTime())
          .run();
    }
  }
  for (const a of fresh) await pushToUser(env, userId, { title: a.title, body: a.body, url: a.url, tag: a.key });
  return fresh;
}
