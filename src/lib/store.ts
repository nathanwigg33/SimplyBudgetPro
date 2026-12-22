import { SETUP_STEPS, SetupStep } from './setupSteps';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { monthKey, shiftMonth, toISO, uid } from './format';
import { summarize, worthLines } from './networth';
import { starterAccounts, starterCategories } from './seed';
import { autopayAmount, catDebtKeys, getDebts, interestDue } from './debt';
import { DEFAULT_FAVORITES } from './nav';
import { doneAfterChange, dueDates, splitAmount, txnId } from './recurring';
import { goalTxn } from './goals';
import { adoptOrphans, moveCategory, pauseWithoutPlace, replacePlace } from './cleanup';
import { Account, Category, DebtPlan, Goal, MoneyRef, NotifyPrefs, Recurring, RetirementPlan, Transfer, Txn, WorthItem, WorthSnapshot } from './types';

/** Everything on, a morning round-up at 8, bills a day ahead, in this device's time zone. */
export const DEFAULT_NOTIFY: NotifyPrefs = {
  bills: true,
  budget: true,
  logs: true,
  goals: true,
  hour: 8,
  days: 1,
  tz: (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago';
    } catch {
      return 'America/Chicago';
    }
  })(),
};

interface State {
  onboarded: boolean; // false until the person finishes setup (or restores a backup)
  name: string;
  warnAt: number; // 0.9 = warn when a category is 90% used
  categories: Category[];
  accounts: Account[];
  txns: Txn[];
  month: string; // month being viewed, YYYY-MM
  hydrated: boolean;
  worthItems: WorthItem[];
  transfers: Transfer[];
  recurring: Recurring[];
  goals: Goal[];
  debtPlan: DebtPlan;
  /** Tabs pinned to the bottom bar (up to 4), in order. */
  navFavorites: string[];
  notify: NotifyPrefs;
  /** Setup steps still to do (skipped or not reached yet): shown on Home as "Finish setting up". */
  setupTodo: SetupStep[];
  snapshots: WorthSnapshot[];
  retirement: RetirementPlan;

