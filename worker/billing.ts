/**
 * Paid plans through Stripe (Managed Payments: Stripe is the seller of record and handles sales tax).
 *
 *  - "Connect Stripe" (owner only) sets everything up in the Stripe account the key belongs to:
 *    the plans and prices, the manage/cancel page, and the messages Stripe sends back.
 *  - Paying happens on Stripe's page. Cards never touch this server.
 *  - Whenever something changes, Stripe is asked for the subscription as it is now, and that is
 *    what's saved. Messages arriving late, twice or out of order can't leave the wrong plan.
 *  - With a test key, only the owner (and their +tag test accounts) can buy.
 */
import { type Every, type PlanName, PRICES } from '../src/lib/prices';
import { isOwner, isOwnerTest, plansLive } from './plans';

export interface BillingEnv {
  DB: D1Database;
  OWNER_EMAILS?: string;
  /** Set in Cloudflare as a secret. sk_test_… = practice, sk_live_… = real money. */
  STRIPE_SECRET_KEY?: string;
  /** Only for automated tests. */
  STRIPE_API?: string;
}

export class BillingError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const VERSION = '2025-03-31.basil';
const APP_URL = 'https://app.dovedollar.com';
const HOOK_PATH = '/api/stripe/webhook';
const HOOK_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'];
const PRODUCT: Record<PlanName, string> = { basic: 'dovedollar_basic', pro: 'dovedollar_pro' };
const PRODUCT_INFO: Record<PlanName, { name: string; description: string }> = {
  basic: { name: 'Dove Dollar Basic', description: 'Monthly budgeting on your computer and phone.' },
  pro: { name: 'Dove Dollar Pro', description: 'Budgeting plus bills, goals, debt payoff, net worth and reminders.' },
};
const TAX_CODE = 'txcd_10103000'; // Software as a service, personal use
const DAY = 86_400_000;

interface Config {
  /** Which version of the manage page is set up (see PORTAL_V). */
  portalV?: number;
  prices: Record<string, string>; // "pro_year" → price id
  portal: string;
  hook?: { id: string; secret: string; url: string };
}

const isLive = (env: BillingEnv) => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? '');
const cfgKey = (env: BillingEnv) => (isLive(env) ? 'stripe_live' : 'stripe_test');

async function config(env: BillingEnv): Promise<Config | null> {
  if (!env.STRIPE_SECRET_KEY) return null;
  const r = await env.DB.prepare('SELECT v FROM app_config WHERE k = ?').bind(cfgKey(env)).first<{ v: string }>();
  return r ? JSON.parse(r.v) : null;
}

/** What the plans screen needs to know: can this person buy, and (owner) is Stripe connected? */
export async function billingState(env: BillingEnv, email: string) {
  const cfg = await config(env);
  const owner = isOwner(env, email);
  return {
    canBuy: !!cfg && (isOwnerTest(env, email) || (isLive(env) && (await plansLive(env)))),
    ...(owner ? { stripe: !env.STRIPE_SECRET_KEY ? ('no-key' as const) : !cfg ? ('not-connected' as const) : isLive(env) ? ('live' as const) : ('test' as const) } : {}),
  };
}

// ---------- talking to Stripe ----------

function form(params: Record<string, unknown>, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') form(v as Record<string, unknown>, key, out); // lists use their index as the key
    else out.append(key, String(v));
  }
  return out;
}

class StripeError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function stripe<T = any>(env: BillingEnv, method: 'GET' | 'POST' | 'DELETE', path: string, params: Record<string, unknown> = {}, version = VERSION): Promise<T> {
  const q = form(params).toString();
  const r = await fetch(`${env.STRIPE_API || 'https://api.stripe.com'}/v1${path}${method === 'GET' && q ? `?${q}` : ''}`, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'stripe-version': version, 'content-type': 'application/x-www-form-urlencoded' },
    body: method === 'POST' ? q : undefined,
  });
  const data: any = await r.json().catch(() => null);
  if (!r.ok) {
    console.error('stripe', method, path, r.status, data?.error?.code ?? '', data?.error?.message ?? '');
    throw new StripeError(r.status, data?.error?.message ?? `Stripe answered ${r.status}`);
  }
  return data as T;
}

const missing = (e: unknown) => e instanceof StripeError && e.status === 404;

// ---------- one-time setup ----------

const PORTAL_V = 2; // raise this after changing the manage page below, and it updates itself
const PORTAL_API = '2026-12-16.endive'; // the version its newer options are documented for

