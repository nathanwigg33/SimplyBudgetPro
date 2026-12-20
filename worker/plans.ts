/**
 * Who gets what. Everything is decided here on the server so the app can't be talked into Pro.
 *
 *  - Until plans go live (app_config.plans_live = '1'), everyone has Pro.
 *  - The owner and "comp" accounts always have Pro.
 *  - After going live: a paid plan (later from Stripe) wins; otherwise a 7-day Pro trial that starts
 *    the first time the account is seen after launch; after that, "none" = view only.
 */
export type Level = 'pro' | 'basic' | 'none';
export interface Entitlement {
  level: Level;
  /** Why: plans not live yet, owner, comp, paid, trial, or expired. */
  reason: 'beta' | 'owner' | 'comp' | 'paid' | 'trial' | 'expired';
  trialEndsAt?: number;
  live: boolean;
  owner: boolean;
}

export const TRIAL_DAYS = 7;
const DEFAULT_OWNERS = ['nathanmwiggy@gmail.com'];

interface PlanEnv {
  DB: D1Database;
  /** Comma-separated owner emails (default: Nathan's). */
  OWNER_EMAILS?: string;
}

export interface PlanRow {
  id: string;
  email: string;
  plan: string | null;
  plan_until: number | null;
  trial_ends_at: number | null;
  comp: number | null;
}

export function isOwner(env: PlanEnv, email: string) {
  const list = (env.OWNER_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return (list.length ? list : DEFAULT_OWNERS).includes(email.toLowerCase());
}

export async function plansLive(env: PlanEnv) {
  const r = await env.DB.prepare("SELECT v FROM app_config WHERE k = 'plans_live'").first<{ v: string }>();
  return r?.v === '1';
}

/** Pure: what this account gets right now. `startTrial` is called when a trial needs to begin. */
export function decide(row: PlanRow, live: boolean, owner: boolean, now: number): Entitlement & { startTrial?: number } {
  const base = { live, owner };
  if (owner) return { ...base, level: 'pro', reason: 'owner' };
  if (!live) return { ...base, level: 'pro', reason: 'beta' };
  if (row.comp) return { ...base, level: 'pro', reason: 'comp' };
  if ((row.plan === 'pro' || row.plan === 'basic') && (!row.plan_until || row.plan_until > now)) return { ...base, level: row.plan, reason: 'paid' };
  if (!row.trial_ends_at) {
    const ends = now + TRIAL_DAYS * 86_400_000;
    return { ...base, level: 'pro', reason: 'trial', trialEndsAt: ends, startTrial: ends };
  }
  if (row.trial_ends_at > now) return { ...base, level: 'pro', reason: 'trial', trialEndsAt: row.trial_ends_at };
  return { ...base, level: 'none', reason: 'expired', trialEndsAt: row.trial_ends_at };
}

export async function entitlement(env: PlanEnv, userId: string, now = Date.now(), live?: boolean): Promise<Entitlement> {
  const row = await env.DB.prepare('SELECT id, email, plan, plan_until, trial_ends_at, comp FROM users WHERE id = ?').bind(userId).first<PlanRow>();
  if (!row) return { level: 'none', reason: 'expired', live: true, owner: false };
  const e = decide(row, live ?? (await plansLive(env)), isOwner(env, row.email), now);
  if (e.startTrial) {
    await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE id = ? AND trial_ends_at IS NULL').bind(e.startTrial, userId).run();
  }
  const { startTrial: _s, ...out } = e;
  return out;
}
