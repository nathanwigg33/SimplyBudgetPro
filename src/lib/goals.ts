import { fromISO, toISO, uid } from './format';
import { accountBalance, itemValue } from './networth';
import { Account, Goal, MoneyRef, Transfer, Txn, WorthItem } from './types';

export const GOAL_COLORS = ['#5B4CF0', '#16A36A', '#0EA5E9', '#F2711C', '#E5487F', '#0F9D8F', '#E8930C', '#7C5A3C'];
export const GOAL_EMOJI = ['🛡️', '🏖️', '🚗', '🏠', '🎁', '🎓', '💍', '👶', '🐶', '✈️', '💻', '🎄', '🏥', '💰', '🎯', '⛪'];

type Money = { accounts: Account[]; worthItems: WorthItem[]; txns: Txn[]; transfers: Transfer[] };

/** Balance of an account or Worth tab item. */
export function refBalance(ref: MoneyRef | undefined, d: Money) {
  if (!ref) return 0;
  if (ref.type === 'account') {
    const a = d.accounts.find((x) => x.id === ref.id);
    return a ? accountBalance(a, d.txns, d.transfers) : 0;
  }
  const i = d.worthItems.find((x) => x.id === ref.id);
  return i ? itemValue(i, d.transfers, d.txns) : 0;
}

/** What a goal has saved so far. */
export function goalSaved(g: Goal, d: Money) {
  if (g.mode === 'account') return Math.round(refBalance(g.linked, d) * ((g.share ?? 100) / 100) * 100) / 100;
  let v = 0;
  for (const t of d.txns) {
    if (t.goalId !== g.id) continue;
    v += t.goalMove === 'out' ? -t.amount : t.amount;
  }
  return Math.round(v * 100) / 100;
}

/** Months from now until the target date (at least 1, counting this month). */
export function monthsLeft(by: string, now = new Date()) {
  const d = fromISO(by);
  return Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth()) + 1);
}

export interface GoalStatus {
  saved: number;
  left: number;
  pct: number;
  done: boolean;
  /** To reach it by the target date: this much a month. */
  perMonth?: number;
  months?: number;
  /** With the automatic contribution, when it's reached (YYYY-MM). */
  eta?: string;
  /** Behind: the automatic contribution won't make the date. */
  behind?: boolean;
}

/** Progress, how much a month it needs, and whether the automatic contribution gets there in time. */
export function goalStatus(g: Goal, d: Money, monthlyAuto = 0, now = new Date()): GoalStatus {
  const saved = goalSaved(g, d);
  const left = Math.max(0, Math.round((g.target - saved) * 100) / 100);
  const pct = g.target > 0 ? Math.min(1, Math.max(0, saved / g.target)) : 0;
  const done = g.target > 0 && saved >= g.target - 0.005;
  const out: GoalStatus = { saved, left, pct, done };
  if (!done && g.by) {
    out.months = monthsLeft(g.by, now);
    out.perMonth = Math.ceil((left / out.months) * 100) / 100;
  }
  if (!done && monthlyAuto > 0) {
    const n = Math.ceil(left / monthlyAuto);
    const e = new Date(now.getFullYear(), now.getMonth() + n - 1, 1);
    out.eta = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}`;
    if (g.by) out.behind = out.eta > g.by.slice(0, 7);
  }
  return out;
}

/** Roughly how much a recurring contribution adds each month. */
export function perMonth(amount: number, freq: string) {
  const m: Record<string, number> = { weekly: 52 / 12, biweekly: 26 / 12, twiceMonthly: 2, monthly: 1, yearly: 1 / 12 };
  return Math.round(amount * (m[freq] ?? 1) * 100) / 100;
}

/**
 * The transaction for money going into (or back out of) a goal.
 * In: out of `other` (your bank); for an account goal it lands in the linked account.
 * Out: back to `other`; for an account goal it leaves the linked account.
 * Only deposits can count in the budget (as savings); taking money out never changes the budget.
 */
export function goalTxn(g: Goal, move: 'in' | 'out', other: MoneyRef, amount: number, date = toISO(new Date()), extra: Partial<Txn> = {}): Txn {
  const amt = Math.round(amount * 100) / 100;
  const base: Txn = {
    id: uid(),
    date,
    desc: move === 'in' ? g.name : `${g.name} (withdrawal)`,
    categoryId: move === 'in' && g.countInBudget ? (g.categoryId ?? '') : '',
    accountId: '',
    amount: amt,
    direction: 'out',
    goalId: g.id,
    goalMove: move,
    createdAt: Date.now(),
    ...extra,
  };
  const linked = g.mode === 'account' ? g.linked : undefined;
  // The side the money leaves from, and the side it lands in.
  const src = move === 'in' ? other : linked;
  const dst = move === 'in' ? linked : other;
  if (src) {
    if (src.type === 'account') base.accountId = src.id;
    else base.itemId = src.id;
  }
  if (dst) {
    if (src) {
      if (dst.type === 'account') base.toAccount = dst.id;
      else base.toItem = dst.id;
    } else {
      // Own goal paying back out: it's money coming into that account.
      base.direction = 'in';
      if (dst.type === 'account') base.accountId = dst.id;
      else base.itemId = dst.id;
    }
  }
  return base;
}
