import { Account, AssetGroup, DebtGroup, Goal, MoneyRef, RetirementKind, RetirementPlan, Transfer, Txn, WorthGroup, WorthItem } from './types';
import { tc } from './theme';

export type Access = 'now' | 'soon' | 'locked';

export const assetGroups: { g: AssetGroup; label: string; emoji: string; color: string; access: Access; hint: string }[] = [
  { g: 'cash', label: 'Cash & savings', emoji: '🏦', color: tc('#0EA5E9'), access: 'now', hint: 'Other checking, savings, high-yield savings, CDs' },
  { g: 'investments', label: 'Investments', emoji: '📈', color: tc('#0F9D8F'), access: 'soon', hint: 'Brokerage accounts, stocks, ETFs, bonds' },
  { g: 'retirement', label: 'Retirement', emoji: '🌴', color: tc('#5B4CF0'), access: 'locked', hint: '401(k), IRA, Roth IRA, 403(b), HSA, pension' },
  { g: 'crypto', label: 'Crypto', emoji: '🪙', color: tc('#E8930C'), access: 'soon', hint: 'Bitcoin, Ethereum, exchange balances' },
  { g: 'property', label: 'Real estate', emoji: '🏡', color: tc('#16A36A'), access: 'locked', hint: 'Your home, land, rental property' },
  { g: 'vehicle', label: 'Vehicles', emoji: '🚗', color: tc('#7C5A3C'), access: 'locked', hint: 'Cars, trucks, motorcycles, boats' },
  { g: 'otherAsset', label: 'Other assets', emoji: '💎', color: tc('#E5487F'), access: 'locked', hint: 'Jewelry, collectibles, a business, money owed to you' },
];

export const debtGroups: { g: DebtGroup; label: string; emoji: string; color: string }[] = [
  { g: 'creditCard', label: 'Credit cards', emoji: '💳', color: tc('#E5484D') },
  { g: 'mortgage', label: 'Mortgage', emoji: '🏠', color: tc('#B4532A') },
  { g: 'autoLoan', label: 'Auto loan', emoji: '🚙', color: tc('#C2410C') },
  { g: 'studentLoan', label: 'Student loans', emoji: '🎓', color: tc('#9F1239') },
  { g: 'personalLoan', label: 'Personal loan', emoji: '🤝', color: tc('#BE185D') },
  { g: 'medical', label: 'Medical debt', emoji: '🏥', color: tc('#A21CAF') },
  { g: 'otherDebt', label: 'Other debt', emoji: '📄', color: tc('#6B6F86') },
];

export const retirementKinds: { k: RetirementKind; label: string }[] = [
  { k: '401k', label: '401(k)' },
  { k: 'roth401k', label: 'Roth 401(k)' },
  { k: '403b', label: '403(b)' },
  { k: 'tradIra', label: 'Traditional IRA' },
  { k: 'rothIra', label: 'Roth IRA' },
  { k: 'hsa', label: 'HSA' },
  { k: 'pension', label: 'Pension' },
  { k: 'other', label: 'Other' },
];

export function isDebt(g: WorthGroup): g is DebtGroup {
  return debtGroups.some((d) => d.g === g);
}

export function groupMeta(g: WorthGroup) {
  return assetGroups.find((x) => x.g === g) ?? debtGroups.find((x) => x.g === g)!;
}

/** Credit cards are owed; every other budget account kind is money you hold. */
export function accountIsDebt(a: Account) {
  return a.kind === 'credit';
}

export function accountHasBalance(a: Account) {
  return typeof a.balance === 'number';
}

const sameRef = (a: MoneyRef, b: MoneyRef) => a.type === b.type && a.id === b.id;

/**
 * How much transfers have changed something since its balance was last typed in.
 * Money in raises an asset and lowers a debt; money out does the opposite.
 */
export function transferDelta(ref: MoneyRef, debt: boolean, since: number | undefined, transfers: Transfer[]) {
  let d = 0;
  for (const t of transfers) {
    if (since !== undefined && t.createdAt <= since) continue;
    if (sameRef(t.to, ref)) d += debt ? -t.amount : t.amount;
    if (sameRef(t.from, ref)) d += debt ? t.amount : -t.amount;
  }
  return d;
}

export function itemValue(i: WorthItem, transfers: Transfer[], txns: Txn[] = []) {
  let v = i.value + transferDelta({ type: 'item', id: i.id }, isDebt(i.group), i.updatedAt, transfers);
  // Payments logged in a category linked to this debt lower it by the part that wasn't interest.
  for (const t of txns) {
    if (t.paysDebt !== `item:${i.id}` || (t.createdAt ?? 0) <= (i.updatedAt ?? 0)) continue;
    v -= t.debtPrincipal ?? 0;
  }
  // Retirement contributions from your paycheck, plus your employer's match.
  for (const t of txns) {
    if (t.toItem !== i.id || (t.createdAt ?? 0) <= (i.updatedAt ?? 0)) continue;
    v += t.amount + (t.match ?? 0);
  }
  // Paychecks split into this item (logged after its value was last typed in).
  for (const t of txns) {
    if (t.itemId !== i.id || (t.createdAt ?? 0) <= (i.updatedAt ?? 0)) continue;
    const inflow = t.direction === 'in' ? t.amount : -t.amount;
    v += isDebt(i.group) ? -inflow : inflow;
  }
  return Math.round(v * 100) / 100;
}

