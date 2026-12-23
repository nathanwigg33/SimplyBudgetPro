/**
 * Dove Dollar server: email + password accounts and one synced budget per account, plus
 * reminders and push notifications (an hourly job works out each account's alerts).
 * Everything under /api/* lands here; every other path is the app itself (static files).
 */
import { BillingEnv, BillingError, billingState, catchUp, checkoutUrl, connectStripe, endSubscription, portalUrl, stripeWebhook } from './billing';
import { confirmEmail, MailEnv, resetEmail, sendMail } from './mail';
import { notifyOf, runHourly } from './hourly';
import { entitlement, isOwner } from './plans';
import { saveSubscription, sendPushes, vapidKeys } from './push';

interface AppEnv extends MailEnv, BillingEnv {
  DB: D1Database;
  ASSETS: Fetcher;
  /** The app's name in emails (default "Dove Dollar"). */
  APP_NAME?: string;
  /** Comma-separated emails that always have Pro and can preview the other plans. */
  OWNER_EMAILS?: string;
}

const SESSION_DAYS = 365;
const PBKDF2_ITERATIONS = 100_000; // the most Workers allows
const MAX_FAILED = 8; // failed sign-ins before a short lockout
const LOCK_MINUTES = 15;
const MAX_BODY = 8 * 1024 * 1024;
const RESET_MINUTES = 60; // how long a "forgot password" link works
const CONFIRM_DAYS = 7; // how long a "confirm your email" link works
const CONFIRMS_PER_HOUR = 3;
const SIGNUPS_PER_HOUR = 10; // new accounts from one internet connection
const SIGNUPS_PER_DAY = 30;
const RESETS_PER_HOUR = 3; // emails per account per hour, so nobody can flood an inbox

export default {
  async fetch(req: Request, env: AppEnv): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    if (req.method === 'OPTIONS') return cors(new Response(null, { status: 204 }));
    try {
      return cors(await route(req, env, url));
    } catch (e: any) {
      if (e instanceof HttpError || e instanceof BillingError) return cors(json({ error: e.message }, e.status));
      console.error(e);
      return cors(json({ error: 'Something went wrong on our end. Please try again.' }, 500));
    }
  },

  /** Every hour: each account's reminders (at their chosen hour) and alerts (while they're awake). */
  async scheduled(_ev: ScheduledController, env: AppEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runHourly(env, gunzip));
  },
};

async function route(req: Request, env: AppEnv, url: URL): Promise<Response> {
  const p = url.pathname;
  const m = req.method;
  if (p === '/api/signup' && m === 'POST') return signup(req, env, url);
  if (p === '/api/login' && m === 'POST') return login(req, env);
  if (p === '/api/logout' && m === 'POST') return logout(req, env);
  if (p === '/api/me' && m === 'GET') return me(req, env);
  if (p === '/api/data' && m === 'GET') return getData(req, env, url);
  if (p === '/api/data' && m === 'PUT') return putData(req, env);
  if (p === '/api/password' && m === 'POST') return changePassword(req, env);
  // Setup check: can the server send email? (Says yes/no only; never shows the key.)
  if (p === '/api/health' && m === 'GET') return json({ ok: true, email: !!env.RESEND_API_KEY });
  if (p === '/api/forgot' && m === 'POST') return forgotPassword(req, env, url);
  if (p === '/api/reset' && m === 'POST') return resetPassword(req, env);
  if (p === '/api/account' && m === 'DELETE') return deleteAccount(req, env);
  if (p === '/api/email/confirm' && m === 'GET') return confirmLink(env, url);
  if (p === '/api/email/resend' && m === 'POST') return resendConfirm(req, env, url);
  if (p === '/api/email/change' && m === 'POST') return changeEmail(req, env, url);
  // Paid plans
  if (p === '/api/stripe/webhook' && m === 'POST') return stripeWebhook(req, env);
  if (p === '/api/billing/checkout' && m === 'POST') {
    const u = await auth(req, env);
    const { plan, every } = await body<{ plan: string; every: string }>(req);
    return json({ url: await checkoutUrl(env, u.id, plan, every, url.origin) });
  }
  if (p === '/api/billing/portal' && m === 'POST') return json({ url: await portalUrl(env, (await auth(req, env)).id, url.origin) });
  if (p === '/api/billing/refresh' && m === 'POST') {
    const u = await auth(req, env);
    await catchUp(env, u.id, (await body<{ session?: string }>(req)).session);
    return json(await account(env, u));
  }
  if (p === '/api/billing/connect' && m === 'POST') {
    const u = await auth(req, env);
    if (!isOwner(env, u.email)) throw new HttpError(404, 'Not found');
    return json(await connectStripe(env, url.origin));
  }
  // Notifications
  if (p === '/api/push/key' && m === 'GET') return json({ publicKey: (await vapidKeys(env, url.origin)).publicKey });
  if (p === '/api/push/subscribe' && m === 'POST') return pushSubscribe(req, env);
  if (p === '/api/push/unsubscribe' && m === 'POST') return pushUnsubscribe(req, env);
  if (p === '/api/push/test' && m === 'POST') return pushTest(req, env);
  if (p === '/api/alerts' && m === 'GET') return listAlerts(req, env);
  if (p === '/api/alerts/read' && m === 'POST') return readAlerts(req, env);
  if (p === '/api/alerts/clear' && m === 'POST') return clearAlerts(req, env);
  throw new HttpError(404, 'Not found');
}

