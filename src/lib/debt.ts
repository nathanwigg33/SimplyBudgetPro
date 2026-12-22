import { accountBalance, groupMeta, isDebt, itemValue } from './networth';
import { refKey } from './transfers';
import { Account, Category, MoneyRef, Recurring, Transfer, Txn, WorthItem } from './types';
import { tc } from './theme';

export const DEBT_COLORS = [tc('#E5484D'), tc('#F2711C'), tc('#8A5CF6'), tc('#0EA5E9'), tc('#E5487F'), tc('#E8930C'), tc('#16A36A'), tc('#7C5A3C'), tc('#5B4CF0'), tc('#0F9D8F')];
export const EST_CARD_APR = 24;

export interface Debt {
  key: string;
  ref: MoneyRef;
  name: string;
  emoji: string;
  kind: string; // "Credit card", "Auto loan"…
  balance: number;
  apr: number;
  min: number;
  aprEstimated: boolean;
  minEstimated: boolean;
  dueDay?: number;
  origAmount?: number; // starting amount, if entered
  origDate?: string; // YYYY-MM it started, if entered
  color: string;
}

/** Minimum used when none is saved: like most card issuers, about 2% of the balance, at least $25. */
export function estimateMin(balance: number, apr: number) {
  return Math.max(25, Math.round(Math.max(balance * 0.02, (balance * apr) / 1200 + balance * 0.01)));
}

/** Usual length of each kind of loan, in months, for guessing a payment that hasn't been entered. */
const TERM: Partial<Record<WorthItem['group'], number>> = { mortgage: 360, autoLoan: 60, studentLoan: 120, personalLoan: 48, medical: 24, otherDebt: 60 };

/** Payment used for a loan when none is saved: what would pay off today's balance over that loan's usual length. */
export function estimateLoanPayment(balance: number, apr: number, group: WorthItem['group']) {
  const n = TERM[group] ?? 60;
  const r = apr / 1200;
  return Math.max(1, Math.round(r > 0 ? (balance * r) / (1 - Math.pow(1 + r, -n)) : balance / n));
}

/** What an automatic payment pays toward a debt each month (undefined: none, or it depends on the balance). */
function autoPerMonth(recurring: Recurring[] | undefined, key: string) {
  const r = recurring?.find((x) => x.payDebt === key && !x.paused && (!x.payMode || x.payMode === 'fixed'));
  const times: Record<Recurring['freq'], number> = { weekly: 52 / 12, biweekly: 26 / 12, twiceMonthly: 2, monthly: 1, yearly: 1 / 12 };
  return r && r.amount > 0 ? Math.round(r.amount * times[r.freq] * 100) / 100 : undefined;
}

/**
 * Interest a payment covers: one month's worth on what's owed, less any already covered by other
 * payments in the same month (so paying twice a month isn't charged two months of interest).
 */
export function interestDue(debt: Pick<Debt, 'key' | 'balance' | 'apr'>, txns: Txn[], date: string, exceptId?: string) {
  const month = date.slice(0, 7);
  const covered = txns.reduce(
    (a, t) => (t.paysDebt === debt.key && t.id !== exceptId && t.direction === 'out' && t.debtPrincipal !== undefined && t.date.startsWith(month) ? a + Math.max(0, t.amount - t.debtPrincipal) : a),
    0,
  );
  return Math.max(0, Math.round(((debt.balance * debt.apr) / 1200 - covered) * 100) / 100);
}