  setName: (n: string) => void;
  setMonth: (m: string) => void;
  completeSetup: (d: { name: string; income: number; categoryIds: string[] }) => void;
  saveTxn: (t: Omit<Txn, 'id'> & { id?: string }) => void;
  deleteTxn: (id: string) => void;
  saveCategory: (c: Omit<Category, 'id'> & { id?: string }) => void;
  /** Links a debt to a budget category (several debts can share one), or unlinks it with catId undefined. A debt belongs to one category. */
  linkCategory: (catId: string | undefined, debtKey: string) => void;
  /** Removes a category. Everything in it (past spending, bills, goals) moves to `moveTo`, or to Uncategorized. */
  deleteCategory: (id: string, moveTo?: string) => void;
  saveAccount: (a: Omit<Account, 'id'> & { id?: string }) => void;
  /** Removes an account. Its bills and paychecks move to `moveTo`; without one they're paused until you pick a new account. */
  deleteAccount: (id: string, moveTo?: MoneyRef) => void;
  /** reanchor: the value was typed in just now (default). False keeps the old anchor so past transfers still count. */
  saveWorthItem: (i: Omit<WorthItem, 'id' | 'updated' | 'updatedAt'> & { id?: string; reanchor?: boolean }) => void;
  saveTransfer: (t: Omit<Transfer, 'id' | 'createdAt'> & { id?: string }) => void;
  deleteTransfer: (id: string) => void;
  saveRecurring: (r: Omit<Recurring, 'id'> & { id?: string }) => void;
  deleteRecurring: (id: string) => void;
  /** Logs one date of a recurring item (optionally with a different amount this time). */
  logRecurring: (id: string, date: string, amount?: number) => void;
  skipRecurring: (id: string, date: string) => void;
  /** Logs every automatic item whose date has come. */
  runRecurring: (today: string) => number;
  setDebtPlan: (p: Partial<DebtPlan>) => void;
  setNavFavorites: (keys: string[]) => void;
  setNotify: (p: Partial<NotifyPrefs>) => void;
  setSetupTodo: (steps: SetupStep[]) => void;
  saveGoal: (g: Omit<Goal, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => string;
  /** Removes a goal and its automatic contributions (its past deposits stay in your history). */
  deleteGoal: (id: string) => void;
  /** Money into a goal (from `other`) or back out of it (to `other`). */
  moveGoalMoney: (goalId: string, move: 'in' | 'out', other: MoneyRef, amount: number, date?: string) => void;
  /**
   * The budget category a loan's payments count in: the given one (linked to the loan if it
   * isn't yet), the one already linked, or a new "<loan> payment" category. Returns its id.
   */
  ensureDebtCategory: (o: { debtKey: string; name: string; emoji: string; amount?: number; categoryId?: string }) => string;
  /** One-step loan payment: budget category + link + monthly automatic payment, logged now if due. */
  setupLoanPayment: (o: {
    debtKey: string;
    name: string;
    emoji: string;
    amount: number;
    day: number;
    from: MoneyRef;
    auto: boolean;
    categoryId?: string;
    recurringId?: string;
    /** For a loan you just added: this month's payment is probably already made, so start tomorrow. */
    startTomorrow?: boolean;
  }) => void;
  /** APR, minimum payment and due day for a card or loan (budget account or Worth tab item). */
  /** Only the fields passed are changed (pass undefined to clear one). */
  setDebtDetails: (ref: MoneyRef, d: { apr?: number; min?: number; dueDay?: number; origAmount?: number; origDate?: string }) => void;
  /** Sets what you owe on a card or loan to an exact amount (e.g. from a statement). Later payments move it from there. */
  setDebtBalance: (ref: MoneyRef, amount: number) => void;
  deleteWorthItem: (id: string) => void;
  setRetirement: (p: Partial<RetirementPlan>) => void;
  clearSamples: () => void;
  resetAll: () => void;
  restore: (d: {
    name: string;
    categories: Category[];
    accounts: Account[];
    txns: Txn[];
    warnAt?: number;
    worthItems?: WorthItem[];
    transfers?: Transfer[];
    recurring?: Recurring[];
    goals?: Goal[];
    debtPlan?: DebtPlan;
    navFavorites?: string[];
    notify?: NotifyPrefs;
    snapshots?: WorthSnapshot[];
    retirement?: RetirementPlan;
  }) => void;
}

function upsert<T extends { id: string }>(list: T[], item: Omit<T, 'id'> & { id?: string }): T[] {
  if (item.id && list.some((x) => x.id === item.id)) {
    return list.map((x) => (x.id === item.id ? ({ ...x, ...item } as T) : x));
  }
  return [...list, { ...item, id: item.id ?? uid() } as T];
}

const blank = () => ({
  onboarded: false,
  name: '',
  categories: starterCategories(0),
  accounts: starterAccounts,
  txns: [] as Txn[],
  month: monthKey(new Date()),
  worthItems: [] as WorthItem[],
  transfers: [] as Transfer[],
  recurring: [] as Recurring[],
  goals: [] as Goal[],
  debtPlan: { strategy: 'avalanche', extra: 0, start: {}, celebrated: [] } as DebtPlan,
  navFavorites: DEFAULT_FAVORITES,
  notify: DEFAULT_NOTIFY,
  setupTodo: [] as SetupStep[],
  snapshots: [] as WorthSnapshot[],
  retirement: { retireAge: 65, growth: 7 } as RetirementPlan,
});

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...blank(),
      warnAt: 0.9,
      hydrated: false,

