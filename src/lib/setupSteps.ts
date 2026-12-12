/** The guided setup's steps after name, income and categories (each can be skipped and finished later). */
export const SETUP_STEPS = ['accounts', 'amounts', 'bills', 'debts', 'savings'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export const STEP_INFO: Record<SetupStep, { emoji: string; title: string; short: string }> = {
  accounts: { emoji: '🏦', title: 'Bank accounts', short: 'Add your accounts and balances' },
  amounts: { emoji: '📊', title: 'Budget amounts', short: 'Set how much goes to each category' },
  bills: { emoji: '🧾', title: 'Paycheck & bills', short: 'Paydays, bills and autopays' },
  debts: { emoji: '💳', title: 'Cards & loans', short: 'Credit cards and loans you’re paying off' },
  savings: { emoji: '🎯', title: 'Savings & retirement', short: 'Savings goals and 401(k)/IRA' },
};
