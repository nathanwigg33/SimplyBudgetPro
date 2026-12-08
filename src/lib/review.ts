import { summarize as calcSummary } from './calc';
import { monthKey, shiftMonth } from './format';
import { isDebt, summarize as worthSummary, worthLines } from './networth';
import { Account, Category, Goal, MoneyRef, Transfer, Txn, WorthItem, WorthSnapshot } from './types';

export interface ReviewInput {
  categories: Category[];
  txns: Txn[];
  transfers: Transfer[];
  accounts: Account[];
  worthItems: WorthItem[];
  snapshots: WorthSnapshot[];
  warnAt: number;
  goals?: Goal[];
}

/** Day-to-day spending for the highlights (bills like rent and loan payments would always top the list). */
const SPENDY = new Set(['variable', 'giving']);
const r2 = (n: number) => Math.round(n * 100) / 100;

function lastDay(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

/** Net worth and debt at the start and end of a month, from the daily snapshots (live numbers for this month). */
function worthChange(month: string, d: ReviewInput, now: Date) {
  const first = `${month}-01`;
  const end = lastDay(month);
  const snaps = d.snapshots;
  const before = [...snaps].reverse().find((s) => s.date < first);
  const startSnap = before ?? snaps.find((s) => s.date >= first && s.date <= end);
  const isCurrent = monthKey(now) === month;
  let endVals: { assets: number; debts: number } | undefined;
  if (isCurrent) {
    const w = worthSummary(worthLines(d.accounts, d.worthItems, d.txns, d.transfers, d.goals));
    endVals = { assets: w.assets, debts: w.debts };
  } else {
    endVals = [...snaps].reverse().find((s) => s.date <= end);
  }
  if (!startSnap || !endVals) return undefined;
  const startNet = startSnap.assets - startSnap.debts;
  // Net worth through the month, for the little line on the net worth card.
  const points = [startNet, ...snaps.filter((s) => s.date > startSnap.date && s.date <= end).map((s) => s.assets - s.debts)];
  if (isCurrent) points.push(endVals.assets - endVals.debts);
  const endNet = endVals.assets - endVals.debts;
  return {
    since: before ? undefined : startSnap.date, // tracking started partway through the month
    startNet: r2(startNet),
    endNet: r2(endNet),
    netChange: r2(endNet - startNet),
    debtStart: r2(startSnap.debts),
    debtEnd: r2(endVals.debts),
    debtChange: r2(endVals.debts - startSnap.debts),
    points,
  };
}

export function monthReview(month: string, d: ReviewInput, now = new Date()) {
  const s = calcSummary(month, d.categories, d.txns, d.warnAt, now);
  const catOf = (id: string) => d.categories.find((c) => c.id === id);

  // Categories you spend from, worst first: over budget, then the biggest.
  const cats = s.lines
    .filter((l) => l.cat.type !== 'income' && (l.budget > 0 || l.actual !== 0))
    .sort((a, b) => (a.status === 'over') !== (b.status === 'over') ? (a.status === 'over' ? -1 : 1) : b.actual - a.actual);
  const budgeted = cats.filter((l) => l.budget > 0);
  const onBudget = budgeted.filter((l) => l.status !== 'over').length;

  // Debt payments: card and loan transfers, plus payments logged in a linked category.
  const debtRef = (ref: MoneyRef) =>
    ref.type === 'account' ? d.accounts.find((a) => a.id === ref.id)?.kind === 'credit' : (() => {
      const i = d.worthItems.find((x) => x.id === ref.id);
      return !!i && isDebt(i.group);
    })();
  const inMonth = (iso: string) => iso.startsWith(month);
  let debtPaid = 0;
  for (const t of d.transfers) if (inMonth(t.date) && debtRef(t.to)) debtPaid += t.amount;
  for (const t of s.monthTxns) if (t.paysDebt && t.direction === 'out') debtPaid += t.amount;

  // Highlights
  const spends = s.monthTxns.filter((t) => t.direction === 'out' && SPENDY.has(catOf(t.categoryId)?.type ?? ''));
  const biggest = spends.reduce<Txn | undefined>((m, t) => (!m || t.amount > m.amount ? t : m), undefined);
  const byPlace = new Map<string, { name: string; total: number; count: number }>();
  for (const t of spends) {
    const k = t.desc.trim().toLowerCase();
    if (!k) continue;
    const p = byPlace.get(k) ?? { name: t.desc.trim(), total: 0, count: 0 };
    p.total += t.amount;
    p.count += 1;
    byPlace.set(k, p);
  }
  const places = [...byPlace.values()].sort((a, b) => b.total - a.total).slice(0, 3).map((p) => ({ ...p, total: r2(p.total) }));
  const saved = r2(s.byType.savings.actual + s.byType.investment.actual);
  const retireIds = new Set(d.worthItems.filter((i) => i.group === 'retirement').map((i) => i.id));
  const toRetirement = s.monthTxns.filter((t) => t.toItem && retireIds.has(t.toItem) && !t.goalId);
  // Savings goals: what went into each this month (minus anything taken back out).
  const goalMoves = new Map<string, number>();
  for (const t of s.monthTxns) if (t.goalId) goalMoves.set(t.goalId, (goalMoves.get(t.goalId) ?? 0) + (t.goalMove === 'out' ? -t.amount : t.amount));
  const goals = (d.goals ?? [])
    .map((g) => ({ g, amount: r2(goalMoves.get(g.id) ?? 0) }))
    .filter((x) => Math.abs(x.amount) > 0.005)
    .sort((a, b) => b.amount - a.amount);
  const retireYou = r2(toRetirement.reduce((a, t) => a + t.amount, 0));
  const retireMatch = r2(toRetirement.reduce((a, t) => a + (t.match ?? 0), 0));

  // Compared with the month before (only when there's something to compare).
  const prevKey = shiftMonth(month, -1);
  const prev = calcSummary(prevKey, d.categories, d.txns, d.warnAt, now);
  const hasPrev = prev.monthTxns.length > 0;

  return {
    s,
    plannedLeft: r2(s.incomeBudget - s.outBudget),
    cats,
    onBudget,
    budgetedCount: budgeted.length,
    worth: worthChange(month, d, now),
    debtPaid: r2(debtPaid),
    biggest,
    biggestCat: biggest ? catOf(biggest.categoryId) : undefined,
    places,
    saved,
    retireYou,
    retireMatch,
    goals,
    prev: hasPrev ? { month: prevKey, spent: prev.spent, income: prev.income, leftOver: prev.leftOver } : undefined,
    txnCount: s.monthTxns.length,
  };
}

/** The earliest month there's anything to review. */
export function firstMonth(d: Pick<ReviewInput, 'txns' | 'snapshots'>, now = new Date()) {
  let first = monthKey(now);
  for (const t of d.txns) if (t.date.slice(0, 7) < first) first = t.date.slice(0, 7);
  for (const s of d.snapshots) if (s.date.slice(0, 7) < first) first = s.date.slice(0, 7);
  return first;
}

