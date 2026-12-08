import { summarize as calcSummary } from './calc';
import { monthKey } from './format';
import { summarize as worthSummary, worthLines } from './networth';
import { CategoryType } from './types';
import type { ReviewInput } from './review';

const r2 = (n: number) => Math.round(n * 100) / 100;
export const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type CellStatus = 'future' | 'none' | 'under' | 'near' | 'over' | 'unbudgeted';

export interface YearMonth {
  key: string;
  future: boolean;
  hasData: boolean;
  income: number;
  spent: number;
  leftOver: number;
  saved: number;
  net?: number; // net worth at the end of the month (live for this month)
}

/** Everything for one calendar year, month by month. */
export function yearReview(year: number, d: ReviewInput, now = new Date()) {
  const cur = monthKey(now);
  const keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  const live = worthSummary(worthLines(d.accounts, d.worthItems, d.txns, d.transfers, d.goals)).net;
  const sums = keys.map((k) => calcSummary(k, d.categories, d.txns, d.warnAt, now));

  const months: YearMonth[] = keys.map((k, i) => {
    const s = sums[i];
    const future = k > cur;
    const [y, m] = k.split('-').map(Number);
    const end = `${k}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    let net: number | undefined;
    if (!future) {
      if (k === cur) net = live;
      else {
        const snap = [...d.snapshots].reverse().find((x) => x.date <= end);
        // Only months after tracking began have a real end-of-month figure.
        if (snap && d.snapshots[0].date <= end) net = r2(snap.assets - snap.debts);
      }
    }
    return {
      key: k,
      future,
      hasData: s.monthTxns.length > 0,
      income: r2(s.income),
      spent: r2(s.spent),
      leftOver: r2(s.leftOver),
      saved: r2(s.byType.savings.actual + s.byType.investment.actual),
      net,
    };
  });

  const withData = months.filter((m) => m.hasData);
  const total = {
    income: r2(withData.reduce((a, m) => a + m.income, 0)),
    spent: r2(withData.reduce((a, m) => a + m.spent, 0)),
    leftOver: r2(withData.reduce((a, m) => a + m.leftOver, 0)),
    saved: r2(withData.reduce((a, m) => a + m.saved, 0)),
  };
  // Best and worst only among finished months (a half-done month would always look worst).
  const done = withData.filter((m) => m.key < cur);
  const best = done.length > 1 ? done.reduce((a, m) => (m.leftOver > a.leftOver ? m : a)).key : undefined;
  const worst = done.length > 1 ? done.reduce((a, m) => (m.leftOver < a.leftOver ? m : a)).key : undefined;

  // Where the year's money went, by kind of category.
  const byType = new Map<CategoryType, number>();
  for (const s of sums) for (const [t, v] of Object.entries(s.byType) as [CategoryType, { actual: number }][]) if (t !== 'income') byType.set(t, (byType.get(t) ?? 0) + v.actual);
  const donut = [...byType.entries()].filter(([, v]) => v > 0.005).map(([type, value]) => ({ type, value: r2(value) })).sort((a, b) => b.value - a.value);

  // Every category you spent from or budgeted for, month by month.
  const cats = d.categories
    .filter((c) => c.type !== 'income')
    .map((cat) => {
      const cells = sums.map((s, i) => {
        const l = s.lines.find((x) => x.cat.id === cat.id)!;
        let status: CellStatus;
        if (months[i].future) status = 'future';
        else if (l.actual === 0 && (l.budget === 0 || !months[i].hasData)) status = 'none';
        else if (l.budget === 0) status = 'unbudgeted';
        // Savings and investing are goals: reaching it is green, part of it is close, nothing is grey.
        else if (cat.type === 'savings' || cat.type === 'investment') status = l.actual >= l.budget - 0.005 ? 'under' : l.actual > 0 ? 'near' : 'none';
        else if (l.actual > l.budget + 0.005) status = 'over';
        else if (Math.abs(l.actual - l.budget) < 0.005) status = 'under'; // right on budget (rent, a car payment)
        else if (l.actual / l.budget >= d.warnAt) status = 'near';
        else status = 'under';
        return { actual: l.actual, budget: l.budget, status };
      });
      return { cat, cells, total: r2(cells.reduce((a, c) => a + c.actual, 0)), overMonths: cells.filter((c) => c.status === 'over').length };
    })
    .filter((c) => c.total !== 0 || c.cat.budget > 0)
    .sort((a, b) => b.total - a.total);

  const nets = months.filter((m) => m.net !== undefined);
  // Net worth going into the year (or when tracking began, if that was later).
  const jan1 = `${year}-01-01`;
  const startSnap = [...d.snapshots].reverse().find((x) => x.date < jan1) ?? d.snapshots.find((x) => x.date >= jan1 && x.date <= `${year}-12-31`);
  return {
    months,
    total,
    best,
    worst,
    donut,
    cats,
    netStart: startSnap ? r2(startSnap.assets - startSnap.debts) : undefined,
    netSince: startSnap && startSnap.date >= jan1 ? startSnap.date : undefined,
    netEnd: nets[nets.length - 1]?.net,
    hasAny: withData.length > 0 || nets.length > 0,
  };
}