/** Every debt in the app: credit card budget accounts plus loans and cards added on the Worth tab. */
export function getDebts(accounts: Account[], items: WorthItem[], txns: Txn[], transfers: Transfer[], recurring?: Recurring[]): Debt[] {
  const list: Omit<Debt, 'color'>[] = [];
  for (const a of accounts) {
    if (a.kind !== 'credit' || typeof a.balance !== 'number') continue;
    const balance = Math.max(0, accountBalance(a, txns, transfers));
    const apr = a.apr ?? EST_CARD_APR;
    list.push({
      key: refKey({ type: 'account', id: a.id }),
      ref: { type: 'account', id: a.id },
      name: a.name,
      emoji: '💳',
      kind: 'Credit card',
      balance,
      apr,
      min: a.minPayment ?? estimateMin(balance, apr),
      aprEstimated: a.apr === undefined,
      minEstimated: a.minPayment === undefined,
      dueDay: a.dueDay,
      origAmount: a.origAmount,
      origDate: a.origDate,
    });
  }
  for (const i of items) {
    if (!isDebt(i.group)) continue;
    const balance = Math.max(0, itemValue(i, transfers, txns));
    const card = i.group === 'creditCard';
    const apr = i.rate ?? (card ? EST_CARD_APR : 7);
    const m = groupMeta(i.group);
    const key = refKey({ type: 'item', id: i.id });
    // The payment you entered, else what your automatic payment pays, else an estimate.
    const known = i.payment ?? autoPerMonth(recurring, key);
    list.push({
      key,
      ref: { type: 'item', id: i.id },
      name: i.name,
      emoji: m.emoji,
      kind: card ? 'Credit card' : m.label,
      balance,
      apr,
      min: known ?? (card ? estimateMin(balance, apr) : estimateLoanPayment(balance, apr, i.group)),
      aprEstimated: i.rate === undefined,
      minEstimated: known === undefined,
      dueDay: i.dueDay,
      origAmount: i.origAmount,
      origDate: i.origDate,
    });
  }
  return list.map((d, i) => ({ ...d, color: DEBT_COLORS[i % DEBT_COLORS.length] }));
}

export interface Payoff {
  months: number; // until everything is paid off
  interest: number; // total interest paid
  payoffMonth: Record<string, number>; // month each debt hits $0 (1 = next month)
  order: string[]; // keys in the order they get paid off
  totals: number[]; // total owed now and after each month
  per: Record<string, number[]>; // each debt's balance now and after each month
  never: boolean; // payments don't keep up with interest
  monthly: number; // total paid per month
}

const MAX_MONTHS = 600;

/**
 * Month-by-month payoff: interest is added, every debt gets its minimum, and the extra
 * (plus the minimums of debts already gone, the "rollover") goes to the focus debt:
 * smallest balance first (snowball) or highest interest first (avalanche).
 */
export function simulate(debts: Debt[], strategy: 'snowball' | 'avalanche', extra: number): Payoff {
  const live = debts.filter((d) => d.balance > 0.005);
  const bal = new Map(live.map((d) => [d.key, d.balance]));
  const monthly = live.reduce((a, d) => a + d.min, 0) + Math.max(0, extra);
  const per: Record<string, number[]> = Object.fromEntries(live.map((d) => [d.key, [d.balance]]));
  const totals = [live.reduce((a, d) => a + d.balance, 0)];
  const payoffMonth: Record<string, number> = {};
  const order: string[] = [];
  let interest = 0;
  let m = 0;
  const rank = (a: Debt, b: Debt) =>
    strategy === 'snowball' ? bal.get(a.key)! - bal.get(b.key)! || b.apr - a.apr : b.apr - a.apr || bal.get(a.key)! - bal.get(b.key)!;

  while (totals[totals.length - 1] > 0.005 && m < MAX_MONTHS) {
    m++;
    const active = live.filter((d) => bal.get(d.key)! > 0.005);
    for (const d of active) {
      const i = (bal.get(d.key)! * d.apr) / 1200;
      interest += i;
      bal.set(d.key, bal.get(d.key)! + i);
    }
    let left = monthly;
    for (const d of active) {
      const p = Math.min(d.min, bal.get(d.key)!, left);
      bal.set(d.key, bal.get(d.key)! - p);
      left -= p;
    }
    for (const d of [...active].sort(rank)) {
      if (left <= 0.005) break;
      const p = Math.min(left, bal.get(d.key)!);
      bal.set(d.key, bal.get(d.key)! - p);
      left -= p;
    }
    for (const d of live) {
      const b = Math.max(0, bal.get(d.key)!);
      bal.set(d.key, b < 0.005 ? 0 : b);
      per[d.key].push(bal.get(d.key)!);
      if (b < 0.005 && payoffMonth[d.key] === undefined) {
        payoffMonth[d.key] = m;
        order.push(d.key);
      }
    }
    totals.push(live.reduce((a, d) => a + bal.get(d.key)!, 0));
    // Growing for a whole year means the payments never catch up.
    if (m >= 12 && totals[m] >= totals[m - 12]) return { months: Infinity, interest, payoffMonth, order, totals, per, never: true, monthly };
  }
  const never = totals[totals.length - 1] > 0.005;
  return { months: never ? Infinity : m, interest, payoffMonth, order, totals, per, never, monthly };
}

