/**
 * Reminders and alerts, worked out from someone's synced budget. Pure: the server runs this every
 * hour for each account; the result says what to show (and push) now. Each alert has a key, so the
 * same thing is never sent twice.
 */
import { summarize } from './calc';
import { getDebts } from './debt';
import { money, monthLabel } from './format';
import { goalStatus, perMonth } from './goals';
import { occurrences } from './recurring';
import { refKey } from './transfers';
import { Account, Category, Goal, NotifyPrefs, Recurring, Transfer, Txn, WorthItem } from './types';

export type AlertKind = keyof Pick<NotifyPrefs, 'bills' | 'budget' | 'logs' | 'goals'>;
export interface Alert {
  key: string;
  kind: AlertKind;
  title: string;
  body: string;
  /** Where tapping it opens in the app. */
  url: string;
}

export interface AlertDoc {
  categories?: Category[];
  accounts?: Account[];
  worthItems?: WorthItem[];
  txns?: Txn[];
  transfers?: Transfer[];
  recurring?: Recurring[];
  goals?: Goal[];
  warnAt?: number;
  notify?: Partial<NotifyPrefs>;
}

export const NOTIFY_DEFAULTS: NotifyPrefs = { bills: true, budget: true, logs: true, goals: true, hour: 8, days: 1, tz: 'America/Chicago' };
/** Event alerts (budget, milestones) only go out while people are awake. */
export const WAKING = { from: 8, to: 21 };