/** Current balance of a budget account: its saved balance, moved by every transaction logged after that date. */
export function accountBalance(a: Account, txns: Txn[], transfers: Transfer[] = []) {
  if (typeof a.balance !== 'number') return 0;
  const asOf = a.balanceAsOf ?? '0000-00-00';
  const seen = a.balanceSeen ? new Set(a.balanceSeen) : undefined;
  let b = a.balance;
  for (const t of txns) {
    if (t.accountId !== a.id) continue;
    // Anything logged after the balance was entered moves it, whatever date it's for.
    // (Balances saved before this list existed fall back to comparing dates, counting same-day entries.)
    if (seen ? seen.has(t.id) : t.date < asOf) continue;
    const inflow = t.direction === 'in' ? t.amount : -t.amount;
    // For a card, spending raises what you owe and refunds/payments lower it.
    b += accountIsDebt(a) ? -inflow : inflow;
  }
  b += transferDelta({ type: 'account', id: a.id }, accountIsDebt(a), a.balanceSetAt, transfers);
  // Money moved into this account by a transaction elsewhere (a savings goal deposit).
  for (const t of txns) {
    if (t.toAccount !== a.id || seen?.has(t.id) || (t.createdAt ?? 0) <= (a.balanceSetAt ?? 0)) continue;
    b += accountIsDebt(a) ? -t.amount : t.amount;
  }
  // Card payments logged in a category linked to this card (paid from another account).
  for (const t of txns) {
    if (t.paysDebt !== `account:${a.id}` || seen?.has(t.id) || (t.createdAt ?? 0) <= (a.balanceSetAt ?? 0)) continue;
    b -= t.debtPrincipal ?? 0;
  }
  return Math.round(b * 100) / 100;
}

export interface WorthLine {
  key: string;
  name: string;
  value: number; // positive; for debts it's the amount owed
  debt: boolean;
  group: WorthGroup;
  accountId?: string;
  item?: WorthItem;
  updated?: string;
  /** Switched off with "Count toward net worth": listed, but not in any total. */
  excluded?: boolean;
  /** A savings goal that keeps its own total (its money left your bank, so it's counted here). */
  goalId?: string;
}

export function worthLines(accounts: Account[], items: WorthItem[], txns: Txn[], transfers: Transfer[] = [], goals: Goal[] = []): WorthLine[] {
  const fromAccounts: WorthLine[] = accounts
    .filter((a) => accountHasBalance(a))
    .map((a) => ({
      key: `a:${a.id}`,
      name: a.name,
      value: accountBalance(a, txns, transfers),
      debt: accountIsDebt(a),
      group: accountIsDebt(a) ? 'creditCard' : 'cash',
      accountId: a.id,
      excluded: !!a.hideFromNetWorth,
    }));
  const fromItems: WorthLine[] = items.map((i) => ({
    key: `i:${i.id}`,
    name: i.name,
    value: itemValue(i, transfers, txns),
    debt: isDebt(i.group),
    group: i.group,
    item: i,
    updated: i.updated,
    excluded: !!i.hideFromNetWorth,
  }));
  // Goals with their own total: what's in them (money that left your bank for them).
  const fromGoals: WorthLine[] = goals
    .filter((g) => g.mode === 'own')
    .map((g) => {
      let v = 0;
      for (const t of txns) if (t.goalId === g.id) v += t.goalMove === 'out' ? -t.amount : t.amount;
      return { key: `g:${g.id}`, name: `${g.emoji} ${g.name}`, value: Math.round(v * 100) / 100, debt: false, group: 'cash' as WorthGroup, goalId: g.id };
    })
    .filter((l) => Math.abs(l.value) > 0.005);
  return [...fromAccounts, ...fromItems, ...fromGoals];
}

export function summarize(lines: WorthLine[]) {
  let assets = 0;
  let debts = 0;
  const byGroup = new Map<WorthGroup, number>();
  const access = { now: 0, soon: 0, locked: 0 };
  let cardDebt = 0;
  for (const l of lines) {
    if (l.excluded) continue;
    byGroup.set(l.group, (byGroup.get(l.group) ?? 0) + l.value);
    if (l.debt) {
      debts += l.value;
      if (l.group === 'creditCard') cardDebt += l.value;
    } else {
      assets += l.value;
      const a = assetGroups.find((x) => x.g === l.group)?.access ?? 'locked';
      access[a] += l.value;
    }
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    assets: r(assets),
    debts: r(debts),
    net: r(assets - debts),
    byGroup,
    spendableNow: r(access.now),
    spendableAfterCards: r(access.now - cardDebt),
    accessible: r(access.now + access.soon),
    soon: r(access.soon),
    locked: r(access.locked),
  };
}

/** Projects retirement savings to retirement age with monthly contributions and compounding. */
export function projectRetirement(current: number, monthly: number, plan: RetirementPlan) {
  if (!plan.age || plan.retireAge <= plan.age) return undefined;
  const months = (plan.retireAge - plan.age) * 12;
  const r = plan.growth / 100 / 12;
  const grow = Math.pow(1 + r, months);
  const fromNow = current * grow;
  const fromSaving = r > 0 ? monthly * ((grow - 1) / r) : monthly * months;
  return { total: fromNow + fromSaving, years: plan.retireAge - plan.age, contributed: monthly * months };
}

export function daysSince(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const then = new Date(y, m - 1, d).getTime();
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((today - then) / 86400000);
}