/** "Mar 2029" for N months from now. */
export function monthLabel(n: number, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth() + n, 1);
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** "2 yrs 4 mos" */
export function durationLabel(n: number) {
  if (!isFinite(n)) return 'never at this rate';
  const y = Math.floor(n / 12);
  const mo = n % 12;
  const parts = [y ? `${y} yr${y > 1 ? 's' : ''}` : '', mo ? `${mo} mo${mo > 1 ? 's' : ''}` : ''].filter(Boolean);
  return parts.join(' ') || 'this month';
}

/** Next due date (YYYY-MM-DD) for a due day of the month, on or after today. */
export function nextDue(dueDay: number, today = new Date()) {
  const make = (y: number, m: number) => new Date(y, m, Math.min(dueDay, new Date(y, m + 1, 0).getDate()));
  let d = make(today.getFullYear(), today.getMonth());
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (d < t) d = make(today.getFullYear(), today.getMonth() + 1);
  return d;
}

/** What progress is measured from: the starting amount you entered, else the balance when the app first saw it. */
export function startAmount(d: Debt, firstSeen: Record<string, number>) {
  return d.origAmount ?? firstSeen[d.key] ?? d.balance;
}

/** "Mar 2023" from "2023-03". */
export function ymLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

/** Debts that already got a payment this calendar month (so their next one is next month). */
export function paidThisMonth(txns: Txn[], transfers: Transfer[], now = new Date()) {
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const keys = new Set<string>();
  for (const t of txns) if (t.paysDebt && t.date.startsWith(ym)) keys.add(t.paysDebt);
  for (const t of transfers) if (t.kind !== 'move' && t.date.startsWith(ym)) keys.add(refKey(t.to));
  return keys;
}

export interface Timeline {
  /** Months from now (0 = this month) until the last payment, paying only its own payment. Infinity = never. */
  alone: Record<string, number>;
  /** Same, following your plan (extra + payments rolling over from paid-off debts). */
  planned: Record<string, number>;
  /** Months from now until everything is paid, with the plan. */
  freeIn: number;
}

/**
 * Turns the simulation's payment counts into calendar months. The simulation's first payment is
 * this month unless one was already made this month; then it's next month.
 */
export function timeline(debts: Debt[], plan: Payoff, txns: Txn[], transfers: Transfer[]): Timeline {
  const paid = paidThisMonth(txns, transfers);
  const shift = (k: string, n: number | undefined) => (n === undefined ? Infinity : n - (paid.has(k) ? 0 : 1));
  const alone: Record<string, number> = {};
  const planned: Record<string, number> = {};
  for (const d of debts) {
    if (d.balance <= 0.005) continue;
    alone[d.key] = shift(d.key, simulate([d], 'avalanche', 0).payoffMonth[d.key]);
    planned[d.key] = shift(d.key, plan.payoffMonth[d.key]);
  }
  const vals = Object.values(planned);
  return { alone, planned, freeIn: plan.never || !vals.length ? Infinity : Math.max(...vals) };
}

/** The debts a budget category pays toward. */
export function catDebtKeys(c?: Category): string[] {
  if (!c) return [];
  return c.debtKeys ?? (c.debtKey ? [c.debtKey] : []);
}

/** The amount an automatic debt payment will be on a given day (minimum or full balance, as the debt shrinks). */
export function autopayAmount(s: { accounts: Account[]; worthItems: WorthItem[]; txns: Txn[]; transfers: Transfer[] }, r: Recurring) {
  if (!r.payDebt || !r.asTransfer || r.payMode === 'fixed' || !r.payMode) return r.amount;
  const d = getDebts(s.accounts, s.worthItems, s.txns, s.transfers).find((x) => x.key === r.payDebt);
  if (!d) return 0;
  return Math.round((r.payMode === 'full' ? d.balance : Math.min(d.min, d.balance)) * 100) / 100;
}
