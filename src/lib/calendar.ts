/**
 * The Calendar tab's numbers for one month: what's due and coming in on each day, what was spent,
 * goal dates, and a projected bank balance. Pure, so it can be checked by hand.
 *
 * Spending and income use the same rules as Home (non-income categories, refunds subtract), so the
 * month's "Spent" here always matches Home's.
 */
import { autopayAmount, getDebts } from './debt';
import { fromISO, toISO } from './format';
import { occurrences, splitAmount } from './recurring';
import { accountBalance, accountIsDebt } from './networth';
import { refKey } from './transfers';
import { Account, Category, Goal, Recurring, Transfer, Txn, WorthItem } from './types';

export interface CalLedger {
  categories: Category[];
  accounts: Account[];
  worthItems: WorthItem[];
  txns: Txn[];
  transfers: Transfer[];
  recurring: Recurring[];
  goals: Goal[];
}
type Ledger = CalLedger;

export type CalKind = 'bill' | 'income' | 'goal' | 'debt' | 'goalDate';
export type CalStatus = 'paid' | 'upcoming' | 'today' | 'overdue';

export interface CalEvent {
  key: string;
  /** A 401(k)-style contribution taken out of the paycheck (money in and out at once). */
  contrib?: boolean;
  kind: CalKind;
  date: string;
  title: string;
  amount: number;
  emoji: string;
  status: CalStatus;
  auto?: boolean;
  /** Recurring item behind it, and whether this is its next unlogged date (only that one can be paid early). */
  recurringId?: string;
  payable?: boolean;
  /** For a card/loan due date with no automatic payment. */
  debtKey?: string;
  debtKind?: 'card' | 'loan';
  goalId?: string;
}

export interface CalDay {
  date: string;
  spent: number;
  income: number;
  events: CalEvent[];
  txns: Txn[];
  /** Projected end-of-day balance of the chosen account (today and later). */
  balance?: number;
  /** Everyday spending ("Spending" categories) — a no-spend day has none. */
  fun: number;
  /** Paycheck contributions (in and out together), left out of the day's in/out amounts. */
  contrib: number;
  contribIn: number;
}

export type CalFilter = 'all' | 'bills' | 'income' | 'spending' | 'goals';

/** What a day shows for a filter: money in, money out, and the items behind them. */
export function dayView(d: CalDay, f: CalFilter, s: { categories: Category[]; recurring: Recurring[] }) {
  const cats = new Map(s.categories.map((c) => [c.id, c]));
  const rec = new Map(s.recurring.map((r) => [r.id, r]));
  const isContrib = (t: Txn) => !!(t.recurringId && rec.get(t.recurringId)?.contribTo);
  const isBillTxn = (t: Txn) => !!t.paysDebt || (!!t.recurringId && (() => { const r = rec.get(t.recurringId!); return !!r && r.direction === 'out' && !r.goalId && !r.contribTo; })());
  const open = (e: CalEvent) => e.status !== 'paid';
  const sum = (l: CalEvent[]) => l.reduce((a, e) => a + e.amount, 0);
  let events = d.events;
  let txns = d.txns.filter((t) => !isContrib(t));
  let inAmt = 0;
  let outAmt = 0;
  const realIn = d.income - (d.contribIn || 0);
  const realOut = d.spent - (d.contrib || 0);
  if (f === 'all') {
    events = d.events.filter((e) => !e.contrib);
    inAmt = realIn + sum(events.filter((e) => e.kind === 'income' && open(e)));
    outAmt = realOut + sum(events.filter((e) => (e.kind === 'bill' || e.kind === 'debt' || e.kind === 'goal') && open(e)));
  } else if (f === 'bills') {
    events = d.events.filter((e) => e.kind === 'bill' || e.kind === 'debt');
    txns = txns.filter(isBillTxn);
    outAmt = sum(events);
  } else if (f === 'income') {
    events = d.events.filter((e) => e.kind === 'income' && !e.contrib);
    txns = txns.filter((t) => cats.get(t.categoryId)?.type === 'income');
    inAmt = realIn + sum(events.filter(open));
  } else if (f === 'spending') {
    events = [];
    txns = txns.filter((t) => cats.get(t.categoryId)?.type !== 'income');
    outAmt = realOut;
  } else {
    events = d.events.filter((e) => e.kind === 'goal' || e.kind === 'goalDate');
    txns = txns.filter((t) => !!t.goalId);
    outAmt = sum(events.filter((e) => e.kind === 'goal'));
  }
  return { events, txns, inAmt: r2(Math.max(0, inAmt)), outAmt: r2(Math.max(0, outAmt)) };
}

/**
 * Days in a row (ending today) with no everyday spending, counting back until the first
 * transaction ever logged. Today counts if nothing's been spent yet.
 */
