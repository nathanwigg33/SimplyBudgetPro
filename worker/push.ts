/**
 * Push notifications: the signing key, saving each phone's subscription, and sending.
 */
import { buildPushPayload, type PushSubscription, type VapidKeys } from '@block65/webcrypto-web-push';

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
    return { subject: cfg.vapid_subject ?? origin ?? 'mailto:support@dovedollar.com', publicKey: cfg.vapid_public, privateKey: cfg.vapid_private };
  }
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  const pub = new Uint8Array([4, ...fromB64url(jwk.x!), ...fromB64url(jwk.y!)]);
  const publicKey = b64url(pub);
  // Two devices racing here: whichever writes first wins, and both read it back.
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_public', ?)").bind(publicKey),
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_private', ?)").bind(jwk.d!),
    env.DB.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid_subject', ?)").bind(origin ?? 'mailto:support@dovedollar.com'),
  ]);
  return vapidKeys(env, origin);
}

interface SubRow {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMsg {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/** Send notifications to every phone/browser on each account; forget ones that have gone away. */
export async function sendPushes(env: PushEnv, list: { user: string; msg: PushMsg }[]) {
  let sent = 0;
  let failed = 0;
  if (!list.length) return { sent, failed };
  const users = [...new Set(list.map((x) => x.user))];
  const subs = (await env.DB.prepare('SELECT user_id, endpoint, p256dh, auth FROM push_subs WHERE user_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(users)).all<SubRow>()).results;
  if (!subs.length) return { sent, failed };
  const vapid = await vapidKeys(env);
  const gone = new Set<string>();
  for (const { user, msg } of list)
    for (const s of subs) {
      if (s.user_id !== user || gone.has(s.endpoint)) continue;
      const sub: PushSubscription = { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        const payload = await buildPushPayload({ data: JSON.stringify(msg), options: { ttl: 60 * 60 * 12, urgency: 'normal', topic: msg.tag?.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined } }, sub, vapid);
        const res = await fetch(s.endpoint, payload as RequestInit);
        if (res.ok) sent++;
        else {
          failed++;
          // 404/410: that phone unsubscribed or the app was removed from it.
          if (res.status === 404 || res.status === 410) gone.add(s.endpoint);
          else console.warn('push failed', res.status, await res.text().catch(() => ''));
        }
      } catch (e) {
        failed++;
        console.warn('push error', String(e));
      }
    }
  if (gone.size) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint IN (SELECT value FROM json_each(?))').bind(JSON.stringify([...gone])).run();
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
