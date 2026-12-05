import { AccountKind, CategoryType } from './types';

/**
 * Color schemes. Colorful is the original look; Slate is a calm, neutral version of it.
 * Every color in the app is written in its Colorful value and passed through tc(), which
 * swaps it for its Slate partner when that scheme is on.
 */
export type Scheme = 'colorful' | 'slate' | 'mono';
export const SCHEME_KEY = 'simplybudgetpro-scheme';

function readScheme(): Scheme {
  try {
    // Read synchronously so every screen's styles are built with the right colors.
    // (Web uses localStorage; on a phone build this needs a synchronous store such as expo-sqlite's.)
    const v = globalThis.localStorage?.getItem(SCHEME_KEY);
    if (v === 'mono') return 'mono';
    return v === 'slate' || v === 'stone' ? 'slate' : 'colorful'; // 'stone' was the first neutral scheme
  } catch {
    return 'colorful';
  }
}

export const scheme: Scheme = readScheme();

/** Colorful color → its Cool slate partner. */
const SLATE: Record<string, string> = {
  // Base
  '#F4F5FA': '#F3F5F8', '#14152B': '#1E2733', '#6B6F86': '#66707D', '#A3A7BC': '#A2AAB5',
  '#ECEDF4': '#E6EAF0', '#EEF0F6': '#ECEFF3', '#5B4CF0': '#3B5B7E', '#8A5CF6': '#557497',
  '#3B2FD9': '#1F2A38', '#7B4DF2': '#243142', '#B067F0': '#2E3D52',
  '#16A36A': '#3F8A68', '#E3F7EE': '#E5F1EB', '#E8930C': '#C08A3A', '#FFF3DD': '#F7EFE2',
  '#E5484D': '#C0525A', '#FDE8E9': '#F7E6E7',
  // Category types
  '#F2711C': '#6E8FB0', '#FEEFE3': '#E9EFF5', '#0EA5E9': '#4E9AA6', '#E1F3FC': '#E3F0F2',
  '#E5487F': '#9A7FA6', '#FDE7EF': '#F0EBF3', '#7C5A3C': '#6B7480', '#F4ECE4': '#ECEEF1',
  '#0F9D8F': '#4C8C80', '#DFF5F2': '#E3EFEC', '#ECEAFE': '#E8EDF3',
  // Accents, rings, charts and summaries
  '#D9CCFF': '#C9D6E6', '#CFC2FF': '#BFCDDE', '#FFB4B4': '#E8B3B7', '#C9CBE0': '#C7CED8',
  '#C2410C': '#A0615A', '#FFF1E6': '#F1F3F6', '#FFF8E6': '#F6F4EE',
  '#0B9466': '#2F7357', '#1FBF7F': '#46906F', '#C9303A': '#A6434B', '#F0606A': '#C56169',
  '#D7FBE8': '#D9EDE3', '#DB2777': '#8E6E9A', '#3CC48A': '#6FAA8C', '#B9BDD0': '#BFC6D0',
  '#D5D8E5': '#D1D7E0', '#E8F7EF': '#E6F1EB', '#EFEDFF': '#E9EEF4', '#F1F0FF': '#ECF0F5',
  '#F5B83D': '#D1AE6A', '#F6F5FF': '#F1F4F8', '#FEF0E6': '#EDF1F5', '#FFE0E0': '#F0DCDE',
  '#F5A524': '#C2A15C', '#9F1239': '#8B5A63', '#A21CAF': '#7E6C93', '#B4532A': '#8F6A5C',
  '#BE185D': '#946478',
};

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

const MAPS: Record<Exclude<Scheme, 'colorful'>, Record<string, string>> = { slate: SLATE, mono: MONO };

/** A color in the current scheme (pass the Colorful value). */
export function tc(hex: string): string {
  return scheme === 'colorful' ? hex : (MAPS[scheme][hex.toUpperCase()] ?? hex);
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
  slate: ['#243142', '#3B5B7E', '#3F8A68', '#6E8FB0', '#4E9AA6'],
  mono: ['#111111', '#5C5C5C', '#8C8C8C', '#2F7D55', '#B3403F'],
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
  boxShadow: scheme === 'mono' ? '0px 6px 20px rgba(0, 0, 0, 0.06)' : scheme === 'slate' ? '0px 6px 20px rgba(30, 39, 51, 0.07)' : '0px 6px 20px rgba(26, 24, 80, 0.07)',
} as const;

export const accountKinds: { k: AccountKind; label: string; emoji: string }[] = [
  { k: 'credit', label: 'Credit card', emoji: '💳' },
  { k: 'debit', label: 'Debit card', emoji: '🏧' },
  { k: 'checking', label: 'Checking', emoji: '🏦' },
  { k: 'savings', label: 'Savings', emoji: '🐷' },
  { k: 'cash', label: 'Cash', emoji: '💵' },
  { k: 'wallet', label: 'App / wallet', emoji: '📲' },
];
