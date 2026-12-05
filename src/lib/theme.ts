import { Appearance } from 'react-native';
import { AccountKind, CategoryType } from './types';

/**
 * Color schemes. Colorful is the original look; Black & white and Dark are versions of it.
 * Every color in the app is written in its Colorful value and passed through tc(), which
 * swaps it for its partner in the scheme that's on.
 */
export type Scheme = 'colorful' | 'mono' | 'dark';
/** What the person picked; 'auto' follows the device's light/dark setting (Colorful by day, Dark at night). */
export type SchemePref = Scheme | 'auto';
export const SCHEME_KEY = 'simplybudgetpro-scheme';

function readPref(): SchemePref {
  try {
    // Read synchronously so every screen's styles are built with the right colors.
    // (Web uses localStorage; on a phone build this needs a synchronous store such as expo-sqlite's.)
    const v = globalThis.localStorage?.getItem(SCHEME_KEY);
    return v === 'mono' || v === 'dark' || v === 'auto' ? v : 'colorful'; // retired schemes fall back to Colorful
  } catch {
    return 'colorful';
  }
}

/** Is the phone or computer itself in dark mode? */
export function systemIsDark(): boolean {
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') return window.matchMedia('(prefers-color-scheme: dark)').matches;
    return Appearance.getColorScheme() === 'dark';
  } catch {
    return false;
  }
}

export const schemePref: SchemePref = readPref();
export const scheme: Scheme = schemePref === 'auto' ? (systemIsDark() ? 'dark' : 'colorful') : schemePref;
export const isDark = scheme === 'dark';


/** Colorful color → its Black & white partner (grays, with dark green/red kept for good and bad). */
const MONO: Record<string, string> = {
  // Base
  '#F4F5FA': '#F5F5F5', '#14152B': '#111111', '#6B6F86': '#6B6B6B', '#A3A7BC': '#A6A6A6',
  '#ECEDF4': '#EAEAEA', '#EEF0F6': '#EDEDED', '#5B4CF0': '#111111', '#8A5CF6': '#444444',
  '#3B2FD9': '#0E0E0E', '#7B4DF2': '#161616', '#B067F0': '#262626',
  '#16A36A': '#2F7D55', '#E3F7EE': '#E6F0EA', '#E8930C': '#8A6A2E', '#FFF3DD': '#F3EFE6',
  '#E5484D': '#B3403F', '#FDE8E9': '#F5E4E3',
  // Category types
  '#F2711C': '#5C5C5C', '#FEEFE3': '#EFEFEF', '#0EA5E9': '#8C8C8C', '#E1F3FC': '#F0F0F0',
  '#E5487F': '#757575', '#FDE7EF': '#EFEFEF', '#7C5A3C': '#3D3D3D', '#F4ECE4': '#ECECEC',
  '#0F9D8F': '#A0A0A0', '#DFF5F2': '#F0F0F0', '#ECEAFE': '#EDEDED',
  // Accents, rings, charts and summaries
  '#D9CCFF': '#D6D6D6', '#CFC2FF': '#CCCCCC', '#FFB4B4': '#E0B4B3', '#C9CBE0': '#C8C8C8',
  '#C2410C': '#4A4A4A', '#FFF1E6': '#F2F2F2', '#FFF8E6': '#F5F5F2',
  '#0B9466': '#2C6E4D', '#1FBF7F': '#3A805C', '#C9303A': '#8E2F2E', '#F0606A': '#B3403F',
  '#D7FBE8': '#DCE9E1', '#DB2777': '#4F4F4F', '#3CC48A': '#5E9C79', '#B9BDD0': '#C4C4C4',
  '#D5D8E5': '#D2D2D2', '#E8F7EF': '#E9F1EC', '#EFEDFF': '#EEEEEE', '#F1F0FF': '#F0F0F0',
  '#F5B83D': '#A89060', '#F6F5FF': '#F4F4F4', '#FEF0E6': '#F0F0F0', '#FFE0E0': '#EBDADA',
  '#F5A524': '#7A7A7A', '#9F1239': '#2A2A2A', '#A21CAF': '#5A5A5A', '#B4532A': '#7A7A7A',
  '#BE185D': '#4A4A4A',
};

