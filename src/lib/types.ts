export type CategoryType = 'income' | 'fixed' | 'variable' | 'savings' | 'giving' | 'debt' | 'investment';

export type AccountKind = 'credit' | 'debit' | 'checking' | 'cash' | 'wallet' | 'savings';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  budget: number; // monthly, from this month on
  /** Earlier amounts, so past months keep the budget they had: `budget` applied through month `through` (YYYY-MM), oldest first. */
  past?: { through: string; budget: number }[];
  emoji: string;
  /** Spending in this category pays down these debts ("account:id" / "item:id"). With more than one, you pick which. */
  debtKeys?: string[];
  /** Older single link, read as debtKeys = [debtKey]. */
  debtKey?: string;
}

export interface Account extends AccountBalance {
  id: string;
  name: string;
  kind: AccountKind;
  limit?: number;
}

/** direction 'in' on an expense category = refund (reduces that category's spending). */
export interface Txn {
  id: string;
  date: string; // YYYY-MM-DD
  desc: string;
  categoryId: string;
  accountId: string;
  amount: number; // always positive
  direction: 'in' | 'out';
  note?: string;
  sample?: boolean;
  /** Set when a recurring item created this transaction. */
  recurringId?: string;
  /** Deposit into a Worth tab item (e.g. a savings account added there) instead of a budget account. */
  itemId?: string;
  /** When it was logged (ms); decides whether it moves a Worth tab item's value. */
  createdAt?: number;
  /** The debt this payment went toward (from its category's link), and how much of it lowered the balance after interest. */
  paysDebt?: string;
  debtPrincipal?: number;
  /** A retirement contribution: adds this amount (plus `match` from the employer) to this Worth tab item. */
  toItem?: string;
  /** Money moved into this budget account (a savings goal deposit into, say, Ally). */
  toAccount?: string;
  /** Part of a savings goal: 'in' adds to the goal, 'out' takes money back out. */
  goalId?: string;
  goalMove?: 'in' | 'out';
  match?: number;
}

/** Budget accounts can carry a balance so they count toward net worth. */
export interface AccountBalance {
  /** Balance (or amount owed, for credit cards) as of the end of `balanceAsOf`. */
  balance?: number;
  balanceAsOf?: string; // YYYY-MM-DD the balance was entered
  /** Transactions on this account that already existed when the balance was entered (already counted in it). */
  balanceSeen?: string[];
  /** When the balance was entered (ms). Transfers made after this move it. */
  balanceSetAt?: number;
  // Credit card details for the Debt tab
  apr?: number; // % per year
  minPayment?: number;
  dueDay?: number; // day of month the payment is due
  origAmount?: number; // what the debt started at (loan amount / starting card balance)
  origDate?: string; // YYYY-MM it started
  hideFromNetWorth?: boolean;
}

export type AssetGroup = 'cash' | 'investments' | 'retirement' | 'crypto' | 'property' | 'vehicle' | 'otherAsset';
export type DebtGroup = 'creditCard' | 'mortgage' | 'autoLoan' | 'studentLoan' | 'personalLoan' | 'medical' | 'otherDebt';
export type WorthGroup = AssetGroup | DebtGroup;

export type RetirementKind = '401k' | 'roth401k' | '403b' | 'tradIra' | 'rothIra' | 'hsa' | 'pension' | 'other';

/** Something you own or owe that isn't a budget account (a 401(k), the house, a car loan…). */
export interface WorthItem {
  id: string;
  name: string;
  group: WorthGroup;
  value: number; // what it's worth, or what you owe
  updated: string; // YYYY-MM-DD the value was last set
  updatedAt?: number; // ms the value was last set; transfers after this move it
  // retirement extras
  retirementKind?: RetirementKind;
  monthlyYou?: number; // your contribution per month
  monthlyEmployer?: number; // employer match per month
  // debt extras
  rate?: number; // interest rate, % per year
  payment?: number; // monthly payment
  origAmount?: number; // what the debt started at
  origDate?: string; // YYYY-MM it started
  dueDay?: number; // day of month the payment is due
  /** Shown on the Worth tab but left out of the totals (still tracked on the Debt tab). */
  hideFromNetWorth?: boolean;
}

export interface WorthSnapshot {
  date: string; // YYYY-MM-DD, one per day
  assets: number;
  debts: number;
}

export interface RetirementPlan {
  age?: number;
  retireAge: number;
  growth: number; // % per year
  hsaFamily?: boolean; // HSA limit: family coverage instead of self-only
}