      setName: (name) => set({ name }),
      setMonth: (month) => set({ month }),
      completeSetup: ({ name, income, categoryIds }) =>
        set({ onboarded: true, name: name.trim(), categories: starterCategories(income, categoryIds), month: monthKey(new Date()), setupTodo: [...SETUP_STEPS] }),
      saveTxn: (t) =>
        set((s) => {
          const old = t.id ? s.txns.find((x) => x.id === t.id) : undefined;
          const full = { ...old, ...t, id: t.id ?? uid(), createdAt: old?.createdAt ?? Date.now() } as Txn;
          return { txns: upsert(s.txns, linkDebt(s, full, old)) };
        }),
      deleteTxn: (id) => set((s) => ({ txns: s.txns.filter((t) => t.id !== id) })),
      saveCategory: (c) =>
        set((s) => {
          // A new amount counts from this month on; earlier months keep the one they had.
          const old = c.id ? s.categories.find((x) => x.id === c.id) : undefined;
          const through = shiftMonth(monthKey(new Date()), -1);
          const past = old?.past ?? [];
          const changed = !!old && (old.budget > 0 || past.length > 0) && Math.abs(old.budget - c.budget) >= 0.005 && !past.some((p) => p.through === through) && s.txns.some((t) => t.date.slice(0, 7) <= through);
          return { categories: upsert(s.categories, changed ? { ...c, past: [...past, { through, budget: old!.budget }] } : c) };
        }),
      linkCategory: (catId, debtKey) =>
        set((s) => ({
          categories: s.categories.map((c) => {
            const keys = catDebtKeys(c).filter((k) => k !== debtKey);
            if (c.id === catId) keys.push(debtKey);
            return { ...c, debtKeys: keys.length ? keys : undefined, debtKey: undefined };
          }),
        })),
      deleteCategory: (id, moveTo) => set((s) => moveCategory(s, id, moveTo)),
      saveAccount: (a) => set((s) => ({ accounts: upsert(s.accounts, a) })),
      deleteAccount: (id, moveTo) =>
        set((s) => {
          const accounts = s.accounts.filter((a) => a.id !== id);
          const moved = moveTo ? replacePlace(s.recurring, { type: 'account', id }, moveTo) : s.recurring;
          return { accounts, recurring: pauseWithoutPlace(pruneOrphans(moved, accounts, s.worthItems), accounts, s.worthItems) };
        }),
      saveWorthItem: ({ reanchor = true, ...i }) =>
        set((s) => {
          const old = i.id ? s.worthItems.find((x) => x.id === i.id) : undefined;
          const anchor = reanchor || !old ? { updated: toISO(new Date()), updatedAt: Date.now() } : { updated: old.updated, updatedAt: old.updatedAt };
          return { worthItems: upsert(s.worthItems, { ...i, ...anchor }) };
        }),
      saveTransfer: (t) =>
        set((s) => {
          const old = t.id ? s.transfers.find((x) => x.id === t.id) : undefined;
          // Editing keeps its original time so it still counts against the same balances.
          return { transfers: upsert(s.transfers, { ...t, createdAt: old?.createdAt ?? Date.now() }) };
        }),
      deleteTransfer: (id) => set((s) => ({ transfers: s.transfers.filter((t) => t.id !== id) })),
      saveRecurring: (r) =>
        set((s) => {
          const old = r.id ? s.recurring.find((x) => x.id === r.id) : undefined;
          return { recurring: upsert(s.recurring, old ? { ...r, lastDone: doneAfterChange(old, { ...old, ...r }) } : r) };
        }),
      deleteRecurring: (id) => set((s) => ({ recurring: s.recurring.filter((r) => r.id !== id) })),
      logRecurring: (id, date, amount) =>
        set((s) => {
          const r = s.recurring.find((x) => x.id === id);
          if (!r) return {};
          const out = applyOccurrence(s, r, date, amount);
          return {
            txns: out.txns,
            transfers: out.transfers,
            recurring: s.recurring.map((x) => (x.id === id ? { ...x, lastDone: !x.lastDone || date > x.lastDone ? date : x.lastDone } : x)),
          };
        }),
      skipRecurring: (id, date) =>
        set((s) => ({ recurring: s.recurring.map((x) => (x.id === id ? { ...x, lastDone: !x.lastDone || date > x.lastDone ? date : x.lastDone } : x)) })),
      setDebtPlan: (p) => set((s) => ({ debtPlan: { ...s.debtPlan, ...p } })),
      setNavFavorites: (keys) => set({ navFavorites: keys }),
      setNotify: (p) => set((s) => ({ notify: { ...s.notify, ...p } })),
      setSetupTodo: (steps) => set({ setupTodo: steps }),
      saveGoal: (g) => {
        const id = g.id ?? uid();
        set((s) => {
          const old = s.goals.find((x) => x.id === id);
          const next: Goal = { ...(old ?? {}), ...g, id, createdAt: old?.createdAt ?? g.createdAt ?? Date.now() } as Goal;
          return { goals: old ? s.goals.map((x) => (x.id === id ? next : x)) : [...s.goals, next] };
        });
        return id;
      },
      deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((g) => g.id !== id), recurring: s.recurring.filter((r) => r.goalId !== id) })),
      moveGoalMoney: (goalId, move, other, amount, date) => {
        const g = get().goals.find((x) => x.id === goalId);
        if (!g || !(amount > 0)) return;
        const t = goalTxn(g, move, other, amount, date);
        set((s) => ({ txns: [...s.txns, t] }));
      },
      ensureDebtCategory: ({ debtKey, name, emoji, amount, categoryId }) => {
        const st = get();
        const linked = st.categories.find((c) => catDebtKeys(c).includes(debtKey));
        let id = categoryId ?? linked?.id;
        if (!id) {
          id = uid();
          st.saveCategory({ id, name: `${name} payment`, type: 'debt', budget: Math.round(amount ?? 0), emoji });
        }
        if (!catDebtKeys(get().categories.find((c) => c.id === id)).includes(debtKey)) get().linkCategory(id, debtKey);
        // The budget covers at least every loan payment that counts in it (e.g. several student loans).
        const c = get().categories.find((x) => x.id === id);
        if (c && amount) {
          const keys = catDebtKeys(c);
          const others = get()
            .recurring.filter((r) => r.payDebt && r.payDebt !== debtKey && keys.includes(r.payDebt) && !r.asTransfer)
            .reduce((sum, r) => sum + r.amount, 0);
          const need = Math.round(others + amount);
          if (c.budget < need) get().saveCategory({ ...c, budget: need });
        }
        return id;
      },
      setupLoanPayment: ({ debtKey, name, emoji, amount, day, from, auto, categoryId, recurringId, startTomorrow }) => {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const catId = get().ensureDebtCategory({ debtKey, name, emoji, amount, categoryId });
        const old = recurringId ? get().recurring.find((r) => r.id === recurringId) : undefined;
        get().saveRecurring({
          id: recurringId,
          desc: `${name} payment`,
          categoryId: catId,
          direction: 'out',
          amount: Math.round(amount * 100) / 100,
          freq: 'monthly',
          day,
          start: old?.start ?? toISO(startTomorrow ? tomorrow : new Date()),
          auto,
          to: from,
          payDebt: debtKey,
          asTransfer: false,
          payMode: 'fixed',
          lastDone: old?.lastDone,
        });
        get().runRecurring(toISO(new Date())); // due today? log it now
      },
      setDebtDetails: (ref, d) =>
        set((s) => {
          const has = (k: string) => Object.prototype.hasOwnProperty.call(d, k);
          const common = {
            ...(has('dueDay') ? { dueDay: d.dueDay } : {}),
            ...(has('origAmount') ? { origAmount: d.origAmount } : {}),
            ...(has('origDate') ? { origDate: d.origDate } : {}),
          };
          return ref.type === 'account'
            ? {
                accounts: s.accounts.map((a) =>
                  a.id === ref.id ? { ...a, ...common, ...(has('apr') ? { apr: d.apr } : {}), ...(has('min') ? { minPayment: d.min } : {}) } : a,
                ),
              }
            : {
                worthItems: s.worthItems.map((i) =>
                  i.id === ref.id ? { ...i, ...common, ...(has('apr') ? { rate: d.apr } : {}), ...(has('min') ? { payment: d.min } : {}) } : i,
                ),
              };
        }),
      setDebtBalance: (ref, amount) =>
        set((s) => {
          const now = Date.now();
          const today = toISO(new Date());
          if (ref.type === 'account')
            return {
              accounts: s.accounts.map((a) =>
                a.id === ref.id
                  ? { ...a, balance: amount, balanceAsOf: today, balanceSeen: s.txns.filter((t) => t.accountId === a.id).map((t) => t.id), balanceSetAt: now }
                  : a,
              ),
            };
          return { worthItems: s.worthItems.map((i) => (i.id === ref.id ? { ...i, value: amount, updated: today, updatedAt: now } : i)) };
        }),
      runRecurring: (today) => {
        // Spending left in a category that was deleted (here before this fix, or on another device) counts as Uncategorized.
        const fixed = adoptOrphans(get());
        if (fixed) set(fixed);
        const s = get();
        let cur: Ledger = s;
        let count = 0;
        // Clean up anything left behind by a 401(k), loan or card that was deleted, and point
        // loan payments whose budget category was deleted at the category that loan belongs to now.
        const live = pauseWithoutPlace(repairDebtCategories(pruneOrphans(s.recurring, s.accounts, s.worthItems), s.categories), s.accounts, s.worthItems);
        if (live !== s.recurring) set({ recurring: live });
        const recurring = live.map((r) => {
          if (!r.auto) return r;
          const dates = dueDates(r, today);
          if (!dates.length) return r;
          // One date at a time, so each payment sees the balance the last one left.
          for (const d of dates) {
            const before = cur.txns.length + cur.transfers.length;
            cur = { ...cur, ...applyOccurrence(cur, r, d) };
            count += Math.max(0, cur.txns.length + cur.transfers.length - before) || 1;
          }
          return { ...r, lastDone: dates[dates.length - 1] };
        });
        if (!count) return 0;
        set({ txns: cur.txns, transfers: cur.transfers, recurring });
        return count;
      },
      deleteWorthItem: (id) =>
        set((s) => {
          const worthItems = s.worthItems.filter((i) => i.id !== id);
          return { worthItems, recurring: pauseWithoutPlace(pruneOrphans(s.recurring, s.accounts, worthItems), s.accounts, worthItems) };
        }),
      setRetirement: (p) => set((s) => ({ retirement: { ...s.retirement, ...p } })),
      clearSamples: () => set((s) => ({ txns: s.txns.filter((t) => !t.sample) })),
      restore: (d) =>
        set((s) => ({
          onboarded: true,
          name: d.name ?? s.name,
          warnAt: d.warnAt ?? s.warnAt,
          categories: d.categories,
          accounts: d.accounts,
          txns: d.txns,
          worthItems: d.worthItems ?? [],
          transfers: d.transfers ?? [],
          recurring: d.recurring ?? [],
          goals: d.goals ?? [],
          debtPlan: d.debtPlan ?? s.debtPlan,
          navFavorites: d.navFavorites ?? s.navFavorites,
          notify: d.notify ?? s.notify,
          snapshots: d.snapshots ?? [],
          retirement: d.retirement ?? s.retirement,
          month: monthKey(new Date()),
        })),
      resetAll: () => set(blank()),
    }),
    {
      name: 'simplybudgetpro-v1',
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated, month, ...rest }) => rest,
      // Anyone who used version 1 already has their own data: skip setup for them.
      migrate: (persisted: any, version) => {
        if (version < 2 && persisted) persisted.onboarded = true;
        return persisted;
      },
      onRehydrateStorage: () => () => useStore.setState({ hydrated: true }),
    },
  ),
);

