/**
 * Saving what the guided setup collects. Each step turns its rows into the same records the rest of
 * the app makes (accounts, budgets, recurring bills, debts, goals, retirement), so everything shows
 * up in every tab exactly as if it had been added there.
 */
import { fromISO, toISO, uid } from './format';
import { STARTER } from './seed';
import { useStore } from './store';
import { AccountKind, Category, DebtGroup, Freq, MoneyRef, RetirementKind } from './types';

type S = ReturnType<typeof useStore.getState>;

export const PER_MONTH: Record<Freq, number> = { monthly: 1, twiceMonthly: 2, biweekly: 26 / 12, weekly: 52 / 12, yearly: 1 / 12 };

export const num = (s: string | undefined) => {
  if (s == null) return undefined;
  const n = parseFloat(String(s).replace(/[$,%\s]/g, ''));
  return isNaN(n) ? undefined : n;
};
const r2 = (n: number) => Math.round(n * 100) / 100;
export const tomorrowISO = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toISO(d);
};
export function plusDays(iso: string, n: number) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

/** Bank accounts that bills can come out of / pay goes into. */
export function bankAccounts(s: Pick<S, 'accounts'>) {
  return s.accounts.filter((a) => a.kind !== 'credit');
}
export function defaultBank(s: Pick<S, 'accounts'>) {
  const b = bankAccounts(s);
  return (b.find((a) => a.kind === 'checking') ?? b.find((a) => a.kind === 'debit') ?? b[0])?.id;
}

/** A starter category by its id, added (with this budget) if the person didn't pick it. */
export function ensureStarter(s: S, starterId: string, budget = 0): string {
  if (s.categories.some((c) => c.id === starterId)) return starterId;
  const st = STARTER.find((c) => c.id === starterId);
  if (!st) return s.categories.find((c) => c.type === 'fixed')?.id ?? '';
  s.saveCategory({ id: st.id, name: st.name, type: st.type, emoji: st.emoji, budget: Math.round(budget) });
  return st.id;
}

// ---------- 1. Bank accounts ----------

export interface AccountDraft {
  key: string;
  id?: string; // an account that's already there
  name: string;
  kind: AccountKind;
  balance: string;
}

export function saveAccounts(rows: AccountDraft[]) {
  const s = useStore.getState();
  const now = Date.now();
  let n = 0;
  for (const r of rows) {
    const name = r.name.trim();
    if (!name) continue;
    const b = num(r.balance);
    const old = r.id ? s.accounts.find((a) => a.id === r.id) : undefined;
    // Only re-anchor a balance that was typed in or changed, so logged transactions keep counting.
    const bal =
      b === undefined
        ? {}
        : old && typeof old.balance === 'number' && Math.abs(old.balance - b) < 0.005
          ? {}
          : { balance: b, balanceAsOf: toISO(new Date()), balanceSeen: old ? s.txns.filter((t) => t.accountId === old.id).map((t) => t.id) : [], balanceSetAt: now };
    if (old && old.name === name && old.kind === r.kind && !('balance' in bal)) continue;
    s.saveAccount({ ...(old ?? {}), id: old?.id ?? uid(), name, kind: r.kind, ...bal });
    n++;
  }
  return n;
}

// ---------- 2. Budget amounts ----------

export function saveAmounts(budgets: Record<string, string>, income: string | undefined) {
  const s = useStore.getState();
  let n = 0;
  for (const c of s.categories) {
    const v = c.type === 'income' && c.id === mainIncome(s)?.id && income !== undefined ? num(income) : num(budgets[c.id]);
    if (v === undefined || Math.abs(v - c.budget) < 0.005) continue;
    s.saveCategory({ ...c, budget: Math.max(0, Math.round(v)) });
    n++;
  }
  return n;
}

export function mainIncome(s: Pick<S, 'categories'>): Category | undefined {
  return s.categories.find((c) => c.id === 'paycheck') ?? s.categories.find((c) => c.type === 'income');
}

// ---------- 3. Paycheck & bills ----------