/** Where money in a transfer comes from or goes to: a budget account or a Worth tab item. */
export interface MoneyRef {
  type: 'account' | 'item';
  id: string;
}

export type TransferKind = 'card' | 'loan' | 'move';

/** Money moved between two of your own accounts (a card or loan payment, or savings → checking). Never counts as spending. */
export interface Transfer {
  id: string;
  kind: TransferKind;
  date: string; // YYYY-MM-DD
  createdAt: number; // ms, decides which balances it moves
  amount: number;
  from: MoneyRef;
  to: MoneyRef;
  note?: string;
}

export type Freq = 'monthly' | 'twiceMonthly' | 'biweekly' | 'weekly' | 'yearly';

/** One slice of a split deposit: a percent of the paycheck, a fixed amount, or whatever is left. */
export interface SplitPart {
  ref: MoneyRef; // budget account or Worth tab item
  mode: 'percent' | 'fixed' | 'rest';
  value: number; // percent (0-100) or dollars; ignored for 'rest'
}

/** Something that happens on a schedule: rent, a paycheck, a subscription. */
export interface Recurring {
  id: string;
  desc: string;
  categoryId: string;
  direction: 'in' | 'out';
  amount: number;
  freq: Freq;
  day?: number; // monthly / twiceMonthly: day of month (31 = last day)
  day2?: number; // twiceMonthly: second day
  start: string; // YYYY-MM-DD: first date it can happen; anchors weekly, every-2-weeks and yearly
  auto: boolean; // true: logs itself; false: asks you to confirm the amount
  to: MoneyRef; // the account it comes out of / goes into (when not split)
  split?: SplitPart[]; // income only
  lastDone?: string; // YYYY-MM-DD of the latest date already logged or skipped
  paused?: boolean;
  /** Automatic payment for a debt ("account:id" / "item:id"). */
  payDebt?: string;
  /** Card payments move money instead of logging a bill (they don't count as spending). */
  asTransfer?: boolean;
  /** For card payments: the minimum, a fixed amount, or whatever the card owes on the day. */
  payMode?: 'min' | 'fixed' | 'full';
  /** Retirement contribution taken out of your paycheck into this Worth tab item ("item:id"). */
  contribTo?: string;
  /** Automatic savings goal contribution: moves `amount` from `to` into this goal. */
  goalId?: string;
  /** Employer match added each time (not your money, so not in your budget). */
  match?: number;
  /** Most the employer adds in a calendar year; the match stops once reached and starts again Jan 1. */
  matchCapYear?: number;
  /** Income category the contribution counts under (it was part of your pay). */
  incomeCategoryId?: string;
}

/** Settings and history for the Debt tab. */
export interface DebtPlan {
  strategy: 'snowball' | 'avalanche';
  extra: number; // extra paid toward debt each month, on top of minimums
  startedAt?: string; // YYYY-MM-DD the tracker started
  start: Record<string, number>; // each debt's balance when first tracked (key = "account:id" / "item:id")
  celebrated: string[]; // debts whose payoff was already celebrated
}

/** A savings goal: "Emergency fund $10,000", "Vacation $2,000 by June". */
export interface Goal {
  id: string;
  name: string;
  emoji: string;
  color: string;
  target: number;
  /** Optional target date (YYYY-MM-DD). */
  by?: string;
  /** 'account': progress is an account's balance (or part of it). 'own': the goal keeps its own total. */
  mode: 'account' | 'own';
  linked?: MoneyRef;
  /** For 'account' goals: the % of the account's balance that counts toward this goal (default 100). */
  share?: number;
  /** Money put toward it counts as savings in this budget category. */
  countInBudget: boolean;
  categoryId?: string;
  createdAt: number;
  celebrated?: boolean;
  archived?: boolean;
}

/** Which reminders and alerts to send, and when. Kept with the budget so every device agrees. */
export interface NotifyPrefs {
  bills: boolean; // bills and loan payments coming up, and ones waiting for your OK
  budget: boolean; // a category close to or over its budget
  logs: boolean; // paychecks, automatic payments and goal contributions happening today
  goals: boolean; // goal milestones and the Sunday recap
  /** Hour of day (0-23, your time) for the daily round-up. */
  hour: number;
  /** How many days before a bill to remind you (0 = on the day). */
  days: number;
  /** Your time zone, e.g. America/Chicago. */
  tz: string;
}
