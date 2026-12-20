import type { IconName } from '../components/Icon';

/** Everywhere you can go. `label` is the short name under the bar icon; `title` (if set) is the full name in All tabs. Tabs can be pinned to the bottom bar; the rest open from All tabs. */
export const DESTINATIONS: { key: string; label: string; title?: string; icon: IconName; emoji: string; path: string; tab: boolean; blurb: string; pro?: boolean }[] = [
  { key: 'index', label: 'Home', icon: 'home', emoji: '🏠', path: '/', tab: true, blurb: 'Your month at a glance' },
  { key: 'budget', label: 'Budget', icon: 'budget', emoji: '📊', path: '/budget', tab: true, blurb: 'Categories and limits' },
  { key: 'activity', label: 'Activity', icon: 'activity', emoji: '📝', path: '/activity', tab: true, blurb: 'Every transaction' },
  { key: 'worth', label: 'Worth', icon: 'worth', emoji: '📈', path: '/worth', tab: true, blurb: 'Net worth and accounts', pro: true },
  { key: 'debt', label: 'Debt', icon: 'debt', emoji: '🧾', path: '/debt', tab: true, blurb: 'Payoff plan and progress', pro: true },
  { key: 'retirement', label: 'Retire', title: 'Retirement', icon: 'retire', emoji: '🌴', path: '/retirement', tab: true, blurb: '401(k), IRA, HSA and limits', pro: true },
  { key: 'goals', label: 'Goals', title: 'Savings goals', icon: 'goal', emoji: '🎯', path: '/goals', tab: true, blurb: 'What you’re saving for', pro: true },
  { key: 'calendar', label: 'Calendar', icon: 'calendar', emoji: '📅', path: '/calendar', tab: true, blurb: 'Bills, paydays and spending by day', pro: true },
  { key: 'review', label: 'Review', title: 'Monthly review', icon: 'review', emoji: '🗓️', path: '/review', tab: true, blurb: 'Your month in review', pro: true },
  { key: 'year', label: 'Year', title: 'Yearly review', icon: 'year', emoji: '📆', path: '/year', tab: true, blurb: 'Month by month, side by side', pro: true },
  { key: 'settings', label: 'Settings', icon: 'gear', emoji: '⚙️', path: '/settings', tab: true, blurb: 'Accounts, backup, sign out' },
  { key: 'recurring', label: 'Bills & paychecks', icon: 'activity', emoji: '🔁', path: '/recurring', tab: false, blurb: 'Recurring bills, paychecks, contributions', pro: true },
];

/** Three tabs left of the + and two on the right beside More, so the bar is symmetrical. */
export const MAX_FAVORITES = 5;
export const DEFAULT_FAVORITES = ['index', 'budget', 'worth', 'debt'];

/**
 * Where your tabs sit around the + button, spread evenly with More on the right:
 * 1 tab → Home · + · More; 2 → Home · + · Budget · More; 5 → three · + · two · More.
 */
export function splitBar<T>(favs: T[]) {
  const nLeft = Math.floor((favs.length + 1) / 2);
  return { left: favs.slice(0, nLeft), right: favs.slice(nLeft) };
}

/** Move the tab at `i` one spot left (-1) or right (+1). */
export function moveTab(favs: string[], i: number, dir: -1 | 1) {
  const j = i + dir;
  if (j < 0 || j >= favs.length) return favs;
  const next = [...favs];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
