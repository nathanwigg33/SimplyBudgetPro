/**
 * IRS contribution limits. Source: IRS IR-2025-111 (2026), IR-2026-136 / Notice 2026-66 (2027),
 * Rev. Proc. 2025-19 and 2026-24 (HSA). Add a year here when the IRS announces it (each November).
 */
export const LIMITS: Record<number, { k401: number; k401CatchUp: number; k401CatchUp60: number; ira: number; iraCatchUp: number; hsaSelf: number; hsaFamily: number; hsaCatchUp: number }> = {
  2026: { k401: 24500, k401CatchUp: 8000, k401CatchUp60: 11250, ira: 7500, iraCatchUp: 1100, hsaSelf: 4400, hsaFamily: 8750, hsaCatchUp: 1000 },
  2027: { k401: 25500, k401CatchUp: 8500, k401CatchUp60: 11750, ira: 7500, iraCatchUp: 1100, hsaSelf: 4500, hsaFamily: 9000, hsaCatchUp: 1000 },
};

export type LimitGroup = 'workplace' | 'ira' | 'hsa';

/** Which shared limit an account type counts toward (401k + Roth 401k + 403b share one; IRAs share one). */
export function limitGroup(kind?: string): LimitGroup | undefined {
  if (kind === '401k' || kind === 'roth401k' || kind === '403b') return 'workplace';
  if (kind === 'tradIra' || kind === 'rothIra') return 'ira';
  if (kind === 'hsa') return 'hsa';
  return undefined;
}

/** The yearly limit for you, including catch-up contributions for your age. Falls back to the latest known year. */
export function limitFor(group: LimitGroup, year: number, age?: number, hsaFamily?: boolean) {
  const known = Object.keys(LIMITS).map(Number).sort();
  const y = LIMITS[year] ? year : known.filter((k) => k <= year).pop() ?? known[0];
  const L = LIMITS[y];
  const a = age ?? 0;
  if (group === 'workplace') return { amount: L.k401 + (a >= 60 && a <= 63 ? L.k401CatchUp60 : a >= 50 ? L.k401CatchUp : 0), year: y };
  if (group === 'ira') return { amount: L.ira + (a >= 50 ? L.iraCatchUp : 0), year: y };
  return { amount: (hsaFamily ? L.hsaFamily : L.hsaSelf) + (a >= 55 ? L.hsaCatchUp : 0), year: y };
}

export const groupLabel: Record<LimitGroup, string> = {
  workplace: '401(k) / 403(b)',
  ira: 'IRA (Traditional + Roth)',
  hsa: 'HSA',
};