// ---------- accounts ----------

async function signup(req: Request, env: AppEnv, url: URL) {
  const { email, password } = await body<{ email: string; password: string }>(req);
  const e = normEmail(email);
  checkPassword(password);
  const exists = await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(e).first();
  if (exists) throw new HttpError(409, 'There’s already an account with that email. Try signing in.');
  await limitSignups(req, env);
  const salt = randomB64(16);
  const id = randomB64(12);
  const hash = await hashPassword(password, salt);
  await env.DB.prepare('INSERT INTO users (id, email, pass_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, e, hash, salt, Date.now()).run();
  await sendConfirm(env, id, e, url).catch((err) => console.warn('confirm email failed', String(err)));
  const token = await newSession(env, id, req);
  return json({ token, email: e });
}

/** Stops one connection from making piles of accounts. Only a scrambled address is kept, for a day. */
async function limitSignups(req: Request, env: AppEnv) {
  const ip = req.headers.get('cf-connecting-ip') ?? '';
  if (!ip || ip === '127.0.0.1' || ip === '::1') return; // testing on a computer
  // One home gets a whole block of the newer long addresses, so those count by block.
  const h = await sha256(`signup:${ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip}`);
  const now = Date.now();
  await env.DB.prepare('DELETE FROM signups WHERE created_at < ?').bind(now - 86_400_000).run();
  const n = await env.DB.prepare('SELECT COUNT(*) AS day, SUM(created_at > ?) AS hour FROM signups WHERE ip_hash = ?').bind(now - 3_600_000, h).first<{ day: number; hour: number | null }>();
  if ((n?.hour ?? 0) >= SIGNUPS_PER_HOUR || (n?.day ?? 0) >= SIGNUPS_PER_DAY) throw new HttpError(429, 'Too many new accounts from this internet connection. Please try again later.');
  await env.DB.prepare('INSERT INTO signups (ip_hash, created_at) VALUES (?, ?)').bind(h, now).run();
}

// ---------- confirming an email ----------

/** Emails a link that proves the address is theirs, so "Forgot password" will reach them. */
async function sendConfirm(env: AppEnv, userId: string, email: string, url: URL) {
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM email_checks WHERE user_id = ? AND created_at > ?').bind(userId, now - 3_600_000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= CONFIRMS_PER_HOUR) throw new HttpError(429, 'We’ve sent a few already. Check your spam folder, or try again in an hour.');
  const token = randomB64(32);
  await env.DB.prepare('INSERT INTO email_checks (token_hash, user_id, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, email, now, now + CONFIRM_DAYS * 86_400_000)
    .run();
  return sendMail(env, { to: email, ...confirmEmail(`${url.origin}/api/email/confirm?token=${encodeURIComponent(token)}`, env.APP_NAME || 'Dove Dollar') });
}

async function confirmLink(env: AppEnv, url: URL) {
  const th = await sha256(url.searchParams.get('token') ?? '');
  const c = await env.DB.prepare('SELECT user_id, email, expires_at FROM email_checks WHERE token_hash = ?').bind(th).first<{ user_id: string; email: string; expires_at: number }>();
  let ok = false;
  if (c && c.expires_at > Date.now()) {
    // Only for the address it was sent to, in case it was changed since. Opening it twice is fine.
    ok = (await env.DB.prepare('UPDATE users SET email_ok = 1 WHERE id = ? AND email = ?').bind(c.user_id, c.email).run()).meta.changes > 0;
  }
  const [emoji, title, text] = ok
    ? ['✅', 'Email confirmed', 'You’re all set. If you ever forget your password, we can get you back in.']
    : ['⏰', 'This link doesn’t work anymore', 'Open Dove Dollar and tap “Confirm your email” to get a new one.'];
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} · Dove Dollar</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F4F5FA;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#14152B"><main style="text-align:center;padding:28px;max-width:360px"><div style="font-size:46px">${emoji}</div><h1 style="font-size:24px;margin:12px 0 8px">${title}</h1><p style="font-size:16px;line-height:23px;color:#6B6F86;margin:0 0 24px">${text}</p><a href="/" style="display:inline-block;background:#5B4CF0;color:#fff;text-decoration:none;font-weight:700;padding:15px 30px;border-radius:16px">Open Dove Dollar</a></main></body></html>`,
    { status: ok ? 200 : 410, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } },
  );
}