export interface PaycheckDraft {
  key: string;
  name: string; // e.g. "Paycheck", "Side job"; each gets its own income category
  on: boolean;
  amount: string; // per paycheck
  freq: Freq;
  day: number;
  day2: number;
  next: string; // weekly / every 2 weeks: next payday
  to?: string; // account id
  auto: boolean;
}

export interface BillDraft {
  key: string;
  name: string;
  emoji: string;
  categoryId: string; // a category id, or "starter:<id>" to add that starter category
  amount: string;
  day: number;
  auto: boolean;
  from?: string; // account id
}

/** Common bills to tap, and the category each goes in. */
export const BILL_SUGGESTIONS: { name: string; emoji: string; cat: string }[] = [
  { name: 'Rent', emoji: '🏠', cat: 'housing' },
  { name: 'Mortgage', emoji: '🏡', cat: 'housing' },
  { name: 'Electric', emoji: '💡', cat: 'utilities' },
  { name: 'Water', emoji: '💧', cat: 'utilities' },
  { name: 'Gas / heat', emoji: '🔥', cat: 'utilities' },
  { name: 'Trash', emoji: '🗑', cat: 'utilities' },
  { name: 'Internet', emoji: '🌐', cat: 'internet' },
  { name: 'Phone', emoji: '📱', cat: 'phone' },
  { name: 'Car insurance', emoji: '🚗', cat: 'insurance' },
  { name: 'Health insurance', emoji: '🏥', cat: 'insurance' },
  { name: 'Renters insurance', emoji: '🛡', cat: 'insurance' },
  { name: 'Life insurance', emoji: '❤️‍🩹', cat: 'insurance' },
  { name: 'Netflix', emoji: '📺', cat: 'subscriptions' },
  { name: 'Spotify', emoji: '🎵', cat: 'subscriptions' },
  { name: 'Hulu', emoji: '📺', cat: 'subscriptions' },
  { name: 'Disney+', emoji: '🏰', cat: 'subscriptions' },
  { name: 'YouTube Premium', emoji: '▶️', cat: 'subscriptions' },
  { name: 'Amazon Prime', emoji: '📦', cat: 'subscriptions' },
  { name: 'Apple / iCloud', emoji: '☁️', cat: 'subscriptions' },
  { name: 'Gym', emoji: '🏋️', cat: 'subscriptions' },
  { name: 'Tithe', emoji: '⛪', cat: 'giving' },
  { name: 'Childcare', emoji: '👶', cat: 'kids' },
];

export function paycheckMonthly(p: PaycheckDraft) {
  return (num(p.amount) ?? 0) * PER_MONTH[p.freq];
}

/** A paycheck draft's schedule, for things that should happen on payday too. */
export function paySchedule(p: PaycheckDraft, today = toISO(new Date())) {
  const weekly = p.freq === 'weekly' || p.freq === 'biweekly';
  return { freq: p.freq, day: weekly ? undefined : p.day, day2: p.freq === 'twiceMonthly' ? p.day2 : undefined, start: weekly ? p.next : today };
}

/** Income category for a paycheck: one with the same name, else the main one if no paycheck uses it yet, else a new one. */
function incomeCategoryFor(name: string): string {
  const s = useStore.getState();
  const same = s.categories.find((c) => c.type === 'income' && c.name.trim().toLowerCase() === name.toLowerCase());
  if (same) return same.id;
  const main = mainIncome(s);
  const mainUsed = main && s.recurring.some((r) => r.direction === 'in' && !r.contribTo && r.categoryId === main.id);
  if (main && !mainUsed) {
    if (main.name !== name) s.saveCategory({ ...main, name });
    return main.id;
  }
  const id = `c-${uid()}`;
  s.saveCategory({ id, name, type: 'income', emoji: main ? '🧑‍💻' : '💼', budget: 0 });
  return id;
}

/** Monthly income budget for a category = everything its regular paychecks add up to. */
function syncIncomeBudget(categoryId: string) {
  const s = useStore.getState();
  const c = s.categories.find((x) => x.id === categoryId);
  if (!c) return;
  const total = s.recurring.filter((r) => r.direction === 'in' && !r.contribTo && !r.paused && r.categoryId === categoryId).reduce((a, r) => a + r.amount * PER_MONTH[r.freq], 0);
  if (total > 0) s.saveCategory({ ...c, budget: Math.round(total) });
}

