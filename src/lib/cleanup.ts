/**
 * Keeping the budget consistent when a category or account is deleted: spending always stays
 * counted somewhere, and bills never keep paying from an account that's gone.
 */
import { Account, Category, CategoryType, Goal, MoneyRef, Recurring, Txn, WorthItem } from './types';

type Budget = { categories: Category[]; txns: Txn[]; recurring: Recurring[]; goals: Goal[] };

/** Where things go when no other category is picked. Loan payments get their own, so other spending never counts as a loan payment. */
const FALLBACK: Record<'income' | 'debt' | 'other', Category> = {
  income: { id: 'uncat-income', name: 'Other income', type: 'income', emoji: '💵', budget: 0 },
  debt: { id: 'uncat-debt', name: 'Other debt payments', type: 'debt', emoji: '💳', budget: 0 },
  other: { id: 'uncat', name: 'Uncategorized', type: 'variable', emoji: '❔', budget: 0 },
};
const fallbackFor = (type: CategoryType, hasDebt: boolean) => FALLBACK[type === 'income' ? 'income' : hasDebt ? 'debt' : 'other'];
const debtKeysOf = (c: Category) => c.debtKeys ?? (c.debtKey ? [c.debtKey] : []);

/** How much uses a category: past transactions, plus bills, paychecks and goals set up with it. */
export function categoryUse(s: Budget, id: string) {
  return {
    txns: s.txns.filter((t) => t.categoryId === id).length,
    setups: s.recurring.filter((r) => r.categoryId === id || r.incomeCategoryId === id).length + s.goals.filter((g) => g.categoryId === id && !s.recurring.some((r) => r.goalId === g.id)).length,
  };
}

/** Categories a deleted one can hand its things to: income to income, loan payments to debt, anything else to any spending. */
export function moveChoices(categories: Category[], c: Category) {
  const debt = debtKeysOf(c).length > 0;
  return categories.filter((x) => x.id !== c.id && (c.type === 'income' ? x.type === 'income' : debt ? x.type === 'debt' : x.type !== 'income'));
}

export function moveCategory<S extends Budget>(s: S, id: string, moveTo?: string): Partial<Budget> {
  const gone = s.categories.find((c) => c.id === id);
  const rest = s.categories.filter((c) => c.id !== id);
  if (!gone) return {};
  const use = categoryUse(s, id);
  if (!use.txns && !use.setups) return { categories: rest };
  const keys = debtKeysOf(gone);
  let to = moveTo ? rest.find((c) => c.id === moveTo) : undefined;
  let categories = rest;
  if (!to) {
    const f = fallbackFor(gone.type, keys.length > 0);
    // Deleting the catch-all itself: it stays while something still uses it.
    if (f.id === id) return {};
    to = rest.find((c) => c.id === f.id) ?? f;
    if (!rest.includes(to)) categories = [...rest, to];
  }
  const target = to.id;
  if (keys.length) categories = categories.map((c) => (c.id === target ? { ...c, debtKeys: [...new Set([...debtKeysOf(c), ...keys])], debtKey: undefined } : c));
  return {
    categories,
    txns: s.txns.map((t) => (t.categoryId === id ? { ...t, categoryId: target } : t)),
    recurring: s.recurring.map((r) =>
      r.categoryId === id || r.incomeCategoryId === id
        ? { ...r, categoryId: r.categoryId === id ? target : r.categoryId, ...(r.incomeCategoryId === id ? { incomeCategoryId: target } : {}) }
        : r,
    ),
    goals: s.goals.map((g) => (g.categoryId === id ? { ...g, categoryId: target } : g)),
  };
}

/** Transactions whose category no longer exists go to a catch-all, so they count again. Undefined when there are none. */
export function adoptOrphans(s: Pick<Budget, 'categories' | 'txns'>): Pick<Budget, 'categories' | 'txns'> | undefined {
  const ids = new Set(s.categories.map((c) => c.id));
  const lost = (t: Txn) => !!t.categoryId && !ids.has(t.categoryId);
  if (!s.txns.some(lost)) return undefined;
  const add = new Map<string, Category>();
  const txns = s.txns.map((t) => {
    if (!lost(t)) return t;
    const f = t.direction === 'in' ? FALLBACK.income : t.paysDebt ? FALLBACK.debt : FALLBACK.other;
    if (!ids.has(f.id)) add.set(f.id, f);
    return { ...t, categoryId: f.id };
  });
  return { txns, categories: [...s.categories, ...add.values()] };
}

const same = (a: MoneyRef, b: MoneyRef) => a.type === b.type && a.id === b.id;

/** Bills and paychecks that use an account (including part of a split paycheck). */
export function usesPlace(r: Recurring, ref: MoneyRef) {
  return !r.contribTo && (r.split?.length ? r.split.some((p) => same(p.ref, ref)) : same(r.to, ref));
}

export function replacePlace(recurring: Recurring[], from: MoneyRef, to: MoneyRef) {
  return recurring.map((r) =>
    usesPlace(r, from) ? { ...r, to: same(r.to, from) ? to : r.to, split: r.split?.map((p) => (same(p.ref, from) ? { ...p, ref: to } : p)) } : r,
  );
}

/** Is every account this one uses still there? */
export function hasPlace(r: Recurring, accounts: Account[], items: WorthItem[]) {
  if (r.contribTo) return true;
  const there = (ref: MoneyRef) => (ref.type === 'account' ? accounts.some((a) => a.id === ref.id) : items.some((i) => i.id === ref.id));
  return r.split?.length ? r.split.every((p) => there(p.ref)) : there(r.to);
}

/** Pauses anything whose account is gone, instead of logging it to nowhere. */
export function pauseWithoutPlace(recurring: Recurring[], accounts: Account[], items: WorthItem[]) {
  if (recurring.every((r) => r.paused || hasPlace(r, accounts, items))) return recurring;
  return recurring.map((r) => (r.paused || hasPlace(r, accounts, items) ? r : { ...r, paused: true }));
}