/** The page to switch, cancel, change the card or see receipts. */
const portalParams = (prices: Record<string, string>) => ({
  business_profile: { headline: 'Manage your Dove Dollar plan', privacy_policy_url: 'https://dovedollar.com/privacy', terms_of_service_url: 'https://dovedollar.com/terms' },
  default_return_url: `${APP_URL}/plans`,
  features: {
    payment_method_update: { enabled: true },
    invoice_history: { enabled: true },
    subscription_cancel: { enabled: true, mode: 'at_period_end' },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ['price'],
      proration_behavior: 'always_invoice', // moving up: pay the difference now
      products: (['basic', 'pro'] as const).map((p) => ({ product: PRODUCT[p], prices: [prices[`${p}_month`], prices[`${p}_year`]] })),
      // Moving down keeps what was already paid for until it runs out.
      schedule_at_period_end: { conditions: [{ type: 'decreasing_item_amount' }, { type: 'shortening_interval' }] },
      // Switching during the free trial doesn't end the trial early.
      trial_update_behavior: 'continue_trial',
    },
  },
});

/** Creates (or brings up to date) everything the app needs in Stripe. Safe to run again any time. */
export async function connectStripe(env: BillingEnv, origin: string) {
  if (!env.STRIPE_SECRET_KEY) throw new BillingError(400, 'Add your Stripe key in Cloudflare first (named STRIPE_SECRET_KEY), then try again.');
  try {
    const before = await config(env);
    const prices: Record<string, string> = {};
    for (const plan of ['basic', 'pro'] as const) {
      const info = { ...PRODUCT_INFO[plan], tax_code: TAX_CODE, active: true };
      await stripe(env, 'POST', `/products/${PRODUCT[plan]}`, info).catch((e) => {
        if (missing(e)) return stripe(env, 'POST', '/products', { id: PRODUCT[plan], ...info });
        throw e;
      });
      for (const every of ['month', 'year'] as const) {
        const key = `${plan}_${every}`;
        const cents = Math.round(PRICES[plan][every] * 100);
        const lookup = `dovedollar_${key}`;
        const had = (await stripe(env, 'GET', '/prices', { lookup_keys: [lookup], active: true, limit: 1 })).data[0];
        const same = had && had.unit_amount === cents && had.currency === 'usd' && had.recurring?.interval === every && had.product === PRODUCT[plan];
        // A changed price becomes a new one; people already paying keep theirs.
        prices[key] = same
          ? had.id
          : (await stripe(env, 'POST', '/prices', { product: PRODUCT[plan], unit_amount: cents, currency: 'usd', recurring: { interval: every }, tax_behavior: 'exclusive', lookup_key: lookup, transfer_lookup_key: true })).id;
      }
    }

    const portal = portalParams(prices);
    let portalId = before?.portal;
    if (portalId)
      await stripe(env, 'POST', `/billing_portal/configurations/${portalId}`, portal, PORTAL_API).catch((e) => {
        if (!missing(e)) throw e;
        portalId = undefined; // a different Stripe account than last time
      });
    portalId ??= (await stripe(env, 'POST', '/billing_portal/configurations', portal, PORTAL_API)).id as string;

    // Where Stripe reports payments. Its signing secret is only shown once, so it's made fresh.
    const local = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(origin) && !env.STRIPE_API;
    let hook: Config['hook'];
    if (!local) {
      const url = `${env.STRIPE_API ? origin : APP_URL}${HOOK_PATH}`;
      const old = (await stripe(env, 'GET', '/webhook_endpoints', { limit: 100 })).data.filter((h: any) => h.url === url);
      const made = await stripe(env, 'POST', '/webhook_endpoints', { url, enabled_events: HOOK_EVENTS, description: 'Dove Dollar app: plan changes' });
      hook = { id: made.id, secret: made.secret, url };
      for (const h of old) await stripe(env, 'DELETE', `/webhook_endpoints/${h.id}`);
    }

    // Try opening (then closing) a checkout, so a setting that's still missing shows up now, not for a customer.
    const probe = await stripe(env, 'POST', '/checkout/sessions', { mode: 'subscription', line_items: [{ price: prices.basic_month, quantity: 1 }], managed_payments: { enabled: true }, success_url: `${APP_URL}/plans` });
    await stripe(env, 'POST', `/checkout/sessions/${probe.id}/expire`).catch(() => {});

    const cfg: Config = { prices, portal: portalId, portalV: PORTAL_V, hook };
    await env.DB.prepare('INSERT INTO app_config (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(cfgKey(env), JSON.stringify(cfg)).run();
    // Going live: practice purchases don't count.
    if (isLive(env))
      await env.DB.prepare(
        'UPDATE users SET plan = NULL, plan_until = NULL, plan_every = NULL, plan_renews = NULL, plan_cancel = 0, plan_issue = 0, stripe_customer = NULL, stripe_sub = NULL, stripe_live = NULL WHERE stripe_live = 0',
      ).run();
    return { mode: isLive(env) ? 'live' : 'test' };
  } catch (e) {
    if (e instanceof StripeError) throw new BillingError(502, `Stripe said: ${e.message}`);
    throw e;
  }
}

// ---------- buying and managing ----------

interface Payer {
  id: string;
  email: string;
  comp: number | null;
  plan: string | null;
  plan_until: number | null;
  trial_ends_at: number | null;
  stripe_customer: string | null;
  stripe_sub: string | null;
  stripe_live: number | null;
}
const payer = (env: BillingEnv, id: string) =>
  env.DB.prepare('SELECT id, email, comp, plan, plan_until, trial_ends_at, stripe_customer, stripe_sub, stripe_live FROM users WHERE id = ?').bind(id).first<Payer>();

/** The page to pay on. Someone who already has a plan gets the page to change it instead, so nobody pays twice. */
export async function checkoutUrl(env: BillingEnv, userId: string, plan: unknown, every: unknown, origin: string) {
  if ((plan !== 'basic' && plan !== 'pro') || (every !== 'month' && every !== 'year')) throw new BillingError(400, 'Pick a plan first.');
  const u = await payer(env, userId);
  const cfg = await config(env);
  if (!u || !cfg || !(await billingState(env, u.email)).canBuy) throw new BillingError(403, 'Payments aren’t open yet.');
  if (u.comp && !isOwnerTest(env, u.email)) throw new BillingError(400, 'You already have Pro for free.');
  const mine = u.stripe_live === (isLive(env) ? 1 : 0);
  try {
    if (mine && u.stripe_sub) {
      await syncSubscription(env, u.stripe_sub);
      const now = await payer(env, userId);
      if (now?.plan) return portalUrl(env, userId, origin);
    }
    // Still in the free trial: the first payment is when it ends. Stripe needs at least 48 hours'
    // notice, so in the last two days the trial stretches a little rather than being cut short.
    const now = Date.now();
    const trialEnd = u.trial_ends_at && u.trial_ends_at > now ? Math.ceil(Math.max(u.trial_ends_at, now + 2 * DAY + 3_600_000) / 1000) : 0;
    const s = await stripe(env, 'POST', '/checkout/sessions', {
      mode: 'subscription',
      line_items: [{ price: cfg.prices[`${plan}_${every}`], quantity: 1 }],
      managed_payments: { enabled: true },
      client_reference_id: u.id,
      ...(mine && u.stripe_customer ? { customer: u.stripe_customer } : { customer_email: u.email }),
      subscription_data: { metadata: { user_id: u.id }, ...(trialEnd ? { trial_end: trialEnd } : {}) },
      success_url: `${origin}/plans?paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/plans`,
    });
    return s.url as string;
  } catch (e) {
    if (e instanceof StripeError) throw new BillingError(502, 'Checkout couldn’t open. Please try again in a minute.');
    throw e;
  }
}

/** Stripe's page to switch, cancel, change the card or see receipts. */
export async function portalUrl(env: BillingEnv, userId: string, origin: string) {
  const u = await payer(env, userId);
  const cfg = await config(env);
  if (!cfg || !u?.stripe_customer || u.stripe_live !== (isLive(env) ? 1 : 0)) throw new BillingError(400, 'There’s no paid plan on this account.');
  if ((cfg.portalV ?? 1) < PORTAL_V) {
    // Bring the page up to date; if that fails, the old one still works.
    try {
      await stripe(env, 'POST', `/billing_portal/configurations/${cfg.portal}`, portalParams(cfg.prices), PORTAL_API);
      await env.DB.prepare('UPDATE app_config SET v = ? WHERE k = ?').bind(JSON.stringify({ ...cfg, portalV: PORTAL_V }), cfgKey(env)).run();
    } catch (e) {
      console.warn('manage page not updated', String(e));
    }
  }
  try {
    return (await stripe(env, 'POST', '/billing_portal/sessions', { customer: u.stripe_customer, configuration: cfg.portal, return_url: `${origin}/plans?back=1` })).url as string;
  } catch (e) {
    if (e instanceof StripeError) throw new BillingError(502, 'That page couldn’t open. Please try again in a minute.');
    throw e;
  }
}

/** Back from paying (or from the manage page): update right away instead of waiting for Stripe's message. */
export async function catchUp(env: BillingEnv, userId: string, sessionId?: unknown) {
  try {
    if (typeof sessionId === 'string' && /^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
      const s = await stripe(env, 'GET', `/checkout/sessions/${sessionId}`);
      if (s.client_reference_id === userId && s.subscription) await syncSubscription(env, s.subscription);
      return;
    }
    const u = await payer(env, userId);
    if (u?.stripe_sub && u.stripe_live === (isLive(env) ? 1 : 0)) await syncSubscription(env, u.stripe_sub);
  } catch (e) {
    console.warn('catch up failed', String(e)); // Stripe's own message still does it
  }
}

/** Saves a subscription as Stripe has it right now. */
export async function syncSubscription(env: BillingEnv, subId: string) {
  const s = await stripe(env, 'GET', `/subscriptions/${encodeURIComponent(subId)}`);
  const item = s.items?.data?.[0];
  const product = typeof item?.price?.product === 'string' ? item.price.product : item?.price?.product?.id;
  const plan = (Object.keys(PRODUCT) as PlanName[]).find((p) => PRODUCT[p] === product);
  if (!plan) return; // not one of the app's plans
  const customer = typeof s.customer === 'string' ? s.customer : s.customer?.id;
  const u = s.metadata?.user_id
    ? await payer(env, s.metadata.user_id)
    : await env.DB.prepare('SELECT id, email, comp, plan, plan_until, trial_ends_at, stripe_customer, stripe_sub, stripe_live FROM users WHERE stripe_customer = ?').bind(customer).first<Payer>();
  if (!u) return console.warn('subscription for an account that no longer exists', subId);

  const start = (item.current_period_start ?? s.current_period_start) * 1000;
  const end = (item.current_period_end ?? s.current_period_end) * 1000;
  const issue = s.status === 'past_due';
  const has = s.status === 'active' || s.status === 'trialing' || issue;
  // An old plan ending (or a payment that never finished) says nothing about a newer one.
  if (!has && u.stripe_sub && u.stripe_sub !== s.id) return;
  if (s.status === 'incomplete') return;
  const trialEnds = s.status === 'trialing' && s.trial_end ? s.trial_end * 1000 : null; // paying starts then
  const canceling = has && (!!s.cancel_at_period_end || !!s.cancel_at);
  const renews = canceling && s.cancel_at ? s.cancel_at * 1000 : end;
  // Canceled: ends exactly when it was paid through. Payment failed: a week to fix the card.
  // Otherwise a few days' slack, so a slow renewal message never locks anyone out.
  const until = !has ? null : issue ? start + 7 * DAY : canceling ? renews : end + 3 * DAY;
  const every: Every = item.price?.recurring?.interval === 'year' ? 'year' : 'month';
  await env.DB.prepare(
    'UPDATE users SET plan = ?, plan_until = ?, plan_every = ?, plan_renews = ?, plan_cancel = ?, plan_issue = ?, stripe_customer = ?, stripe_sub = ?, stripe_live = ?, trial_ends_at = COALESCE(?, trial_ends_at, ?) WHERE id = ?',
  )
    .bind(has ? plan : null, until, has ? every : null, has ? renews : null, canceling ? 1 : 0, issue ? 1 : 0, customer, s.id, s.livemode ? 1 : 0, trialEnds, Date.now(), u.id)
    .run();
}

/** Before an account is deleted: make sure it's never charged again. */
export async function endSubscription(env: BillingEnv, userId: string) {
  const u = await payer(env, userId);
  if (!u?.stripe_sub || !u.plan || u.stripe_live !== (isLive(env) ? 1 : 0)) return;
  try {
    await stripe(env, 'DELETE', `/subscriptions/${u.stripe_sub}`);
  } catch (e) {
    if (missing(e)) return;
    throw new BillingError(502, 'We couldn’t cancel your plan just now, so your account wasn’t deleted. Please try again in a few minutes.');
  }
}

// ---------- messages from Stripe ----------

export async function stripeWebhook(req: Request, env: BillingEnv): Promise<Response> {
  const cfg = await config(env);
  const raw = await req.text();
  if (!cfg?.hook || !(await signed(raw, req.headers.get('stripe-signature') ?? '', cfg.hook.secret))) return new Response('bad signature', { status: 400 });
  const ev = JSON.parse(raw);
  const o = ev.data?.object;
  // The website's budget sheets are sold from the same Stripe account; those have no subscription and are skipped.
  const sub = ev.type?.startsWith('customer.subscription.') ? o?.id : ev.type?.startsWith('checkout.session.') ? o?.subscription : undefined;
  if (typeof sub === 'string') await syncSubscription(env, sub); // if this fails, Stripe sends the message again later
  return new Response('ok');
}

async function signed(raw: string, header: string, secret: string) {
  const parts = header.split(',').map((x) => x.split('=') as [string, string]);
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const [k, v] of parts) {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v ?? '')) continue;
    const sig = Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify('HMAC', key, sig, enc.encode(`${t}.${raw}`))) return true;
  }
  return false;
}