/**
 * Keeps one net worth snapshot per day (today's is overwritten as balances change),
 * which is what the net worth chart draws.
 */
function recordSnapshot(s: State) {
  if (!s.hydrated) return;
  const lines = worthLines(s.accounts, s.worthItems, s.txns, s.transfers, s.goals);
  const last = s.snapshots[s.snapshots.length - 1];
  if (lines.length === 0 && !last) return;
  const { assets, debts } = summarize(lines);
  const today = toISO(new Date());
  if (last && last.assets === assets && last.debts === debts) return;
  const rest = last?.date === today ? s.snapshots.slice(0, -1) : s.snapshots;
  useStore.setState({ snapshots: [...rest, { date: today, assets, debts }] });
}
useStore.subscribe(recordSnapshot);

/** The transaction(s) one date of a recurring item creates: one per account when a paycheck is split. */
function recurringTxns(r: Recurring, date: string, amount: number): Txn[] {
  const pieces = r.direction === 'in' && r.split?.length ? splitAmount(amount, r.split) : [{ ref: r.to, amount }];
  const now = Date.now();
  return pieces
    .filter((p) => p.amount > 0)
    .map((p, i) => ({
      id: txnId(r, date, i),
      date,
      desc: r.desc,
      categoryId: r.categoryId,
      accountId: p.ref.type === 'account' ? p.ref.id : '',
      itemId: p.ref.type === 'item' ? p.ref.id : undefined,
      amount: p.amount,
      direction: r.direction,
      recurringId: r.id,
      createdAt: now,
      paysDebt: r.payDebt,
    }));
}

