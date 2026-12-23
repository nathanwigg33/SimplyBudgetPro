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
  /** The paid plan, if there is one. */
  billing?: { plan: string; every: string; renews: number | null; canceled: boolean; issue: boolean; test: boolean };
  /** Had a paid plan that ended (so it isn't "your trial ended"). */
  ended?: boolean;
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
  plan_every?: string | null;
  plan_renews?: number | null;
  plan_cancel?: number | null;
  plan_issue?: number | null;
  stripe_sub?: string | null;
  stripe_live?: number | null;
  email_ok?: number | null;
}

export function isOwner(env: PlanEnv, email: string) {
  const list = (env.OWNER_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return (list.length ? list : DEFAULT_OWNERS).includes(email.toLowerCase());
}

/** The owner, or one of their practice accounts (you+anything@gmail.com). */
export function isOwnerTest(env: PlanEnv, email: string) {
  return isOwner(env, email) || isOwner(env, email.replace(/\+[^@]*@/, '@'));
}

/** Have plans started for this account? The owner's practice accounts act as if they have, so everything can be tried first. */
export const liveFor = (env: PlanEnv, email: string, live: boolean) => live || (isOwnerTest(env, email) && !isOwner(env, email));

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
  // Picked a plan during the trial: the trial (with everything unlocked) finishes first.
  if (row.plan && row.stripe_sub && row.trial_ends_at && row.trial_ends_at > now) return { ...base, level: 'pro', reason: 'trial', trialEndsAt: row.trial_ends_at };
  if ((row.plan === 'pro' || row.plan === 'basic') && (!row.plan_until || row.plan_until > now)) return { ...base, level: row.plan, reason: 'paid' };
  if (!row.trial_ends_at) {
    const ends = now + TRIAL_DAYS * 86_400_000;
    return { ...base, level: 'pro', reason: 'trial', trialEndsAt: ends, startTrial: ends };
  }
  if (row.trial_ends_at > now) return { ...base, level: 'pro', reason: 'trial', trialEndsAt: row.trial_ends_at };
  return { ...base, level: 'none', reason: 'expired', trialEndsAt: row.trial_ends_at };
}

export async function entitlement(env: PlanEnv, userId: string, now = Date.now(), live?: boolean): Promise<Entitlement> {
  const row = await env.DB.prepare('SELECT id, email, plan, plan_until, trial_ends_at, comp, plan_every, plan_renews, plan_cancel, plan_issue, stripe_sub, stripe_live FROM users WHERE id = ?').bind(userId).first<PlanRow>();
  if (!row) return { level: 'none', reason: 'expired', live: true, owner: false };
  const e = decide(row, liveFor(env, row.email, live ?? (await plansLive(env))), isOwner(env, row.email), now);
  if (e.startTrial) {
    await env.DB.prepare('UPDATE users SET trial_ends_at = ? WHERE id = ? AND trial_ends_at IS NULL').bind(e.startTrial, userId).run();
  }
  const { startTrial: _s, ...out } = e;
  const paying = !!row.plan && (!row.plan_until || row.plan_until > now);
  if (paying && row.stripe_sub)
    out.billing = { plan: row.plan!, every: row.plan_every ?? 'month', renews: row.plan_renews ?? null, canceled: !!row.plan_cancel, issue: !!row.plan_issue, test: !row.stripe_live };
  if (!paying && row.stripe_sub) out.ended = true;
  return out;
}