export function noSpendStreak(s: { categories: Category[]; txns: Txn[] }, today: string) {
  const fun = new Set(s.categories.filter((c) => c.type === 'variable').map((c) => c.id));
  const byDay = new Map<string, number>();
  let first = today;
  for (const t of s.txns) {
    if (t.date < first) first = t.date;
    if (!fun.has(t.categoryId)) continue;
    byDay.set(t.date, (byDay.get(t.date) ?? 0) + (t.direction === 'out' ? t.amount : -t.amount));
  }
  let n = 0;
  for (let d = today; d >= first && n < 1000; d = plusDays(d, -1)) {
    if ((byDay.get(d) ?? 0) > 0.005) break;
    n++;
  }
  return n;
}

export interface CalMonth {
  days: CalDay[];
  /** Bills, loan payments and card due dates this month (paid + still to pay). */
  billsTotal: number;
  billsLeft: number;
  incomeExpected: number;
  incomeReceived: number;
  spent: number;
  maxSpent: number;
  lowest?: { date: string; balance: number };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const plusDays = (iso: string, n: number) => {
  const d = fromISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};

/** Accounts that can show a running balance: bank accounts with a balance entered (not cards). */
export function balanceAccounts(accounts: Account[]) {
  return accounts.filter((a) => !accountIsDebt(a) && typeof a.balance === 'number');
}

/** Has this date of a recurring item already been logged (or skipped)? */
export function makeIsLogged(s: Pick<Ledger, 'txns' | 'transfers'>) {
  const ids = new Set([...s.txns.map((t) => t.id), ...s.transfers.map((t) => t.id)]);
  return (r: Recurring, date: string) => {
    if (r.lastDone && r.lastDone >= date) return true;
    const base = `rec-${r.id}-${date}`;
    if (ids.has(base)) return true;
    for (const id of ids) if (id.startsWith(`${base}-`)) return true;
    return false;
  };
}

/** What one date of a recurring item does to a bank account's balance. */
function effectOn(s: Ledger, r: Recurring, accountId: string) {
  const isA = (ref?: { type: string; id: string }) => ref?.type === 'account' && ref.id === accountId;
  if (r.contribTo) return 0; // taken out of the paycheck before it lands
  if (r.direction === 'in') {
    if (r.split?.length) return splitAmount(r.amount, r.split).filter((p) => isA(p.ref)).reduce((a, p) => a + p.amount, 0);
    return isA(r.to) ? r.amount : 0;
  }
  if (!isA(r.to)) return 0;
  return -(r.asTransfer && r.payDebt ? autopayAmount(s, r) : r.amount);
}

export function buildMonth(s: Ledger, month: string, today: string, balanceAccountId?: string): CalMonth {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const first = `${month}-01`;
  const end = `${month}-${String(last).padStart(2, '0')}`;
  const days: CalDay[] = Array.from({ length: last }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}`, spent: 0, income: 0, events: [], txns: [], fun: 0, contrib: 0, contribIn: 0 }));
  const contribIds = new Set(s.recurring.filter((r) => r.contribTo).map((r) => r.id));
  const dayOf = (iso: string) => days[Number(iso.slice(8)) - 1];
  const isLogged = makeIsLogged(s);
  const cats = new Map(s.categories.map((c) => [c.id, c]));
  const recurring = s.recurring.filter((r) => !r.paused);

  // ---- What happened: spending and income, by day ----
  for (const t of s.txns) {
    if (!t.date.startsWith(month)) continue;
    const cat = cats.get(t.categoryId);
    const d = dayOf(t.date);
    d.txns.push(t);
    if (!cat) continue;
    if (cat.type === 'income') d.income += t.direction === 'in' ? t.amount : -t.amount;
    else d.spent += t.direction === 'out' ? t.amount : -t.amount;
    if (cat.type === 'variable') d.fun += t.direction === 'out' ? t.amount : -t.amount;
    if (t.recurringId && contribIds.has(t.recurringId)) {
      if (t.direction === 'out') d.contrib += t.amount;
      else d.contribIn += t.amount;
    }
  }
  for (const d of days) {
    d.spent = r2(d.spent);
    d.income = r2(d.income);
    d.txns.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  }

  // ---- Scheduled: bills, paychecks, goal deposits ----
  let billsTotal = 0;
  let billsLeft = 0;
  let incomeExpected = 0;
  for (const r of recurring) {
    const dates = occurrences(r, plusDays(first, -1), end);
    // The earliest date not logged yet (could be before this month): the only one "Pay early" can log.
    const nextOpen = occurrences(r, plusDays(r.start, -1), plusDays(today, 400), 600).find((x) => !isLogged(r, x));
    const goal = r.goalId ? s.goals.find((g) => g.id === r.goalId) : undefined;
    const kind: CalKind = r.direction === 'in' || r.contribTo ? 'income' : goal ? 'goal' : 'bill';
    for (const date of dates) {
      const logged = isLogged(r, date);
      const status: CalStatus = logged ? 'paid' : date < today ? 'overdue' : date === today ? 'today' : 'upcoming';
      // A logged one already shows as a transaction; keep its event so the day reads "Paid ✓".
      const amount = r.asTransfer && r.payDebt && !logged ? autopayAmount(s, r) : r.amount;
      const cat = cats.get(r.categoryId);
      dayOf(date).events.push({
        key: `r:${r.id}:${date}`,
        kind,
        date,
        title: goal ? `${goal.name}` : r.desc,
        amount: r2(amount),
        emoji: goal?.emoji ?? cat?.emoji ?? (r.direction === 'in' ? '💵' : '🧾'),
        status,
        auto: r.auto,
        recurringId: r.id,
        payable: !logged && date === nextOpen,
        goalId: goal?.id,
        contrib: !!r.contribTo,
      });
      if (kind === 'bill') {
        billsTotal += amount;
        if (!logged) billsLeft += amount;
      }
      // Income counts the whole paycheck, including what goes to a 401(k) (same as Home).
      if (r.direction === 'in' || (r.contribTo && r.incomeCategoryId)) incomeExpected += amount;
    }
  }

  // ---- Card and loan due dates with no automatic payment ----
  const debts = getDebts(s.accounts, s.worthItems, s.txns, s.transfers);
  for (const debt of debts) {
    if (!debt.dueDay || recurring.some((r) => r.payDebt === debt.key)) continue;
    const due = `${month}-${String(Math.min(debt.dueDay, last)).padStart(2, '0')}`;
    const since = plusDays(due, -20);
    const paidT = s.txns.find((t) => t.paysDebt === debt.key && t.direction === 'out' && t.date >= since && t.date <= plusDays(due, 10));
    const paidX = s.transfers.find((t) => t.kind !== 'move' && refKey(t.to) === debt.key && t.date >= since && t.date <= plusDays(due, 10));
    const paid = paidT ?? paidX;
    if (!paid && debt.balance <= 0.005) continue;
    const status: CalStatus = paid ? 'paid' : due < today ? 'overdue' : due === today ? 'today' : 'upcoming';
    const amount = paid ? paid.amount : Math.min(debt.min, debt.balance);
    dayOf(due).events.push({
      key: `d:${debt.key}:${due}`,
      kind: 'debt',
      date: due,
      title: `${debt.name} due`,
      amount: r2(amount),
      emoji: debt.emoji,
      status,
      debtKey: debt.key,
      debtKind: debt.kind === 'Credit card' ? 'card' : 'loan',
      payable: !paid,
    });
    billsTotal += amount;
    if (!paid) billsLeft += amount;
  }

  // ---- Goal target dates ----
  for (const g of s.goals) {
    if (g.archived || !g.by || !g.by.startsWith(month)) continue;
    dayOf(g.by).events.push({ key: `g:${g.id}`, kind: 'goalDate', date: g.by, title: `${g.name} target date`, amount: g.target, emoji: g.emoji, status: g.by < today ? 'paid' : 'upcoming', goalId: g.id });
  }

  const order: Record<CalKind, number> = { debt: 0, bill: 1, income: 2, goal: 3, goalDate: 4 };
  for (const d of days) d.events.sort((a, b) => order[a.kind] - order[b.kind] || b.amount - a.amount);

  // ---- Projected balance (today onward) ----
  let lowest: CalMonth['lowest'];
  const acct = balanceAccountId ? s.accounts.find((a) => a.id === balanceAccountId) : undefined;
  if (acct && end >= today) {
    let bal = accountBalance(acct, s.txns, s.transfers);
    // Everything not logged yet, from the oldest still-waiting date up to the end of this month.
    const flows = new Map<string, number>();
    for (const r of recurring) {
      const eff = effectOn(s, r, acct.id);
      if (!eff) continue;
      for (const date of occurrences(r, plusDays(today, -60), end)) {
        if (isLogged(r, date)) continue;
        const k = date < today ? today : date; // still waiting = assume it happens today
        flows.set(k, (flows.get(k) ?? 0) + eff);
      }
    }
    for (let d = today; d <= end; d = plusDays(d, 1)) {
      bal += flows.get(d) ?? 0;
      if (d >= first) {
        dayOf(d).balance = r2(bal);
        if (!lowest || bal < lowest.balance) lowest = { date: d, balance: r2(bal) };
      }
    }
  }

  const spent = r2(days.reduce((a, d) => a + d.spent, 0));
  return {
    days,
    billsTotal: r2(billsTotal),
    billsLeft: r2(billsLeft),
    incomeExpected: r2(incomeExpected),
    incomeReceived: r2(days.reduce((a, d) => a + d.income, 0)),
    spent,
    maxSpent: Math.max(0, ...days.map((d) => d.spent)),
    lowest,
  };
}

export interface PaydayInfo {
  /** Next paycheck date not logged yet (today counts). */
  next?: { date: string; amount: number; desc: string };
  /** Start of this pay period (the last paycheck before `next`), for the progress bar. */
  from?: string;
  daysUntil: number;
  /** Bills, loan/card payments and goal deposits still to come before payday (and any still waiting). */
  bills: { key: string; date: string; title: string; emoji: string; amount: number; waiting: boolean }[];
  billsTotal: number;
  /** The chosen account's balance now, and what's left after those bills. */
  balance?: number;
  free?: number;
  perDay?: number;
}

/** "Until next payday": when it is, what's due before it, and what's free to spend each day until then. */
export function paydayInfo(s: CalLedger, today: string, accountId?: string): PaydayInfo {
  const isLogged = makeIsLogged(s);
  const pays = s.recurring.filter((r) => r.direction === 'in' && !r.paused && !r.contribTo);
  let next: PaydayInfo['next'];
  let from: string | undefined;
  for (const r of pays) {
    const open = occurrences(r, plusDays(today, -1), plusDays(today, 62), 40).find((d) => !isLogged(r, d));
    if (open && (!next || open < next.date)) {
      next = { date: open, amount: r.amount, desc: r.desc };
      from = occurrences(r, plusDays(open, -40), plusDays(open, -1), 40).pop();
    }
  }
  const end = next ? plusDays(next.date, -1) : plusDays(today, 30);
  const daysUntil = next ? Math.max(0, Math.round((fromISO(next.date).getTime() - fromISO(today).getTime()) / 86400000)) : 0;
  const acct = accountId ? s.accounts.find((a) => a.id === accountId) : undefined;
  const bills: PaydayInfo['bills'] = [];
  const cats = new Map(s.categories.map((c) => [c.id, c]));
  for (const r of s.recurring) {
    if (r.paused || r.direction !== 'out' || r.contribTo) continue;
    // Only what comes out of this account (when one is picked).
    if (acct && !(r.to?.type === 'account' && r.to.id === acct.id)) continue;
    for (const date of occurrences(r, plusDays(today, -30), end, 40)) {
      if (isLogged(r, date)) continue;
      const amount = r.asTransfer && r.payDebt ? autopayAmount(s, r) : r.amount;
      if (amount <= 0) continue;
      const goal = r.goalId ? s.goals.find((g) => g.id === r.goalId) : undefined;
      bills.push({ key: `${r.id}:${date}`, date, title: goal ? `Into ${goal.name}` : r.desc, emoji: goal?.emoji ?? cats.get(r.categoryId)?.emoji ?? '🧾', amount: r2(amount), waiting: date < today });
    }
  }
  // Card and loan due dates with no automatic payment (the minimum).
  if (!acct || !acct.kind || acct.kind !== 'credit') {
    for (const debt of getDebts(s.accounts, s.worthItems, s.txns, s.transfers)) {
      if (!debt.dueDay || s.recurring.some((r) => r.payDebt === debt.key) || debt.balance <= 0.005) continue;
      for (let d = today; d <= end; d = plusDays(d, 1)) {
        const last = new Date(fromISO(d).getFullYear(), fromISO(d).getMonth() + 1, 0).getDate();
        if (Number(d.slice(8)) !== Math.min(debt.dueDay, last)) continue;
        const since = plusDays(d, -20);
        const paid = s.txns.some((t) => t.paysDebt === debt.key && t.date >= since) || s.transfers.some((t) => t.kind !== 'move' && refKey(t.to) === debt.key && t.date >= since);
        if (!paid) bills.push({ key: `d:${debt.key}:${d}`, date: d, title: `${debt.name} (minimum)`, emoji: debt.emoji, amount: r2(Math.min(debt.min, debt.balance)), waiting: false });
      }
    }
  }
  bills.sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
  const billsTotal = r2(bills.reduce((a, b) => a + b.amount, 0));
  const out: PaydayInfo = { next, from, daysUntil, bills, billsTotal };
  if (acct && typeof acct.balance === 'number') {
    out.balance = r2(accountBalance(acct, s.txns, s.transfers));
    out.free = r2(out.balance - billsTotal);
    // Today through the day before payday.
    const days = Math.max(1, daysUntil);
    out.perDay = r2(Math.max(0, out.free) / days);
  }
  return out;
}