async function resendConfirm(req: Request, env: AppEnv, url: URL) {
  const u = await auth(req, env);
  const row = await env.DB.prepare('SELECT email_ok FROM users WHERE id = ?').bind(u.id).first<{ email_ok: number }>();
  if (!row?.email_ok) await sendConfirm(env, u.id, u.email, url);
  return json({ ok: true, emailOk: !!row?.email_ok });
}

/** Fixing a mistyped address. Only until it's confirmed, and only with the password. */
async function changeEmail(req: Request, env: AppEnv, url: URL) {
  const u = await auth(req, env);
  const { email, password } = await body<{ email: string; password: string }>(req);
  const e = normEmail(email);
  const row = await env.DB.prepare('SELECT pass_hash, salt, email_ok FROM users WHERE id = ?').bind(u.id).first<{ pass_hash: string; salt: string; email_ok: number }>();
  if (!row || !safeEqual(await hashPassword(String(password ?? ''), row.salt), row.pass_hash)) throw new HttpError(401, 'That password isn’t right.');
  if (row.email_ok) throw new HttpError(400, 'Your email is already confirmed. Contact support if you need to change it.');
  if (e !== u.email) {
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(e).first()) throw new HttpError(409, 'There’s already an account with that email.');
    await env.DB.prepare('UPDATE users SET email = ? WHERE id = ?').bind(e, u.id).run();
  }
  await sendConfirm(env, u.id, e, url);
  return json({ ok: true, email: e });
}

async function login(req: Request, env: AppEnv) {
  const { email, password } = await body<{ email: string; password: string }>(req);
  const e = normEmail(email);
  const u = await env.DB.prepare('SELECT id, pass_hash, salt, failed_logins, locked_until FROM users WHERE email = ?')
    .bind(e)
    .first<{ id: string; pass_hash: string; salt: string; failed_logins: number; locked_until: number }>();
  const wrong = new HttpError(401, 'That email and password don’t match.');
  if (!u) {
    await hashPassword(String(password ?? ''), 'timing-pad'); // keep timing similar for unknown emails
    throw wrong;
  }
  if (u.locked_until > Date.now()) throw new HttpError(429, `Too many tries. Wait ${LOCK_MINUTES} minutes and try again.`);
  const ok = safeEqual(await hashPassword(String(password ?? ''), u.salt), u.pass_hash);
  if (!ok) {
    const n = u.failed_logins + 1;
    const lock = n >= MAX_FAILED ? Date.now() + LOCK_MINUTES * 60_000 : 0;
    await env.DB.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').bind(lock ? 0 : n, lock, u.id).run();
    throw wrong;
  }
  await env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = 0 WHERE id = ?').bind(u.id).run();
  const token = await newSession(env, u.id, req);
  return json({ token, email: e });
}

