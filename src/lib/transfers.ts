import { accountBalance, accountHasBalance, groupMeta, isDebt, itemValue } from './networth';
import { accountKinds } from './theme';
import { Account, MoneyRef, Transfer, TransferKind, Txn, WorthItem } from './types';

export type Role = 'card' | 'loan' | 'cash' | 'invest';

/** Something money can move in or out of, with its balance right now. */
export interface MoneyOption {
  ref: MoneyRef;
  key: string;
  name: string;
  emoji: string;
  value: number; // balance, or amount owed for cards and loans
  role: Role;
  payment?: number; // a loan's usual monthly payment
}

export const refKey = (r: MoneyRef) => `${r.type}:${r.id}`;

export function moneyOptions(accounts: Account[], items: WorthItem[], txns: Txn[], transfers: Transfer[]): MoneyOption[] {
  const fromAccounts: MoneyOption[] = accounts.filter(accountHasBalance).map((a) => ({
    ref: { type: 'account', id: a.id },
    key: `account:${a.id}`,
    name: a.name,
    emoji: accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦',
    value: accountBalance(a, txns, transfers),
    role: a.kind === 'credit' ? 'card' : 'cash',
  }));
  const fromItems: MoneyOption[] = items
    .filter((i) => i.group !== 'property' && i.group !== 'vehicle' && i.group !== 'otherAsset' && i.group !== 'retirement')
    .map((i) => ({
      ref: { type: 'item', id: i.id },
      key: `item:${i.id}`,
      name: i.name,
      emoji: groupMeta(i.group).emoji,
      value: itemValue(i, transfers, txns),
      role: i.group === 'creditCard' ? 'card' : isDebt(i.group) ? 'loan' : i.group === 'cash' ? 'cash' : 'invest',
      payment: i.payment,
    }));
  return [...fromAccounts, ...fromItems];
}

/** Where the money goes for each kind of transfer, and where it can come from. */
export function targetsFor(kind: TransferKind, opts: MoneyOption[]) {
  if (kind === 'card') return opts.filter((o) => o.role === 'card');
  if (kind === 'loan') return opts.filter((o) => o.role === 'loan');
  return opts.filter((o) => o.role === 'cash' || o.role === 'invest');
}
export function sourcesFor(kind: TransferKind, opts: MoneyOption[], to?: MoneyRef) {
  const ok = kind === 'move' ? ['cash', 'invest'] : ['cash'];
  return opts.filter((o) => ok.includes(o.role) && (!to || refKey(o.ref) !== refKey(to)));
}

/** A name for either side of a transfer, even if that account was deleted later. */
export function refName(r: MoneyRef, accounts: Account[], items: WorthItem[]) {
  if (r.type === 'account') return accounts.find((a) => a.id === r.id)?.name ?? 'Deleted account';
  return items.find((i) => i.id === r.id)?.name ?? 'Deleted item';
}

export const kindLabel: Record<TransferKind, { title: string; verb: string; emoji: string }> = {
  card: { title: 'Pay a card', verb: 'Paid', emoji: '💳' },
  loan: { title: 'Pay a loan', verb: 'Paid', emoji: '🏦' },
  move: { title: 'Move money', verb: 'Moved', emoji: '↔️' },
};

/** Short title and subtitle for a row in a list. */
export function rowText(t: Transfer, accounts: Account[], items: WorthItem[]) {
  const to = refName(t.to, accounts, items);
  const from = refName(t.from, accounts, items);
  return t.kind === 'move' ? { title: `${from} → ${to}`, sub: 'Transfer' } : { title: `${to} payment`, sub: `From ${from}` };
}

export function describe(t: Transfer, accounts: Account[], items: WorthItem[]) {
  const to = refName(t.to, accounts, items);
  const from = refName(t.from, accounts, items);
  return t.kind === 'move' ? `${from} → ${to}` : `${to} from ${from}`;
}

export function involves(t: Transfer, r: MoneyRef) {
  return refKey(t.to) === refKey(r) || refKey(t.from) === refKey(r);
}
