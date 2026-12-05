import { AccountKind, CategoryType } from './types';

/**
 * Color schemes. Colorful is the original look; Stone is a calm, neutral version of it.
 * Every color in the app is written in its Colorful value and passed through tc(), which
 * swaps it for its Stone partner when that scheme is on.
 */
export type Scheme = 'colorful' | 'stone';
export const SCHEME_KEY = 'simplybudgetpro-scheme';

function readScheme(): Scheme {
  try {
    // Read synchronously so every screen's styles are built with the right colors.
    // (Web uses localStorage; on a phone build this needs a synchronous store such as expo-sqlite's.)
    return globalThis.localStorage?.getItem(SCHEME_KEY) === 'stone' ? 'stone' : 'colorful';
  } catch {
    return 'colorful';
  }
}

export const scheme: Scheme = readScheme();

/** Colorful color → its Warm stone partner. */
const STONE: Record<string, string> = {
  // Base
  '#F4F5FA': '#F7F5F2', '#14152B': '#2B2926', '#6B6F86': '#77706A', '#A3A7BC': '#ABA49C',
  '#ECEDF4': '#ECE8E3', '#EEF0F6': '#EFEBE6', '#5B4CF0': '#7A6E62', '#8A5CF6': '#958A7E',
  '#3B2FD9': '#2E2B28', '#7B4DF2': '#3A3632', '#B067F0': '#48423C',
  '#16A36A': '#5E8C6A', '#E3F7EE': '#E8EFE9', '#E8930C': '#B98A3E', '#FFF3DD': '#F5EEE1',
  '#E5484D': '#B5574B', '#FDE8E9': '#F5E5E2',
  // Category types
  '#F2711C': '#A8876A', '#FEEFE3': '#F3ECE5', '#0EA5E9': '#6F8796', '#E1F3FC': '#E8ECEE',
  '#E5487F': '#A97C7C', '#FDE7EF': '#F3E9E8', '#7C5A3C': '#7D6552', '#F4ECE4': '#F0EAE3',
  '#0F9D8F': '#6B8A80', '#DFF5F2': '#E6EDEA', '#ECEAFE': '#EEEBE7',
  // Accents, rings, charts and summaries
  '#D9CCFF': '#E3DDD5', '#CFC2FF': '#D9D2C8', '#FFB4B4': '#E8B7AE', '#C9CBE0': '#CBC5BD',
  '#C2410C': '#9A5B42', '#FFF1E6': '#F5EEE7', '#FFF8E6': '#F7F2E8',
  '#0B9466': '#557F60', '#1FBF7F': '#6E9A79', '#C9303A': '#A64D42', '#F0606A': '#BF6B60',
  '#D7FBE8': '#E4EEE6', '#DB2777': '#A06D78', '#3CC48A': '#7FA588', '#B9BDD0': '#C4BDB4',
  '#D5D8E5': '#D8D2CA', '#E8F7EF': '#EAF0EB', '#EFEDFF': '#EFEBE6', '#F1F0FF': '#F2EEEA',
  '#F5B83D': '#C9A56A', '#F6F5FF': '#F5F2EE', '#FEF0E6': '#F3ECE5', '#FFE0E0': '#EED9D5',
  '#F5A524': '#B99A63', '#9F1239': '#8E5A5A', '#A21CAF': '#8C7488', '#B4532A': '#9A6A50',
  '#BE185D': '#99687A',
};

/** A color in the current scheme (pass the Colorful value). */
export function tc(hex: string): string {
  return scheme === 'stone' ? (STONE[hex.toUpperCase()] ?? hex) : hex;
}

/** Remember a scheme on this device and restart the app in it. */
export async function applyScheme(next: Scheme) {
  try {
    globalThis.localStorage?.setItem(SCHEME_KEY, next);
  } catch {}
  if (typeof window !== 'undefined' && window.location) window.location.reload();
  else {
    const { reloadAppAsync } = await import('expo');
    await reloadAppAsync();
  }
}

/** Swatches for the picker in Settings (always shown in their own colors). */
export const schemePreview: Record<Scheme, string[]> = {
  colorful: ['#5B4CF0', '#16A36A', '#F2711C', '#0EA5E9', '#E5487F'],
  stone: ['#2B2926', '#7A6E62', '#5E8C6A', '#A8876A', '#6F8796'],
};

const raw = {
  bg: '#F4F5FA',
  card: '#FFFFFF',
  ink: '#14152B',
  sub: '#6B6F86',
  faint: '#A3A7BC',
  line: '#ECEDF4',
  track: '#EEF0F6',
  brand: '#5B4CF0',
  brand2: '#8A5CF6',
  heroA: '#3B2FD9',
  heroB: '#7B4DF2',
  heroC: '#B067F0',
  good: '#16A36A',
  goodBg: '#E3F7EE',
  warn: '#E8930C',
  warnBg: '#FFF3DD',
  bad: '#E5484D',
  badBg: '#FDE8E9',
};
export const colors = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, tc(v)])) as typeof raw;

const rawTypeMeta: Record<
  CategoryType,
  { label: string; plural: string; color: string; tint: string; emoji: string }
> = {
  income: { label: 'Income', plural: 'Income', color: '#16A36A', tint: '#E3F7EE', emoji: '💰' },
  fixed: { label: 'Fixed', plural: 'Fixed bills', color: '#5B4CF0', tint: '#ECEAFE', emoji: '🏠' },
  variable: { label: 'Everyday', plural: 'Everyday spending', color: '#F2711C', tint: '#FEEFE3', emoji: '🛍' },
  savings: { label: 'Savings', plural: 'Savings', color: '#0EA5E9', tint: '#E1F3FC', emoji: '🏦' },
  giving: { label: 'Giving', plural: 'Giving', color: '#E5487F', tint: '#FDE7EF', emoji: '❤️' },
  debt: { label: 'Debt', plural: 'Debt payments', color: '#7C5A3C', tint: '#F4ECE4', emoji: '💳' },
  investment: { label: 'Investing', plural: 'Investing', color: '#0F9D8F', tint: '#DFF5F2', emoji: '📈' },
};

export const typeMeta = Object.fromEntries(
  Object.entries(rawTypeMeta).map(([k, v]) => [k, { ...v, color: tc(v.color), tint: tc(v.tint) }]),
) as typeof rawTypeMeta;

export const typeOrder: CategoryType[] = ['income', 'fixed', 'variable', 'savings', 'giving', 'debt', 'investment'];

export const radius = { sm: 12, md: 18, lg: 26 };

export const shadow = {
  boxShadow: scheme === 'stone' ? '0px 6px 20px rgba(43, 34, 26, 0.06)' : '0px 6px 20px rgba(26, 24, 80, 0.07)',
} as const;

export const accountKinds: { k: AccountKind; label: string; emoji: string }[] = [
  { k: 'credit', label: 'Credit card', emoji: '💳' },
  { k: 'debit', label: 'Debit card', emoji: '🏧' },
  { k: 'checking', label: 'Checking', emoji: '🏦' },
  { k: 'savings', label: 'Savings', emoji: '🐷' },
  { k: 'cash', label: 'Cash', emoji: '💵' },
  { k: 'wallet', label: 'App / wallet', emoji: '📲' },
];