/** Colorful color → its Dark mode partner (near-black, a dark teal header and accent, brighter chart colors). */
const DARK: Record<string, string> = {
  // Base: near-black with a hint of teal, dark teal header, teal accent
  '#F4F5FA': '#111416', '#FFFFFF': '#1A1F21', '#14152B': '#EEF4F4', '#6B6F86': '#9AA8AB', '#A3A7BC': '#65767A',
  '#ECEDF4': '#263033', '#EEF0F6': '#263033', '#5B4CF0': '#12A594', '#8A5CF6': '#2DD4BF',
  '#3B2FD9': '#0E2A2E', '#7B4DF2': '#113539', '#B067F0': '#134047',
  '#16A36A': '#3DD68C', '#E3F7EE': '#16382A', '#E8930C': '#F5B33D', '#FFF3DD': '#3A2E17',
  '#E5484D': '#FF6B70', '#FDE8E9': '#3D1E22',
  // Category types
  '#F2711C': '#FF8A47', '#FEEFE3': '#3A2619', '#0EA5E9': '#38BDF8', '#E1F3FC': '#15303D',
  '#E5487F': '#FF6FA0', '#FDE7EF': '#3B1D29', '#7C5A3C': '#C79A6E', '#F4ECE4': '#33281F',
  '#0F9D8F': '#A78BFA', '#DFF5F2': '#2A2445', '#ECEAFE': '#153537',
  // Accents, rings, charts and summaries
  '#D9CCFF': '#99F6E4', '#CFC2FF': '#99F6E4', '#C9CBE0': '#3F4D50', '#C2410C': '#F97342',
  '#FFF1E6': '#2E241C', '#FFF8E6': '#2E2A1C',
  '#0B9466': '#0E7A55', '#1FBF7F': '#159A66', '#DB2777': '#F0569B', '#3CC48A': '#2FB37A',
  '#B9BDD0': '#3F4D50', '#D5D8E5': '#34403F', '#E8F7EF': '#16382A', '#EFEDFF': '#153537',
  '#F1F0FF': '#152F31', '#F6F5FF': '#142B2D', '#FEF0E6': '#3A2619', '#FFE0E0': '#3D2224',
  '#9F1239': '#F43F5E', '#A21CAF': '#D946EF', '#B4532A': '#F07A4A', '#BE185D': '#EC4899',
};

const MAPS: Record<Exclude<Scheme, 'colorful'>, Record<string, string>> = { mono: MONO, dark: DARK };

/** A color in the current scheme (pass the Colorful value). */
export function tc(hex: string): string {
  return scheme === 'colorful' ? hex : (MAPS[scheme][hex.toUpperCase()] ?? hex);
}

/** Remember a scheme on this device and restart the app in it. */
/** Restart the app (used when the scheme changes, or the device flips light/dark while on Automatic). */
export async function reloadApp() {
  if (typeof window !== 'undefined' && window.location) window.location.reload();
  else {
    const { reloadAppAsync } = await import('expo');
    await reloadAppAsync();
  }
}

export async function applyScheme(next: SchemePref) {
  try {
    globalThis.localStorage?.setItem(SCHEME_KEY, next);
  } catch {}
  await reloadApp();
}

/** Swatches for the picker in Settings (always shown in their own colors). */
export const schemePreview: Record<Scheme, string[]> = {
  colorful: ['#5B4CF0', '#16A36A', '#F2711C', '#0EA5E9', '#E5487F'],
  mono: ['#111111', '#5C5C5C', '#8C8C8C', '#2F7D55', '#B3403F'],
  dark: ['#2DD4BF', '#3DD68C', '#FF8A47', '#38BDF8', '#FF6FA0'],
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
/** Text on a filled button or chip in `bg` (light colors in dark mode need dark text). */
export function textOn(bg: string) {
  return isDark && (bg === colors.ink || bg === colors.card) ? '#121318' : '#fff';
}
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
  boxShadow: scheme === 'dark' ? '0px 6px 20px rgba(0, 0, 0, 0.35)' : scheme === 'mono' ? '0px 6px 20px rgba(0, 0, 0, 0.06)' : '0px 6px 20px rgba(26, 24, 80, 0.07)',
} as const;

export const accountKinds: { k: AccountKind; label: string; emoji: string }[] = [
  { k: 'credit', label: 'Credit card', emoji: '💳' },
  { k: 'debit', label: 'Debit card', emoji: '🏧' },
  { k: 'checking', label: 'Checking', emoji: '🏦' },
  { k: 'savings', label: 'Savings', emoji: '🐷' },
  { k: 'cash', label: 'Cash', emoji: '💵' },
  { k: 'wallet', label: 'App / wallet', emoji: '📲' },
];
