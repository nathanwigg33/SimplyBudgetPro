import { fromISO, money, pad, toISO } from './format';
import { Freq, MoneyRef, Recurring, SplitPart } from './types';

export const freqLabels: { f: Freq; label: string }[] = [
  { f: 'monthly', label: 'Monthly' },
  { f: 'twiceMonthly', label: 'Twice a month' },
  { f: 'biweekly', label: 'Every 2 weeks' },
  { f: 'weekly', label: 'Weekly' },
  { f: 'yearly', label: 'Yearly' },
];

function lastDayOf(y: number, m0: number) {
  return new Date(y, m0 + 1, 0).getDate();
}
function iso(y: number, m0: number, d: number) {
  return `${y}-${pad(m0 + 1)}-${pad(Math.min(d, lastDayOf(y, m0)))}`;
}
function addDays(isoDate: string, n: number) {
  const d = fromISO(isoDate);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
function ordinal(n: number) {
  if (n >= 31) return 'last day';
  const s = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${s}`;
}
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Every date the item happens on, from `after` (exclusive) through `until` (inclusive). */
export function occurrences(r: Recurring, after: string | undefined, until: string, limit = 500): string[] {
  const out: string[] = [];
  const lo = after && after >= r.start ? after : undefined; // dates must be > lo and >= start
  const ok = (d: string) => d >= r.start && (!lo || d > lo) && d <= until;
  if (r.freq === 'weekly' || r.freq === 'biweekly') {
    const step = r.freq === 'weekly' ? 7 : 14;
    // Jump close to the window instead of walking from the start date.
    let d = r.start;
    if (lo) {
      const gap = Math.floor((fromISO(lo).getTime() - fromISO(r.start).getTime()) / 86400000);
      if (gap > 0) d = addDays(r.start, Math.floor(gap / step) * step);
    }
    for (; d <= until && out.length < limit; d = addDays(d, step)) if (ok(d)) out.push(d);
    return out;
  }
  const s = fromISO(r.start);
  const from = lo ? fromISO(lo) : s;
  if (r.freq === 'yearly') {
    for (let y = from.getFullYear(); out.length < limit; y++) {
      const d = iso(y, s.getMonth(), s.getDate());
      if (d > until) break;
      if (ok(d)) out.push(d);
    }
    return out;
  }
  const days = r.freq === 'twiceMonthly' ? [r.day ?? 1, r.day2 ?? 15].sort((a, b) => a - b) : [r.day ?? 1];
  for (let y = from.getFullYear(), m = from.getMonth(); out.length < limit; m++) {
    if (m > 11) {
      m = 0;
      y++;
    }
    if (iso(y, m, 1) > until) break;
    for (const day of days) {
      const d = iso(y, m, day);
      if (ok(d) && out[out.length - 1] !== d) out.push(d); // the 30th and the last day can be the same day
    }
  }
  return out;
}

/** Next date it happens on or after `from` (default today). */
export function nextDate(r: Recurring, from = toISO(new Date())) {
  const before = addDays(from, -1);
  return occurrences(r, r.lastDone && r.lastDone > before ? r.lastDone : before, addDays(from, 800), 1)[0];
}

/** Dates that have arrived but haven't been logged or skipped yet. */
export function dueDates(r: Recurring, today = toISO(new Date())) {
  if (r.paused) return [];
  return occurrences(r, r.lastDone, today);
}

export function scheduleText(r: Recurring) {
  switch (r.freq) {
    case 'monthly':
      return `Monthly on the ${ordinal(r.day ?? 1)}`;
    case 'twiceMonthly': {
      const [a, b] = [r.day ?? 1, r.day2 ?? 15].sort((x, y) => x - y);
      return `Twice a month, the ${ordinal(a)} & ${ordinal(b)}`;
    }
    case 'biweekly':
      return `Every other ${WEEKDAYS[fromISO(r.start).getDay()]}`;
    case 'weekly':
      return `Every ${WEEKDAYS[fromISO(r.start).getDay()]}`;
    case 'yearly':
      return `Yearly on ${fromISO(r.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
}

/**
 * Splits an amount across accounts: fixed amounts first, then percents of the whole,
 * and anything left goes to the "rest" account (or the largest part, for rounding cents).
 */
export function splitAmount(total: number, parts: SplitPart[]): { ref: MoneyRef; amount: number }[] {
  const cents = Math.round(total * 100);
  const res = parts.map((p) => ({
    ref: p.ref,
    c: p.mode === 'fixed' ? Math.round(p.value * 100) : p.mode === 'percent' ? Math.round((cents * p.value) / 100) : 0,
  }));
  const left = cents - res.reduce((a, r) => a + r.c, 0);
  const rest = parts.findIndex((p) => p.mode === 'rest');
  if (rest >= 0) res[rest].c += left;
  else if (left !== 0 && Math.abs(left) <= parts.length) {
    const big = res.reduce((bi, r, i) => (r.c > res[bi].c ? i : bi), 0);
    res[big].c += left;
  }
  return res.map((r) => ({ ref: r.ref, amount: r.c / 100 }));
}

/** Problems with a split, or undefined if it adds up. */
export function splitProblem(total: number, parts: SplitPart[]) {
  if (!parts.length) return 'Add at least one account.';
  if (parts.filter((p) => p.mode === 'rest').length > 1) return 'Only one account can get “the rest”.';
  const pieces = splitAmount(total, parts);
  if (pieces.some((p) => p.amount < 0)) return `The amounts add up to more than ${money(total, { cents: true })}.`;
  const sum = pieces.reduce((a, p) => a + p.amount, 0);
  if (Math.abs(sum - total) > 0.005) return `${money(total - sum, { cents: true })} isn’t assigned. Set one account to get “the rest”, or make the percents add to 100%.`;
  return undefined;
}

/** Deterministic ids, so two devices logging the same paycheck never create duplicates. */
export function txnId(r: Recurring, date: string, i: number) {
  return `rec-${r.id}-${date}-${i}`;
}

export type MonthAutopay = {
  r: Recurring;
  /** This month's automatic payment date. */
  date: string;
  /** upcoming: not logged yet · logged: the automatic payment already went in · covered: marked as paid by hand. */
  state: 'upcoming' | 'logged' | 'covered';
};

/**
 * A loan or card's automatic payment for the month a payment is dated in, so a hand-entered
 * payment can count as that month's payment instead of a second one.
 */
export function monthAutopay(recurring: Recurring[], debtKey: string | undefined, onDate: string, loggedIds: Set<string>): MonthAutopay | undefined {
  if (!debtKey) return undefined;
  const r = recurring.find((x) => x.payDebt === debtKey && !x.paused);
  if (!r) return undefined;
  const month = onDate.slice(0, 7);
  const date = occurrences(r, addDays(`${month}-01`, -1), `${month}-31`, 3).find((d) => d.startsWith(month));
  if (!date) return undefined;
  const prefix = `rec-${r.id}-${date}`;
  const logged = [...loggedIds].some((id) => id === prefix || id.startsWith(`${prefix}-`));
  if (logged) return { r, date, state: 'logged' };
  if (r.lastDone && r.lastDone >= date) return { r, date, state: 'covered' };
  return { r, date, state: 'upcoming' };
}

/**
 * After a schedule change, how far it counts as already done, so moving a bill's day never logs
 * a payment that was already made (or catches up on dates it never had).
 */
export function doneAfterChange(old: Recurring | undefined, next: Omit<Recurring, 'id'>, today = toISO(new Date())): string | undefined {
  if (!old || old.lastDone === undefined || old.lastDone !== next.lastDone) return next.lastDone;
  const byDay = (f: Freq) => f === 'monthly' || f === 'twiceMonthly';
  const changed =
    old.freq !== next.freq ||
    (byDay(next.freq) ? (old.day ?? 1) !== (next.day ?? 1) || (next.freq === 'twiceMonthly' && (old.day2 ?? 15) !== (next.day2 ?? 15)) : old.start !== next.start);
  if (!changed) return next.lastDone;
  const month = today.slice(0, 7);
  if (old.freq === 'monthly' && next.freq === 'monthly') {
    // Once a month: if this month's is already done, the new day starts next month.
    const [y, m] = old.lastDone.split('-').map(Number);
    return old.lastDone.slice(0, 7) >= month ? iso(y, m - 1, 31) : old.lastDone;
  }
  const yesterday = addDays(today, -1);
  return old.lastDone > yesterday ? old.lastDone : yesterday;
}