export function savePaycheckAndBills(pays: PaycheckDraft[], bills: BillDraft[]) {
  const s = useStore.getState();
  const today = toISO(new Date());
  let n = 0;
  pays.forEach((pay, k) => {
    const amt = num(pay.amount);
    if (!pay.on || !amt || amt <= 0 || !pay.to) return;
    const name = pay.name.trim() || (k === 0 ? 'Paycheck' : `Paycheck ${k + 1}`);
    const categoryId = incomeCategoryFor(name);
    const sch = paySchedule(pay, today);
    // Monthly / twice a month: start tomorrow, so a payday that's today isn't logged twice
    // (the person may have already entered it). Weekly ones start on the date they chose.
    useStore.getState().saveRecurring({
      desc: name,
      categoryId,
      direction: 'in',
      amount: r2(amt),
      freq: sch.freq,
      day: sch.day,
      day2: sch.day2,
      start: sch.freq === 'weekly' || sch.freq === 'biweekly' ? sch.start : tomorrowISO(),
      auto: pay.auto,
      to: { type: 'account', id: pay.to },
    });
    // Each income category's monthly budget follows its paychecks (so monthly income = all of them added up).
    syncIncomeBudget(categoryId);
    n++;
  });
  // Bills: also make sure each category's budget covers its bills.
  const perCat = new Map<string, number>();
  for (const b of bills) {
    const a = num(b.amount);
    if (!b.name.trim() || !a || a <= 0 || !b.from) continue;
    const st = useStore.getState();
    const categoryId = b.categoryId.startsWith('starter:') ? ensureStarter(st, b.categoryId.slice(8)) : b.categoryId;
    st.saveRecurring({
      desc: b.name.trim(),
      categoryId,
      direction: 'out',
      amount: r2(a),
      freq: 'monthly',
      day: b.day,
      start: tomorrowISO(),
      auto: b.auto,
      to: { type: 'account', id: b.from },
    });
    perCat.set(categoryId, (perCat.get(categoryId) ?? 0) + a);
    n++;
  }
  const raised: string[] = [];
  for (const [id, total] of perCat) {
    const st = useStore.getState();
    const c = st.categories.find((x) => x.id === id);
    // Everything monthly in that category (including bills added before) must fit its budget.
    const all = st.recurring.filter((r) => r.categoryId === id && r.direction === 'out' && r.freq === 'monthly' && !r.paused).reduce((x, r) => x + r.amount, 0);
    const need = Math.max(total, all);
    if (c && c.budget < need - 0.005) {
      st.saveCategory({ ...c, budget: Math.ceil(need) });
      raised.push(c.name);
    }
  }
  return { n, raised };
}

// ---------- 4. Cards & loans ----------

export interface CardDraft {
  key: string;
  id?: string;
  name: string;
  balance: string;
  apr: string;
  min: string;
  dueDay: number;
  autopay: 'none' | 'min' | 'full';
  from?: string;
}

export interface LoanDraft {
  key: string;
  name: string;
  group: Exclude<DebtGroup, 'creditCard'>;
  balance: string;
  rate: string;
  payment: string;
  day: number;
  auto: boolean;
  from?: string;
}