async function logout(req: Request, env: AppEnv) {
  const t = bearer(req);
  if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
  return json({ ok: true });
}

async function me(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  return json(await account(env, u));
}

/** Everything the app shows about the account: email, plan, and whether they can buy one. */
async function account(env: AppEnv, u: { id: string; email: string }) {
  const row = await env.DB.prepare('SELECT email_ok, stripe_sub, plan, plan_renews FROM users WHERE id = ?').bind(u.id).first<{ email_ok: number; stripe_sub: string | null; plan: string | null; plan_renews: number | null }>();
  // Past its renewal date with no word from Stripe: ask.
  if (row?.stripe_sub && row.plan && row.plan_renews && row.plan_renews < Date.now()) await catchUp(env, u.id);
  return { email: u.email, emailOk: !!row?.email_ok, plan: { ...(await entitlement(env, u.id)), ...(await billingState(env, u.email)) } };
}

async function changePassword(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const { current, next } = await body<{ current: string; next: string }>(req);
  const row = await env.DB.prepare('SELECT pass_hash, salt FROM users WHERE id = ?').bind(u.id).first<{ pass_hash: string; salt: string }>();
  if (!row || !safeEqual(await hashPassword(String(current ?? ''), row.salt), row.pass_hash)) throw new HttpError(401, 'Your current password isn’t right.');
  checkPassword(next);
  const salt = randomB64(16);
  await env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?').bind(await hashPassword(next, salt), salt, u.id).run();
  // Sign out every other device.
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(u.id, u.tokenHash).run();
  return json({ ok: true });
}

// ---------- forgot password ----------

/**
 * Emails a one-time link to choose a new password. Always answers the same way, so nobody can
 * use it to find out which emails have accounts.
 */
async function forgotPassword(req: Request, env: AppEnv, url: URL) {
  const { email } = await body<{ email: string }>(req);
  const e = normEmail(email);
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(e).first<{ id: string }>();
  if (u) {
    const now = Date.now();
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ? AND created_at > ?').bind(u.id, now - 3_600_000).first<{ n: number }>();
    if ((recent?.n ?? 0) < RESETS_PER_HOUR) {
      const token = randomB64(32);
      await env.DB.prepare('INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .bind(await sha256(token), u.id, now, now + RESET_MINUTES * 60_000)
        .run();
      // The link opens the app on the same site the request came from.
      const link = `${url.origin}/reset?token=${encodeURIComponent(token)}`;
      const mail = resetEmail(link, env.APP_NAME || 'Dove Dollar');
      await sendMail(env, { to: e, ...mail });
    }
    // Old links are no use to anyone.
    await env.DB.prepare('DELETE FROM password_resets WHERE expires_at < ?').bind(now - 86_400_000).run();
  } else {
    await sha256(e); // similar timing either way
  }
  return json({ ok: true });
}

/** Sets a new password from an emailed link, signs out every device, and signs this one in. */
async function resetPassword(req: Request, env: AppEnv) {
  const { token, password } = await body<{ token: string; password: string }>(req);
  const bad = new HttpError(400, 'This reset link has expired or was already used. Ask for a new one.');
  if (!token || typeof token !== 'string' || token.length > 200) throw bad;
  const th = await sha256(token);
  const r = await env.DB.prepare('SELECT r.user_id, r.expires_at, r.used_at, u.email FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ?')
    .bind(th)
    .first<{ user_id: string; expires_at: number; used_at: number | null; email: string }>();
  if (!r || r.used_at || r.expires_at < Date.now()) throw bad;
  checkPassword(password);
  const salt = randomB64(16);
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET pass_hash = ?, salt = ?, failed_logins = 0, locked_until = 0, email_ok = 1 WHERE id = ?').bind(await hashPassword(password, salt), salt, r.user_id),
    // This link, and any other unused ones, stop working.
    env.DB.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').bind(now, r.user_id),
    // Whoever might have had the old password is signed out everywhere.
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(r.user_id),
  ]);
  const session = await newSession(env, r.user_id, req);
  return json({ token: session, email: r.email });
}

