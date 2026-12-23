/**
 * The account's plan (Basic / Pro / view only), as decided by the server. Until plans go live,
 * everyone has Pro. The owner can preview the app as any plan (only on their own device).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api } from './api';
import type { Every, PlanName } from './prices';
import { useStore } from './store';
import { useAuth } from './sync';

export type Level = 'pro' | 'basic' | 'none';
export type Preview = 'pro' | 'trial' | 'basic' | 'none' | null;

export const TRIAL_DAYS = 7;

interface PlanState {
  level: Level;
  reason: 'beta' | 'owner' | 'comp' | 'paid' | 'trial' | 'expired';
  trialEndsAt?: number;
  live: boolean;
  owner: boolean;
  /** The paid plan, if there is one. */
  billing?: { plan: PlanName; every: Every; renews: number | null; canceled: boolean; issue: boolean; test: boolean };
  /** Had a paid plan that ended. */
  ended?: boolean;
  /** Can this account buy a plan right now? */
  canBuy?: boolean;
  /** Owner only: is Stripe set up? */
  stripe?: 'no-key' | 'not-connected' | 'test' | 'live';
  /** False until they open the link we emailed (unknown until the server says). */
  emailOk?: boolean;
  /** Owner only: see the app as another plan. */
  preview: Preview;
  checkedAt: number;
}

export const usePlan = create<PlanState>()(
  persist(() => ({ level: 'pro', reason: 'beta', live: false, owner: false, preview: null, checkedAt: 0 }) as PlanState, {
    name: 'dovedollar-plan',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

/** What the app should act as right now (the owner's preview wins on their device). */
export function effective(s: PlanState = usePlan.getState()) {
  if (s.owner && s.preview) {
    if (s.preview === 'trial') return { level: 'pro' as Level, trial: true, trialEndsAt: Date.now() + 5 * 86_400_000, preview: true };
    return { level: s.preview as Level, trial: false, trialEndsAt: undefined, preview: true };
  }
  return { level: s.level, trial: s.reason === 'trial', trialEndsAt: s.trialEndsAt, preview: false };
}

export function useEffectivePlan() {
  const s = usePlan();
  return effective(s);
}
export const useIsPro = () => useEffectivePlan().level === 'pro';
export const useReadOnly = () => useEffectivePlan().level === 'none';
export const canEdit = () => effective().level !== 'none';
export const isPro = () => effective().level === 'pro';

export function trialDaysLeft(ends?: number) {
  if (!ends) return 0;
  return Math.max(0, Math.ceil((ends - Date.now()) / 86_400_000));
}

type Account = { emailOk?: boolean; plan?: Omit<PlanState, 'preview' | 'checkedAt' | 'emailOk'> };
function save(r: Account) {
  if (!r.plan) return;
  const { level, reason, trialEndsAt, live, owner, billing, ended, canBuy, stripe } = r.plan;
  usePlan.setState((s) => ({ level, reason, trialEndsAt, live, owner, billing, ended, canBuy, stripe, emailOk: r.emailOk, preview: owner ? s.preview : null, checkedAt: Date.now() }));
}

/** Just back from Stripe's page: have the server check with Stripe now. False if it couldn't be reached. */
export async function refreshBilling(session?: string) {
  const t = useAuth.getState().token;
  if (!t) return false;
  try {
    save(await api<Account>('/api/billing/refresh', { method: 'POST', token: t, body: { session } }));
    return true;
  } catch {
    return false;
  }
}

/** Ask the server what this account has. */
export async function refreshPlan(force = false) {
  const t = useAuth.getState().token;
  if (!t) return;
  if (!force && Date.now() - usePlan.getState().checkedAt < 5 * 60_000) return;
  try {
    save(await api<Account>('/api/me', { token: t }));
  } catch {
    // offline: keep what we knew
  }
}

export function setPreview(p: Preview) {
  if (usePlan.getState().owner) usePlan.setState({ preview: p });
}

// ---------- view only ----------

/** Store actions that change the budget. While view only, they do nothing and open the plans screen. */
const WRITES = [
  'setName', 'completeSetup', 'saveTxn', 'deleteTxn', 'saveCategory', 'linkCategory', 'deleteCategory', 'saveAccount',
  'deleteAccount', 'saveWorthItem', 'saveTransfer', 'deleteTransfer', 'saveRecurring', 'deleteRecurring', 'logRecurring',
  'skipRecurring', 'runRecurring', 'setDebtPlan', 'saveGoal', 'deleteGoal', 'moveGoalMoney', 'ensureDebtCategory',
  'setupLoanPayment', 'setDebtDetails', 'setDebtBalance', 'deleteWorthItem', 'setRetirement', 'clearSamples',
] as const;

let onBlocked: (() => void) | null = null;
/** What to do when someone tries to change something while view only (set by the app shell). */
export function setReadOnlyHandler(fn: () => void) {
  onBlocked = fn;
}

let installed = false;
export function installReadOnlyGuard() {
  if (installed) return;
  installed = true;
  const s = useStore.getState() as any;
  const wrapped: Record<string, unknown> = {};
  for (const name of WRITES) {
    const orig = s[name];
    if (typeof orig !== 'function') continue;
    wrapped[name] = (...args: unknown[]) => {
      if (!canEdit()) {
        // Automatic logging just waits quietly; anything the person tapped opens the plans screen.
        if (name !== 'runRecurring') onBlocked?.();
        return name === 'runRecurring' ? 0 : name === 'saveGoal' ? '' : undefined;
      }
      return orig(...args);
    };
  }
  useStore.setState(wrapped as any);
}