export function saveDebts(cards: CardDraft[], loans: LoanDraft[], removeIds: string[] = []) {
  let s = useStore.getState();
  const now = Date.now();
  let n = 0;
  for (const id of removeIds) s.deleteAccount(id);
  for (const c of cards) {
    s = useStore.getState();
    const b = num(c.balance);
    if (!c.name.trim() || b === undefined) continue;
    const old = c.id ? s.accounts.find((a) => a.id === c.id) : undefined;
    const id = old?.id ?? uid();
    const min = num(c.min);
    s.saveAccount({
      ...(old ?? {}),
      id,
      name: c.name.trim(),
      kind: 'credit',
      balance: b,
      balanceAsOf: toISO(new Date()),
      balanceSeen: old ? s.txns.filter((t) => t.accountId === old.id).map((t) => t.id) : [],
      balanceSetAt: now,
      apr: num(c.apr),
      minPayment: min,
      dueDay: c.dueDay,
      origAmount: old?.origAmount ?? (b > 0 ? b : undefined),
    });
    n++;
    if (c.autopay !== 'none' && c.from && !s.recurring.some((r) => r.payDebt === `account:${id}`)) {
      // Paying a card moves money; what was bought on it already counted as spending.
      s.saveRecurring({
        desc: `${c.name.trim()} payment`,
        categoryId: '',
        direction: 'out',
        amount: r2(min ?? 0),
        freq: 'monthly',
        day: c.dueDay,
        start: tomorrowISO(),
        auto: true,
        to: { type: 'account', id: c.from },
        payDebt: `account:${id}`,
        asTransfer: true,
        payMode: c.autopay,
      });
    }
  }
  for (const l of loans) {
    s = useStore.getState();
    const b = num(l.balance);
    if (!l.name.trim() || b === undefined) continue;
    const id = uid();
    const pay = num(l.payment);
    s.saveWorthItem({ id, name: l.name.trim(), group: l.group, value: b, rate: num(l.rate), payment: pay, dueDay: l.day, origAmount: b > 0 ? b : undefined });
    n++;
    if (pay && pay > 0 && l.from) {
      const emoji = LOAN_EMOJI[l.group];
      // One setup: budget category, bank, debt and net worth (same as adding a loan on the Worth tab).
      useStore.getState().setupLoanPayment({ debtKey: `item:${id}`, name: l.name.trim(), emoji, amount: pay, day: l.day, from: { type: 'account', id: l.from }, auto: l.auto, startTomorrow: true });
    }
  }
  return n;
}

export const LOAN_KINDS: { g: LoanDraft['group']; label: string }[] = [
  { g: 'autoLoan', label: '🚙 Car' },
  { g: 'studentLoan', label: '🎓 Student' },
  { g: 'mortgage', label: '🏠 Mortgage' },
  { g: 'personalLoan', label: '🤝 Personal' },
  { g: 'medical', label: '🏥 Medical' },
  { g: 'otherDebt', label: '📄 Other' },
];
export const LOAN_EMOJI: Record<LoanDraft['group'], string> = { autoLoan: '🚙', studentLoan: '🎓', mortgage: '🏠', personalLoan: '🤝', medical: '🏥', otherDebt: '📄' };

// ---------- 5. Savings goals & retirement ----------

export interface GoalDraft {
  key: string;
  name: string;
  emoji: string;
  target: string;
  /** Where it's kept: a savings account (its balance counts) or nothing yet (the goal keeps its own total). */
  keptIn?: string;
  monthly: string;
  from?: string;
}

export interface RetireDraft {
  key: string;
  name: string;
  kind: RetirementKind;
  balance: string;
  you: string; // per paycheck (or per month with no paycheck)
  match: string;
}

export const GOAL_SUGGESTIONS = [
  { name: 'Emergency fund', emoji: '🛟', target: '' },
  { name: 'Vacation', emoji: '🏖️', target: '' },
  { name: 'New car', emoji: '🚗', target: '' },
  { name: 'House down payment', emoji: '🏡', target: '' },
  { name: 'Christmas', emoji: '🎄', target: '' },
  { name: 'Wedding', emoji: '💍', target: '' },
];
const GOAL_COLORS = ['#5B4CF0', '#0EA5E9', '#16A36A', '#F59E0B', '#EC4899', '#8B5CF6'];

