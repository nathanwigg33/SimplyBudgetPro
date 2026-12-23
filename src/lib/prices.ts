/** What each plan costs, in dollars. The app shows these and the server creates them in Stripe, so they always match. */
export type PlanName = 'basic' | 'pro';
export type Every = 'month' | 'year';
export const PRICES: Record<PlanName, Record<Every, number>> = {
  basic: { month: 0.99, year: 9.99 },
  pro: { month: 3.99, year: 39.99 },
};
/** Whole percent saved by paying yearly instead of 12 months. */
export const yearlySaving = (p: PlanName) => Math.floor((1 - PRICES[p].year / (PRICES[p].month * 12)) * 100 + 0.5);