/**
 * If a payment's category is linked to a debt, record which debt and how much of it lowered the
 * balance: the payment minus one month's interest on what's owed (like a lender's statement).
 */
function linkDebt(s: Pick<State, 'categories' | 'accounts' | 'worthItems' | 'txns' | 'transfers'>, t: Txn, old?: Txn): Txn {
  const keys = t.direction === 'out' ? catDebtKeys(s.categories.find((c) => c.id === t.categoryId)) : [];
  // One linked debt: it's that one. Several: the one picked on the transaction (or by its automatic payment).
  const key = keys.length === 1 ? keys[0] : t.paysDebt && keys.includes(t.paysDebt) ? t.paysDebt : undefined;
  if (!key) return { ...t, paysDebt: undefined, debtPrincipal: undefined };
  // Editing without changing the amount or debt keeps the original split.
  if (old && old.paysDebt === key && old.amount === t.amount && old.debtPrincipal !== undefined) return { ...t, paysDebt: key, debtPrincipal: old.debtPrincipal };
  const others = s.txns.filter((x) => x.id !== t.id);
  const debt = getDebts(s.accounts, s.worthItems, others, s.transfers).find((d) => d.key === key);
  if (!debt) return { ...t, paysDebt: undefined, debtPrincipal: undefined };
  const interest = interestDue(debt, others, t.date);
  const principal = Math.max(0, Math.min(debt.balance, Math.round((t.amount - interest) * 100) / 100));
  return { ...t, paysDebt: key, debtPrincipal: principal };
}