async function deleteAccount(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const { password } = await body<{ password: string }>(req);
  const row = await env.DB.prepare('SELECT pass_hash, salt FROM users WHERE id = ?').bind(u.id).first<{ pass_hash: string; salt: string }>();
  if (!row || !safeEqual(await hashPassword(String(password ?? ''), row.salt), row.pass_hash)) throw new HttpError(401, 'That password isn’t right.');
  await endSubscription(env, u.id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_checks WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM user_data WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM push_subs WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM alerts WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(u.id),
  ]);
  return json({ ok: true });
}

// ---------- notifications ----------

async function pushSubscribe(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const { subscription } = await body<{ subscription: any }>(req);
  try {
    await saveSubscription(env, u.id, subscription, req.headers.get('user-agent') ?? '');
  } catch {
    throw new HttpError(400, 'That notification setup didn’t look right. Try turning notifications on again.');
  }
  return json({ ok: true });
}

async function pushUnsubscribe(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const { endpoint } = await body<{ endpoint: string }>(req);
  await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(String(endpoint ?? ''), u.id).run();
  return json({ ok: true });
}

async function pushTest(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const r = await sendPushes(env, [{ user: u.id, msg: { title: 'Notifications are on 🎉', body: 'You’ll get reminders and alerts from Dove Dollar here.', url: '/', tag: 'test' } }]);
  return json(r);
}

const AUTO_CLEAR_DAYS = 3;

async function listAlerts(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  // Seen alerts clear themselves after a few days; cleared ones stay hidden (and are never re-sent).
  const rows = await env.DB.prepare(
    'SELECT dkey, kind, title, body, url, created_at, read FROM alerts WHERE user_id = ? AND shown = 1 AND created_at > ? AND (read = 0 OR read_at IS NULL OR read_at > ?) ORDER BY created_at DESC LIMIT 100',
  )
    .bind(u.id, Date.now() - 30 * 86400000, Date.now() - AUTO_CLEAR_DAYS * 86400000)
    .all();
  return json({ alerts: rows.results });
}

async function readAlerts(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  await env.DB.prepare('UPDATE alerts SET read = 1, read_at = ? WHERE user_id = ? AND read = 0').bind(Date.now(), u.id).run();
  return json({ ok: true });
}

/** Clear one alert ({ key }) or all of them ({ all: true }). Hidden, not deleted, so the hourly check can't bring it back. */
async function clearAlerts(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  const { key, all } = await body<{ key?: string; all?: boolean }>(req);
  if (all) await env.DB.prepare('UPDATE alerts SET shown = 0, read = 1 WHERE user_id = ? AND shown = 1').bind(u.id).run();
  else if (typeof key === 'string') await env.DB.prepare('UPDATE alerts SET shown = 0, read = 1 WHERE user_id = ? AND dkey = ?').bind(u.id, key).run();
  else throw new HttpError(400, 'Nothing to clear.');
  return json({ ok: true });
}

// ---------- synced data ----------

async function getData(req: Request, env: AppEnv, url: URL) {
  const u = await auth(req, env);
  const row = await env.DB.prepare('SELECT data, rev, updated_at FROM user_data WHERE user_id = ?')
    .bind(u.id)
    .first<{ data: ArrayBuffer | number[]; rev: number; updated_at: number }>();
  if (!row) return json({ data: null, rev: 0 });
  // Cheap check: the app asks "anything newer than rev N?" every so often.
  const since = Number(url.searchParams.get('since') ?? -1);
  if (since === row.rev) return json({ unchanged: true, rev: row.rev });
  return json({ data: JSON.parse(await gunzip(row.data)), rev: row.rev, updatedAt: row.updated_at });
}

