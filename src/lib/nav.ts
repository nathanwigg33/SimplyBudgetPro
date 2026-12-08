import type { IconName } from '../components/Icon';

/** Everywhere you can go. `label` is the short name under the bar icon; `title` (if set) is the full name in All tabs. Tabs can be pinned to the bottom bar; the rest open from All tabs. */
export const DESTINATIONS: { key: string; label: string; title?: string; icon: IconName; emoji: string; path: string; tab: boolean; blurb: string }[] = [
  { key: 'index', label: 'Home', icon: 'home', emoji: '🏠', path: '/', tab: true, blurb: 'Your month at a glance' },
  { key: 'budget', label: 'Budget', icon: 'budget', emoji: '📊', path: '/budget', tab: true, blurb: 'Categories and limits' },
  { key: 'activity', label: 'Activity', icon: 'activity', emoji: '📝', path: '/activity', tab: true, blurb: 'Every transaction' },
  { key: 'worth', label: 'Worth', icon: 'worth', emoji: '📈', path: '/worth', tab: true, blurb: 'Net worth and accounts' },
  { key: 'debt', label: 'Debt', icon: 'debt', emoji: '🧾', path: '/debt', tab: true, blurb: 'Payoff plan and progress' },
  { key: 'retirement', label: 'Retire', title: 'Retirement', icon: 'retire', emoji: '🌴', path: '/retirement', tab: true, blurb: '401(k), IRA, HSA and limits' },
  { key: 'review', label: 'Review', title: 'Monthly review', icon: 'review', emoji: '🗓️', path: '/review', tab: true, blurb: 'Your month in review' },
  { key: 'year', label: 'Year', title: 'Yearly review', icon: 'year', emoji: '📆', path: '/year', tab: true, blurb: 'Month by month, side by side' },
  { key: 'settings', label: 'Settings', icon: 'gear', emoji: '⚙️', path: '/settings', tab: true, blurb: 'Accounts, backup, sign out' },
  { key: 'recurring', label: 'Bills & paychecks', icon: 'activity', emoji: '🔁', path: '/recurring', tab: false, blurb: 'Recurring bills, paychecks, contributions' },
];

/** Three tabs left of the + and two on the right beside More, so the bar is symmetrical. */
export const MAX_FAVORITES = 5;
export const DEFAULT_FAVORITES = ['index', 'budget', 'worth', 'debt'];