type Ledger = Pick<State, 'categories' | 'accounts' | 'worthItems' | 'txns' | 'transfers'> & { goals?: Goal[] };

/** The amount an automatic debt payment will be on a given day (minimum or full balance change as the debt shrinks). */
/** Drop automatic contributions and debt payments whose 401(k), loan or card no longer exists. */
export function pruneOrphans(recurring: Recurring[], accounts: Account[], items: WorthItem[]) {
  const exists = (ref?: string) => {
    if (!ref) return true;
    const [type, id] = [ref.slice(0, ref.indexOf(':')), ref.slice(ref.indexOf(':') + 1)];
    return type === 'account' ? accounts.some((a) => a.id === id) : items.some((i) => i.id === id);
  };
  const kept = recurring.filter((r) => exists(r.contribTo) && exists(r.payDebt));
  return kept.length === recurring.length ? recurring : kept;
}

/** A loan payment whose category no longer exists goes to the category that loan is linked to now. */
export function repairDebtCategories(recurring: Recurring[], categories: Category[]) {
  let changed = false;
  const out = recurring.map((r) => {
    if (!r.payDebt || r.asTransfer || categories.some((c) => c.id === r.categoryId)) return r;
    const home = categories.find((c) => catDebtKeys(c).includes(r.payDebt!));
    if (!home) return r;
    changed = true;
    return { ...r, categoryId: home.id };
  });
  return changed ? out : recurring;
}

