/**
 * The hourly check: works out everyone's reminders and alerts with a handful of database calls,
 * however many accounts there are (the Free plan allows 50 per run).
 */
import { computeAlerts, impliedKeys, localNow, NOTIFY_DEFAULTS, WAKING, type Alert } from '../src/lib/alerts';
import type { NotifyPrefs } from '../src/lib/types';
import { decide, isOwner, liveFor, type PlanRow, plansLive } from './plans';
import { sendPushes } from './push';

interface HourlyEnv {
  DB: D1Database;
  OWNER_EMAILS?: string;
}

/** Budgets opened, or rows written, per database call (keeps each call well under D1's size limit). */
const BUDGETS = 50;
const ROWS = 400;
const HOUR = 3_600_000;

/** The reminder settings kept next to a budget. */
export const notifyOf = (doc: any): NotifyPrefs => ({ ...NOTIFY_DEFAULTS, ...(doc?.notify ?? {}) });

/** Could this account have something new right now? If not, its budget isn't even opened. */
export function worthChecking(p: NotifyPrefs, hour: number, updatedAt: number, now: number) {
  if (!p.bills && !p.budget && !p.logs && !p.goals) return false; // all reminders off
  if (hour === p.hour && (p.bills || p.logs || p.goals)) return true; // their daily round-up
  if (!p.budget && !p.goals) return false;
  if (hour < WAKING.from || hour > WAKING.to) return false; // asleep
  if (hour === WAKING.from) return true; // first check of the day: anything from overnight, or a new month
  return updatedAt > now - 2 * HOUR; // the rest of the day, only if they changed something
}

function chunks<T>(list: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}

export async function runHourly(env: HourlyEnv, read: (data: ArrayBuffer | number[]) => Promise<string>, now = new Date()) {
  const t = now.getTime();
  const live = await plansLive(env);
  const people = (
    await env.DB.prepare(
      'SELECT u.id, u.email, u.plan, u.plan_until, u.trial_ends_at, u.comp, d.notify, d.updated_at FROM user_data d JOIN users u ON u.id = d.user_id',
    ).all<PlanRow & { notify: string | null; updated_at: number }>()
  ).results;

  // Who has Pro (reminders are a Pro feature) and could have something new this hour.
  const trials: string[] = [];
  let trialEnds = 0;
  const hours = new Map<string, number>(); // time zone → hour there now
  const due: string[] = [];
  for (const u of people) {
    const e = decide(u, liveFor(env, u.email, live), isOwner(env, u.email), t);
    if (e.startTrial) {
      trials.push(u.id);
      trialEnds = e.startTrial;
    }
    if (e.level !== 'pro') continue;
    let p: NotifyPrefs | undefined;
    try {
      p = u.notify ? { ...NOTIFY_DEFAULTS, ...JSON.parse(u.notify) } : undefined;
    } catch {
      // unreadable: check it the long way
    }
    if (p) {
      if (!hours.has(p.tz)) hours.set(p.tz, localNow(now, p.tz).hour);
      if (!worthChecking(p, hours.get(p.tz)!, u.updated_at, t)) continue;
    }
    due.push(u.id);
  }
  if (trials.length)
    await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE trial_ends_at IS NULL AND id IN (SELECT value FROM json_each(?))').bind(trialEnds, JSON.stringify(trials)).run();

  // Open those budgets and work out their alerts.
  const missing = new Set(people.filter((u) => !u.notify).map((u) => u.id));
  const copied: [string, string][] = [];
  const found: { user: string; a: Alert }[] = [];
  for (const ids of chunks(due, BUDGETS)) {
    const rows = await env.DB.prepare('SELECT user_id, data FROM user_data WHERE user_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all<{ user_id: string; data: ArrayBuffer | number[] }>();
    for (const r of rows.results) {
      try {
        const doc = JSON.parse(await read(r.data));
        if (missing.has(r.user_id)) copied.push([r.user_id, JSON.stringify(notifyOf(doc))]);
        for (const a of computeAlerts(doc, now)) found.push({ user: r.user_id, a });
      } catch (e) {
        console.warn('alerts failed for an account', String(e));
      }
    }
  }
  // Budgets saved before settings were copied out: copy them once (a newer save wins).
  if (copied.length)
    await env.DB.prepare("UPDATE user_data SET notify = (SELECT json_extract(value, '$[1]') FROM json_each(?1) WHERE json_extract(value, '$[0]') = user_id) WHERE notify IS NULL AND user_id IN (SELECT json_extract(value, '$[0]') FROM json_each(?1))")
      .bind(JSON.stringify(copied))
      .run();

  // Save them all. Ones already sent (same key) are skipped, and only the new ones come back.
  const add = async (list: { user: string; key: string; a: Alert }[], quiet: boolean) => {
    const fresh = new Set<string>();
    for (const part of chunks(list, ROWS)) {
      const res = await env.DB.prepare(
        `INSERT OR IGNORE INTO alerts (user_id, dkey, kind, title, body, url, created_at, shown, read)
         SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]'), json_extract(value, '$[4]'), json_extract(value, '$[5]'), ?1, ?2, ?3
         FROM json_each(?4) WHERE true RETURNING user_id, dkey`,
      )
        .bind(t, quiet ? 0 : 1, quiet ? 1 : 0, JSON.stringify(part.map(({ user, key, a }) => [user, key, a.kind, a.title, a.body, a.url])))
        .all<{ user_id: string; dkey: string }>();
      for (const r of res.results) fresh.add(`${r.user_id} ${r.dkey}`);
    }
    return fresh;
  };
  const isNew = await add(found.map(({ user, a }) => ({ user, key: a.key, a })), false);
  const fresh = found.filter(({ user, a }) => isNew.has(`${user} ${a.key}`));
  // Reaching 75% also covers 25% and 50%, so those never arrive late.
  await add(fresh.flatMap(({ user, a }) => impliedKeys(a).map((key) => ({ user, key, a }))), true);

  const push = await sendPushes(env, fresh.map(({ user, a }) => ({ user, msg: { title: a.title, body: a.body, url: a.url, tag: a.key } })));
  // Keep the bell to the last 60 days.
  await env.DB.prepare('DELETE FROM alerts WHERE created_at < ?').bind(t - 60 * 24 * HOUR).run();
  console.log(`alerts: ${fresh.length} new; opened ${due.length} of ${people.length} budgets; pushes sent ${push.sent}, failed ${push.failed}`);
  return { made: fresh.length, opened: due.length };
}