async function putData(req: Request, env: AppEnv) {
  const u = await auth(req, env);
  // After a trial ends without a plan, the budget is view only.
  if ((await entitlement(env, u.id)).level === 'none') throw new HttpError(402, 'Your free trial has ended. Choose a plan to keep making changes.');
  const { data, baseRev } = await body<{ data: unknown; baseRev: number }>(req);
  if (!data || typeof data !== 'object') throw new HttpError(400, 'Missing data.');
  const blob = await gzip(JSON.stringify(data));
  if (blob.byteLength > 1_900_000) throw new HttpError(413, 'Your budget is too large to save. Please contact support.');
  const notify = JSON.stringify(notifyOf(data)); // kept beside the budget for the hourly check
  const now = Date.now();
  const base = Number(baseRev ?? 0);
  // Save only if nobody else saved since this device last synced; otherwise hand back the newer copy to merge.
  const res =
    base === 0
      ? await env.DB.prepare('INSERT INTO user_data (user_id, data, rev, updated_at, notify) VALUES (?, ?, 1, ?, ?) ON CONFLICT(user_id) DO NOTHING')
          .bind(u.id, blob, now, notify)
          .run()
      : await env.DB.prepare('UPDATE user_data SET data = ?, rev = rev + 1, updated_at = ?, notify = ? WHERE user_id = ? AND rev = ?').bind(blob, now, notify, u.id, base).run();
  if (res.meta.changes === 1) return json({ rev: base + 1, updatedAt: now });
  const row = await env.DB.prepare('SELECT data, rev FROM user_data WHERE user_id = ?').bind(u.id).first<{ data: ArrayBuffer | number[]; rev: number }>();
  if (!row) throw new HttpError(409, 'Please try again.');
  return json({ conflict: true, data: JSON.parse(await gunzip(row.data)), rev: row.rev }, 409);
}

// ---------- helpers ----------

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** The App Store build will call this API from the phone app, not the website, so allow that. */
function cors(res: Response) {
  const h = new Headers(res.headers);
  h.set('access-control-allow-origin', '*');
  h.set('access-control-allow-headers', 'authorization, content-type');
  h.set('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
  return new Response(res.body, { status: res.status, headers: h });
}

async function body<T>(req: Request): Promise<T> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_BODY) throw new HttpError(413, 'That’s too much data to send at once.');
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, 'Bad request.');
  }
}

function normEmail(email: unknown) {
  const e = String(email ?? '').trim().toLowerCase();
  if (e.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new HttpError(400, 'Enter a valid email address.');
  return e;
}

function checkPassword(pw: unknown) {
  const s = String(pw ?? '');
  if (s.length < 8) throw new HttpError(400, 'Use at least 8 characters for your password.');
  if (s.length > 200) throw new HttpError(400, 'That password is too long.');
}

function bearer(req: Request) {
  const h = req.headers.get('authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

async function auth(req: Request, env: AppEnv) {
  const t = bearer(req);
  if (!t) throw new HttpError(401, 'Please sign in.');
  const tokenHash = await sha256(t);
  const row = await env.DB.prepare(
    'SELECT u.id, u.email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
  )
    .bind(tokenHash)
    .first<{ id: string; email: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) throw new HttpError(401, 'You’ve been signed out. Please sign in again.');
  return { id: row.id, email: row.email, tokenHash };
}

async function newSession(env: AppEnv, userId: string, req: Request) {
  const token = randomB64(32);
  const now = Date.now();
  const device = (req.headers.get('user-agent') ?? '').slice(0, 200);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, device) VALUES (?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, now, now + SESSION_DAYS * 86_400_000, device)
    .run();
  // Tidy up expired sessions now and then.
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(userId, now).run();
  return token;
}

const enc = new TextEncoder();

function b64(bytes: ArrayBuffer | Uint8Array) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const c of a) s += String.fromCharCode(c);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomB64(n: number) {
  return b64(crypto.getRandomValues(new Uint8Array(n)));
}

async function sha256(s: string) {
  return b64(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}

async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: PBKDF2_ITERATIONS }, key, 256);
  return b64(bits);
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function gzip(s: string) {
  const stream = new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function gunzip(data: ArrayBuffer | number[]) {
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
