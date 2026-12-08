import { fromISO, monthKey, shiftMonth, toISO } from './format';
import { refKey } from './transfers';
import { Account, Category, Transfer, Txn, WorthItem } from './types';

export type RangeKey = 'month' | 'lastMonth' | 'last3' | 'year' | 'all' | 'custom';
export type KindKey = 'all' | 'in' | 'out' | 'transfers' | 'recurring';

export interface Filters {
  q: string;
  range: RangeKey;
  /** For 'month': the month shown by the month switcher. */
  month: string;
  from?: string; // custom range, inclusive
  to?: string;
  kind: KindKey;
  cats: string[]; // category ids; empty = any
  accts: string[]; // 'account:id' / 'item:id'; empty = any
  min?: number;
  max?: number;
}

export const RANGE_LABEL: Record<RangeKey, string> = {
  month: 'Month',
  lastMonth: 'Last month',
  last3: 'Last 3 months',
  year: 'This year',
  all: 'All time',
  custom: 'Custom',
};
export const KIND_LABEL: Record<KindKey, string> = { all: 'Everything', in: 'Money in', out: 'Money out', transfers: 'Transfers & payments', recurring: 'Recurring only' };

/** First and last day (inclusive) a range covers, or undefined for all time. */
export function rangeDates(f: Filters, now = new Date()): [string, string] | undefined {
  const lastDay = (m: string) => {
    const [y, mo] = m.split('-').map(Number);
    return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
  };
  const cur = monthKey(now);
  switch (f.range) {
    case 'month':
      return [`${f.month}-01`, lastDay(f.month)];
    case 'lastMonth': {
      const m = shiftMonth(cur, -1);
      return [`${m}-01`, lastDay(m)];
    }
    case 'last3':
      return [`${shiftMonth(cur, -2)}-01`, lastDay(cur)];
    case 'year':
      return [`${now.getFullYear()}-01-01`, `${now.getFullYear()}-12-31`];
    case 'custom': {
      const a = f.from ?? toISO(now);
      const b = f.to ?? toISO(now);
      return a <= b ? [a, b] : [b, a];
    }
    default:
      return undefined;
  }
}

export function customLabel(f: Filters) {
  const d = rangeDates(f);
  if (!d) return '';
  const fmt = (iso: string) => fromISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: iso.slice(0, 4) === String(new Date().getFullYear()) ? undefined : 'numeric' });
  return `${fmt(d[0])} – ${fmt(d[1])}`;
}

export type Hit = { t: Txn; x?: undefined } | { x: Transfer; t?: undefined };

/** Transactions and transfers that match every filter, newest first. */
export function filterActivity(
  f: Filters,
  d: { txns: Txn[]; transfers: Transfer[]; categories: Category[]; accounts: Account[]; worthItems: WorthItem[] },
  now = new Date(),
): Hit[] {
  const span = rangeDates(f, now);
  const inRange = (date: string) => !span || (date >= span[0] && date <= span[1]);
  const amtOk = (a: number) => (f.min === undefined || a >= f.min) && (f.max === undefined || a <= f.max);
  const words = f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const nameOf = (key: string) => {
    const [type, id] = key.split(':');
    return type === 'account' ? (d.accounts.find((a) => a.id === id)?.name ?? '') : (d.worthItems.find((i) => i.id === id)?.name ?? '');
  };
  // Every word must appear somewhere: the name, note, category, account or the amount.
  const matches = (hay: string) => words.every((w) => hay.includes(w.replace(/^\$/, '').replace(/,/g, '')));

  const out: Hit[] = [];
  if (f.kind !== 'transfers') {
    for (const t of d.txns) {
      if (!inRange(t.date) || !amtOk(t.amount)) continue;
      if ((f.kind === 'in' || f.kind === 'out') && t.direction !== f.kind) continue;
      if (f.kind === 'recurring' && !t.recurringId) continue;
      if (f.cats.length && !f.cats.includes(t.categoryId)) continue;
      const where = t.itemId ? `item:${t.itemId}` : `account:${t.accountId}`;
      if (f.accts.length && !f.accts.includes(where)) continue;
      if (words.length) {
        const cat = d.categories.find((c) => c.id === t.categoryId)?.name ?? '';
        const hay = `${t.desc} ${t.note ?? ''} ${cat} ${nameOf(where)} ${t.amount} ${t.amount.toFixed(2)}`.toLowerCase();
        if (!matches(hay)) continue;
      }
      out.push({ t });
    }
  }
  // Transfers and payments: no category, so a category filter leaves them out.
  if ((f.kind === 'all' || f.kind === 'transfers' || f.kind === 'recurring') && !f.cats.length) {
    for (const x of d.transfers) {
      if (!inRange(x.date) || !amtOk(x.amount)) continue;
      if (f.kind === 'recurring' && !x.id.startsWith('rec-')) continue;
      if (f.accts.length && !f.accts.includes(refKey(x.from)) && !f.accts.includes(refKey(x.to))) continue;
      if (words.length) {
        const label = x.kind === 'move' ? 'transfer move' : 'payment';
        const hay = `${nameOf(refKey(x.from))} ${nameOf(refKey(x.to))} ${label} ${x.amount} ${x.amount.toFixed(2)}`.toLowerCase();
        if (!matches(hay)) continue;
      }
      out.push({ x });
    }
  }
  return out.sort((a, b) => {
    const da = (a.t ?? a.x)!.date;
    const db = (b.t ?? b.x)!.date;
    return da < db ? 1 : da > db ? -1 : 0;
  });
}

/** Totals for what's showing: money in and out (transfers are counted on their own). */
export function totals(hits: Hit[]) {
  let inn = 0;
  let out = 0;
  let moved = 0;
  let nTx = 0;
  let nMoves = 0;
  for (const h of hits) {
    if (h.t) {
      nTx++;
      if (h.t.direction === 'in') inn += h.t.amount;
      else out += h.t.amount;
    } else {
      nMoves++;
      moved += h.x.amount;
    }
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { nTx, nMoves, inn: r(inn), out: r(out), moved: r(moved) };
}

/** How many filters are on (besides the search words and the default "this month"). */
export function activeCount(f: Filters) {
  return (f.range !== 'month' ? 1 : 0) + (f.kind !== 'all' ? 1 : 0) + (f.cats.length ? 1 : 0) + (f.accts.length ? 1 : 0) + (f.min !== undefined || f.max !== undefined ? 1 : 0);
}