export function saveSavings(goals: GoalDraft[], retire: RetireDraft[]) {
  let s = useStore.getState();
  let n = 0;
  const pay = s.recurring.find((r) => r.direction === 'in' && !r.paused && !r.contribTo);
  goals.forEach((g, i) => {
    s = useStore.getState();
    const t = num(g.target);
    if (!g.name.trim() || !t || t <= 0) return;
    const monthly = num(g.monthly);
    // Counts as savings in a budget category of its own (or the matching starter one).
    const existingCat = s.categories.find((c) => (c.type === 'savings' || c.type === 'investment') && c.name.toLowerCase() === g.name.trim().toLowerCase());
    const categoryId = existingCat?.id ?? `goal-${uid()}`;
    if (!existingCat) s.saveCategory({ id: categoryId, name: g.name.trim(), type: 'savings', budget: Math.round(monthly ?? 0), emoji: g.emoji });
    else if (monthly && existingCat.budget < monthly) s.saveCategory({ ...existingCat, budget: Math.round(monthly) });
    const linked: MoneyRef | undefined = g.keptIn ? { type: 'account', id: g.keptIn } : undefined;
    const goalId = useStore.getState().saveGoal({
      name: g.name.trim(),
      emoji: g.emoji,
      color: GOAL_COLORS[i % GOAL_COLORS.length],
      target: t,
      mode: linked ? 'account' : 'own',
      linked,
      share: linked ? 100 : undefined,
      countInBudget: true,
      categoryId,
    });
    n++;
    if (monthly && monthly > 0 && g.from && g.from !== g.keptIn) {
      useStore.getState().saveRecurring({
        desc: g.name.trim(),
        categoryId,
        direction: 'out',
        amount: r2(monthly),
        freq: 'monthly',
        day: pay?.day ?? 1,
        start: tomorrowISO(),
        auto: true,
        to: { type: 'account', id: g.from },
        goalId,
      });
    }
  });
  for (const r of retire) {
    s = useStore.getState();
    const bal = num(r.balance);
    if (!r.name.trim() || bal === undefined) continue;
    const id = uid();
    const you = num(r.you) ?? 0;
    const match = num(r.match) ?? 0;
    const per = pay ? PER_MONTH[pay.freq] : 1;
    s.saveWorthItem({ id, name: r.name.trim(), group: 'retirement', retirementKind: r.kind, value: bal, monthlyYou: Math.round(you * per) || undefined, monthlyEmployer: Math.round(match * per) || undefined });
    n++;
    const incomeCat = mainIncome(s);
    if (you > 0 && incomeCat) {
      // Taken out of each paycheck (or monthly), counted as retirement savings in the budget.
      let cat = s.categories.find((c) => (c.type === 'savings' || c.type === 'investment') && /retire|401|ira/i.test(c.name));
      if (!cat) {
        cat = { id: uid(), name: 'Retirement', type: 'investment', budget: 0, emoji: '🌴' };
        s.saveCategory(cat);
      }
      // The budget should cover every contribution into it (a starter guess isn't added on top).
      const others = useStore.getState().recurring.filter((x) => x.contribTo && x.categoryId === cat!.id).reduce((t, x) => t + x.amount * PER_MONTH[x.freq], 0);
      const need = Math.round(others + you * per);
      if (cat.budget < need) useStore.getState().saveCategory({ ...cat, budget: need });
      useStore.getState().saveRecurring({
        desc: `${r.name.trim()} contribution`,
        categoryId: cat.id,
        direction: 'out',
        amount: r2(you),
        freq: pay?.freq ?? 'monthly',
        day: pay ? pay.day : 1,
        day2: pay?.day2,
        start: pay && (pay.freq === 'weekly' || pay.freq === 'biweekly') ? nextOnOrAfter(pay.start, pay.freq, tomorrowISO()) : tomorrowISO(),
        auto: true,
        to: { type: 'item', id },
        contribTo: `item:${id}`,
        match: match > 0 ? r2(match) : undefined,
        incomeCategoryId: incomeCat.id,
      });
    }
  }
  return n;
}

/** The first date on a weekly / every-2-weeks schedule that's on or after `from`. */
function nextOnOrAfter(anchor: string, freq: Freq, from: string) {
  const step = freq === 'weekly' ? 7 : 14;
  let d = anchor;
  while (d < from) d = plusDays(d, step);
  while (plusDays(d, -step) >= from) d = plusDays(d, -step);
  return d;
}