/** The date, hour and weekday where the person lives. */
export function localNow(now: Date, tz: string) {
  let parts: Record<string, string> = {};
  try {
    parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short' })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
  } catch {
    return localNow(now, 'America/Chicago');
  }
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24, weekday: parts.weekday };
}

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const when = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`);
const amt = (n: number) => money(n, { cents: n % 1 !== 0 });

function placeName(d: AlertDoc, ref?: { type: string; id: string }) {
  if (!ref) return '';
  return ref.type === 'account' ? (d.accounts?.find((a) => a.id === ref.id)?.name ?? '') : (d.worthItems?.find((i) => i.id === ref.id)?.name ?? '');
}

/**
 * What should go out right now. `daily` is true at the person's chosen hour (the round-up:
 * bills, today's automatic items, the Sunday recap); event alerts (budget, goal milestones)
 * are checked every hour while they're awake.
 */
export function computeAlerts(d: AlertDoc, now = new Date()): Alert[] {
  const p: NotifyPrefs = { ...NOTIFY_DEFAULTS, ...(d.notify ?? {}) };
  const local = localNow(now, p.tz);
  const today = local.date;
  const daily = local.hour === p.hour;
  const awake = local.hour >= WAKING.from && local.hour <= WAKING.to;
  const txns = d.txns ?? [];
  const recurring = (d.recurring ?? []).filter((r) => !r.paused);
  const loggedIds = new Set([...txns.map((t) => t.id), ...(d.transfers ?? []).map((t) => t.id)]);
  const isLogged = (r: Recurring, date: string) => [...loggedIds].some((id) => id === `rec-${r.id}-${date}` || id.startsWith(`rec-${r.id}-${date}-`)) || (!!r.lastDone && r.lastDone >= date);
  const out: Alert[] = [];

  // ---- Bills and loan payments (daily round-up) ----
  if (p.bills && daily) {
    for (const r of recurring) {
      if (r.direction !== 'out' || r.goalId || r.contribTo) continue;
      // The next one coming up within the reminder window, and any still waiting for an OK.
      const upcoming = occurrences(r, addDays(today, -1), addDays(today, Math.max(0, p.days)), 3).filter((x) => !isLogged(r, x));
      for (const date of upcoming) {
        const n = daysBetween(today, date);
        if (n === 0 && !r.auto) {
          out.push({ key: `ok:${r.id}:${date}`, kind: 'bills', title: `Needs your OK: ${r.desc}`, body: `${amt(r.amount)} is due today. Open the app to log it.`, url: '/' });
        } else if (n === p.days || (n === 0 && p.days === 0)) {
          out.push({
            key: `bill:${r.id}:${date}`,
            kind: 'bills',
            title: `${r.desc} ${when(n)}`,
            body: `${amt(r.amount)}${r.to ? ` from ${placeName(d, r.to)}` : ''}${r.auto ? '. It’ll be logged automatically.' : '.'}`,
            url: '/recurring',
          });
        }
      }
      // Ones still not confirmed two days later: one more nudge each.
      if (!r.auto)
        for (const date of occurrences(r, addDays(today, -15), addDays(today, -2), 3).filter((x) => !isLogged(r, x)))
          out.push({ key: `wait:${r.id}:${date}`, kind: 'bills', title: `Still waiting: ${r.desc}`, body: `${amt(r.amount)} was due ${date.slice(5).replace('-', '/')}. Open the app to log or skip it.`, url: '/' });
    }
    // Loans and cards with a due day but no automatic payment.
    const debts = getDebts(d.accounts ?? [], d.worthItems ?? [], txns, d.transfers ?? [], d.recurring ?? []);
    for (const debt of debts) {
      if (!debt.dueDay || debt.balance <= 0.005 || recurring.some((r) => r.payDebt === debt.key)) continue;
      const [y, m] = today.split('-').map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      let due = `${today.slice(0, 7)}-${String(Math.min(debt.dueDay, last)).padStart(2, '0')}`;
      if (due < today) {
        const nm = new Date(Date.UTC(y, m, 1));
        const nl = new Date(Date.UTC(nm.getUTCFullYear(), nm.getUTCMonth() + 1, 0)).getUTCDate();
        due = `${nm.toISOString().slice(0, 7)}-${String(Math.min(debt.dueDay, nl)).padStart(2, '0')}`;
      }
      const n = daysBetween(today, due);
      const paid = txns.some((t) => t.paysDebt === debt.key && t.date >= addDays(due, -20)) || (d.transfers ?? []).some((t) => t.kind !== 'move' && refKey(t.to) === debt.key && t.date >= addDays(due, -20));
      if (n === p.days && !paid)
        out.push({ key: `due:${debt.key}:${due}`, kind: 'bills', title: `${debt.name} payment due ${when(n)}`, body: debt.min ? `Minimum ${amt(debt.min)}. Tap Pay on Home once it’s paid.` : 'Tap Pay on Home once it’s paid.', url: '/' });
    }
  }

  // ---- Paychecks, automatic payments and goal contributions happening today ----
  if (p.logs && daily) {
    for (const r of recurring) {
      if (!r.auto) continue;
      if (!occurrences(r, addDays(today, -1), today, 2).includes(today)) continue;
      const goal = r.goalId ? d.goals?.find((g) => g.id === r.goalId) : undefined;
      const title =
        r.direction === 'in'
          ? `${r.desc}: ${amt(r.amount)} today`
          : goal
            ? `${goal.emoji} ${amt(r.amount)} into ${goal.name} today`
            : r.contribTo
              ? `${r.desc}: ${amt(r.amount)} today`
              : `${r.desc}: ${amt(r.amount)} today`;
      const body = r.direction === 'in' ? `Lands in ${placeName(d, r.to)}. It’ll be logged automatically.` : `From ${placeName(d, r.to)}. It’ll be logged automatically.`;
      out.push({ key: `auto:${r.id}:${today}`, kind: 'logs', title, body, url: goal ? `/goal?id=${goal.id}` : '/recurring' });
    }
  }

  // ---- Budget close to or over (any waking hour) ----
  if (p.budget && awake && d.categories?.length) {
    const month = today.slice(0, 7);
    const s = summarize(month, d.categories, txns, d.warnAt ?? 0.9, new Date(`${today}T12:00:00Z`));
    for (const l of s.lines) {
      if (l.cat.type === 'income' || l.cat.type === 'savings' || l.cat.type === 'investment' || l.budget <= 0) continue;
      if (l.actual > l.budget + 0.005)
        out.push({ key: `over:${month}:${l.cat.id}`, kind: 'budget', title: `${l.cat.emoji} ${l.cat.name} is over budget`, body: `${amt(l.actual)} of ${amt(l.budget)}: over by ${amt(l.actual - l.budget)} for ${monthLabel(month).split(' ')[0]}.`, url: '/budget' });
      else if (l.actual / l.budget >= (d.warnAt ?? 0.9))
        out.push({ key: `near:${month}:${l.cat.id}`, kind: 'budget', title: `${l.cat.emoji} ${l.cat.name} is at ${Math.round((l.actual / l.budget) * 100)}%`, body: `${amt(l.actual)} of ${amt(l.budget)}: ${amt(l.budget - l.actual)} left for the rest of ${monthLabel(month).split(' ')[0]}.`, url: '/budget' });
    }
  }

  // ---- Goal milestones (any waking hour) and the Sunday recap ----
  if (p.goals) {
    if (awake)
      for (const g of d.goals ?? []) {
        if (g.archived) continue;
        const auto = recurring.find((r) => r.goalId === g.id);
        const st = goalStatus(g, { accounts: d.accounts ?? [], worthItems: d.worthItems ?? [], txns, transfers: d.transfers ?? [] }, auto ? perMonth(auto.amount, auto.freq) : 0);
        // Only the highest milestone reached (keys for lower ones are marked as sent with it).
        const reached = [100, 75, 50, 25].find((m) => st.pct * 100 >= m - 0.001);
        if (!reached) continue;
        out.push({
          key: `goal:${g.id}:${reached}`,
          kind: 'goals',
          title: reached === 100 ? `🎉 You reached ${g.name}!` : `${g.emoji} ${g.name} is ${reached}% there`,
          body: reached === 100 ? `${amt(g.target)} saved. Nice work.` : `${amt(st.saved)} of ${amt(g.target)} saved.`,
          url: `/goal?id=${g.id}`,
        });
      }
    if (daily && local.weekday === 'Sun' && d.categories?.length) {
      const month = today.slice(0, 7);
      const s = summarize(month, d.categories, txns, d.warnAt ?? 0.9, new Date(`${today}T12:00:00Z`));
      const weekAgo = addDays(today, -6);
      const spent = txns
        .filter((t) => t.direction === 'out' && t.date >= weekAgo && t.date <= today && d.categories!.some((c) => c.id === t.categoryId && c.type !== 'income' && c.type !== 'savings' && c.type !== 'investment'))
        .reduce((a, t) => a + t.amount, 0);
      out.push({
        key: `recap:${today}`,
        kind: 'goals',
        title: 'Your week in money',
        body: `${amt(spent)} spent this week · ${amt(Math.max(0, s.leftInBudget))} left in ${monthLabel(month).split(' ')[0]}’s budget.`,
        url: '/review',
      });
    }
  }
  return out;
}

/** Keys that also count as sent when this one is (lower goal milestones). */
export function impliedKeys(a: Alert): string[] {
  const m = a.key.match(/^goal:(.+):(\d+)$/);
  if (!m) return [];
  return [25, 50, 75].filter((x) => x < Number(m[2])).map((x) => `goal:${m[1]}:${x}`);
}