export { autopayAmount };

/** Logs one date of a recurring item: a bill/paycheck as transactions, or a card payment as a transfer. */
function applyOccurrence(s: Ledger, r: Recurring, date: string, amount?: number): { txns: Txn[]; transfers: Transfer[] } {
  if (r.asTransfer && r.payDebt) {
    const d = getDebts(s.accounts, s.worthItems, s.txns, s.transfers).find((x) => x.key === r.payDebt);
    const amt = Math.round((amount ?? autopayAmount(s, r)) * 100) / 100;
    const id = `rec-${r.id}-${date}`;
    if (!d || amt <= 0.005) return { txns: s.txns, transfers: s.transfers }; // nothing owed: skip quietly
    const t: Transfer = { id, kind: d.kind === 'Credit card' ? 'card' : 'loan', date, createdAt: Date.now(), amount: amt, from: r.to, to: d.ref, note: r.desc };
    return { txns: s.txns, transfers: [...s.transfers.filter((x) => x.id !== id), t] };
  }
  if (r.goalId) {
    // A savings goal's automatic contribution: from `to` into the goal.
    const g = s.goals?.find((x) => x.id === r.goalId);
    const id = `rec-${r.id}-${date}`;
    if (!g) return { txns: s.txns, transfers: s.transfers };
    const t = goalTxn(g, 'in', r.to, amount ?? r.amount, date, { id, recurringId: r.id, desc: r.desc || g.name });
    return { txns: [...s.txns.filter((x) => x.id !== id), t], transfers: s.transfers };
  }
  if (r.contribTo) {
    // Came out of your paycheck: count it as pay you earned and as money saved, so left-to-spend is unchanged.
    const amt = Math.round((amount ?? r.amount) * 100) / 100;
    const base = { date, accountId: '', amount: amt, recurringId: r.id, createdAt: Date.now() };
    const match = matchFor(s.txns, r, date);
    const pay: Txn = { ...base, id: `rec-${r.id}-${date}-pay`, desc: `${r.desc} (from paycheck)`, categoryId: r.incomeCategoryId ?? '', direction: 'in' };
    const save: Txn = { ...base, id: `rec-${r.id}-${date}-save`, desc: r.desc, categoryId: r.categoryId, direction: 'out', toItem: r.contribTo.replace(/^item:/, ''), match: match || undefined };
    const ids = new Set([pay.id, save.id]);
    return { txns: [...s.txns.filter((t) => !ids.has(t.id)), ...(r.incomeCategoryId ? [pay] : []), save], transfers: s.transfers };
  }
  const made = recurringTxns(r, date, amount ?? r.amount);
  const ids = new Set(made.map((t) => t.id));
  let txns = s.txns.filter((t) => !ids.has(t.id));
  for (const t of made) txns = [...txns, linkDebt({ ...s, txns }, t)];
  return { txns, transfers: s.transfers };
}

/** Employer match already added this calendar year by a contribution (not counting `date` itself). */
export function matchThisYear(txns: Txn[], r: Recurring, year: string, exceptDate?: string) {
  return txns
    .filter((t) => t.recurringId === r.id && t.match && t.date.startsWith(year) && t.date !== exceptDate)
    .reduce((a, t) => a + (t.match ?? 0), 0);
}

/** This payday's match: the usual amount, cut down (or to $0) once the yearly max is reached. */
function matchFor(txns: Txn[], r: Recurring, date: string) {
  const m = r.match ?? 0;
  if (!m || !r.matchCapYear) return m;
  const left = Math.max(0, r.matchCapYear - matchThisYear(txns, r, date.slice(0, 4), date));
  return Math.round(Math.min(m, left) * 100) / 100;
}
