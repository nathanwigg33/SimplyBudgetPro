import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Chip, Tap } from '../components/ui';
import { api } from '../lib/api';
import { goTo, LEGAL, openLink, SUPPORT_EMAIL, emailSupport } from '../lib/brand';
import { Preview, refreshBilling, setPreview, trialDaysLeft, useEffectivePlan, usePlan } from '../lib/plan';
import { Every, PlanName, PRICES, yearlySaving } from '../lib/prices';
import { useAuth } from '../lib/sync';
import { colors } from '../lib/theme';

const BASIC = ['Monthly budget by category', 'Log spending and income in seconds', 'Left to spend and safe-to-spend per day', 'Heads-up when a category is almost used up', 'Activity history with search', 'Sync across your devices', 'Color schemes'];
const PRO = ['Everything in Basic', 'Net worth, 401(k), IRA and loans', 'Bills, subscriptions and paychecks', 'Savings goals and debt payoff plan', 'Calendar, monthly and yearly review', 'Reminders and alerts on your phone'];
const NAMES: Record<PlanName, string> = { basic: 'Basic', pro: 'Pro' };
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Your plan, the two plans side by side (monthly or yearly), and owner-only tools. */
export default function Plans() {
  const { paid, back } = useLocalSearchParams<{ paid?: string; back?: string }>();
  const s = usePlan();
  const eff = useEffectivePlan();
  const token = useAuth((x) => x.token);
  const [every, setEvery] = useState<Every>('month');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const days = trialDaysLeft(eff.trialEndsAt);
  const bill = eff.preview ? undefined : s.billing;

  // Back from Stripe's page: show the new plan right away.
  useEffect(() => {
    if (!paid && !back) return;
    let on = true;
    setBusy('refresh');
    void refreshBilling(paid).then((ok) => {
      if (!on) return;
      setBusy('');
      const b = usePlan.getState().billing;
      if (paid) setMsg(b ? { ok: true, text: usePlan.getState().reason === 'trial' && b.renews ? `🎉 You’re all set! Your free trial continues, and ${NAMES[b.plan]} starts ${day(b.renews)}.` : `🎉 You’re all set! ${NAMES[b.plan]} is ready on all your devices.` } : { ok: false, text: ok ? 'Thanks! Your payment is still going through. Your plan will turn on by itself in a few minutes.' : 'Thanks! We couldn’t check your plan just now. It’ll turn on by itself once you’re back online.' });
      router.setParams({ paid: undefined, back: undefined });
    });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paid, back]);

  async function open(key: string, path: string, body?: unknown) {
    if (busy) return;
    setMsg(null);
    setBusy(key);
    try {
      const { url } = await api<{ url: string }>(path, { method: 'POST', token, body: body ?? {} });
      goTo(url);
      // Leaving for Stripe's page. If they come straight back, the buttons work again.
      setTimeout(() => setBusy(''), 4000);
    } catch (e: any) {
      setBusy('');
      setMsg({ ok: false, text: e?.message ?? 'Something went wrong. Please try again.' });
    }
  }
  const choose = (p: PlanName) => open(p, '/api/billing/checkout', { plan: p, every });
  const manage = () => open('manage', '/api/billing/portal');

  async function connect() {
    if (busy) return;
    setMsg(null);
    setBusy('connect');
    try {
      const r = await api<{ mode: string }>('/api/billing/connect', { method: 'POST', token, body: {} });
      await refreshBilling();
      setMsg({ ok: true, text: r.mode === 'live' ? '✅ Stripe is connected for real payments.' : '✅ Stripe is connected in test mode. Buy a plan with the test card to try it.' });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? 'Something went wrong. Please try again.' });
    }
    setBusy('');
  }

  const status = eff.preview
    ? { title: `Previewing: ${s.preview === 'none' ? 'trial ended' : s.preview === 'trial' ? 'Pro trial' : s.preview === 'basic' ? 'Basic' : 'Pro'}`, sub: 'Only you see this. Your real account is unchanged.' }
    : s.reason === 'trial'
      ? {
          title: `Pro free trial · ${days} day${days === 1 ? '' : 's'} left`,
          sub: !bill
            ? 'Everything is unlocked. When your trial ends, nothing is charged unless you’ve picked a plan.'
            : bill.canceled
              ? 'Everything is unlocked until your trial ends.'
              : `Everything is unlocked until then. ${NAMES[bill.plan]} starts when your trial ends.`,
        }
      : s.reason === 'expired'
        ? { title: s.ended ? 'Your plan has ended' : 'Your free trial has ended', sub: 'Your budget is safe and you can still see it. Choose a plan to keep adding and changing things.' }
        : s.reason === 'paid'
          ? { title: `You’re on ${s.level === 'pro' ? 'Pro' : 'Basic'}`, sub: 'Thanks for supporting Dove Dollar!' }
          : s.reason === 'owner'
            ? { title: 'Pro · owner', sub: 'Your account always has everything.' }
            : s.reason === 'comp'
              ? { title: 'Pro · free', sub: 'You have Pro for free. Thanks for helping build Dove Dollar!' }
              : { title: 'Pro · early access', sub: 'Everything is free while Dove Dollar is getting ready to launch.' };
  const current = bill ? bill.plan : eff.trial || s.reason === 'owner' ? null : eff.level;
  const free = s.reason === 'comp';

  const card = (p: PlanName, blurb: string, items: string[]) => {
    const mine = current === p && !eff.preview;
    const label = busy === p ? '' : bill ? (mine ? 'Your plan' : `Switch to ${NAMES[p]}`) : mine && !s.canBuy ? 'Your plan' : s.canBuy && !free ? `Choose ${NAMES[p]}` : `Choose ${NAMES[p]} · coming soon`;
    const can = bill ? !mine : !!s.canBuy && !free;
    return <PlanCard name={NAMES[p]} plan={p} every={bill && mine ? bill.every : every} blurb={blurb} items={items} active={mine} upcoming={!!bill && s.reason === 'trial'} popular={p === 'pro'} label={label} onPress={can ? () => (bill ? manage() : choose(p)) : undefined} hideButton={free} />;
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.topTitle}>Your plan</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        {msg ? (
          <View style={[styles.msg, { backgroundColor: msg.ok ? colors.goodBg : colors.badBg }]}>
            <Text style={[styles.msgText, { color: msg.ok ? colors.good : colors.bad }]}>{msg.text}</Text>
          </View>
        ) : null}
        {busy === 'refresh' ? <ActivityIndicator color={colors.brand} style={{ marginBottom: 14 }} /> : null}

        <View style={[styles.status, eff.level === 'none' && { backgroundColor: colors.badBg }]}>
          <Text style={[styles.statusTitle, eff.level === 'none' && { color: colors.bad }]}>{status.title}</Text>
          <Text style={styles.statusSub}>{status.sub}</Text>
        </View>

        {bill ? (
          <View style={[styles.bill, bill.issue && { borderColor: colors.bad }]}>
            <Text style={styles.billTitle}>
              {NAMES[bill.plan]}, {bill.every === 'year' ? 'yearly' : 'monthly'} · ${PRICES[bill.plan][bill.every]}/{bill.every}
              {bill.test ? ' · test purchase' : ''}
            </Text>
            <Text style={[styles.billSub, bill.issue && { color: colors.bad, fontWeight: '700' }]}>
              {bill.issue
                ? 'Your last payment didn’t go through. Update your card to keep your plan.'
                : bill.renews
                  ? bill.canceled
                    ? s.reason === 'trial'
                      ? 'Canceled. You won’t be charged.'
                      : `Canceled. You have it until ${day(bill.renews)}, and you won’t be charged again.`
                    : s.reason === 'trial'
                      ? `First payment ${day(bill.renews)}. Cancel before then and you won’t be charged.`
                      : `Renews ${day(bill.renews)}.`
                  : ''}
            </Text>
            <Tap onPress={manage} style={styles.manage} accessibilityLabel="Manage or cancel plan">
              {busy === 'manage' ? <ActivityIndicator color={colors.brand} /> : <Text style={styles.manageText}>{bill.issue ? 'Update payment method' : bill.canceled ? 'Keep or change my plan' : 'Manage or cancel'}</Text>}
            </Tap>
          </View>
        ) : null}

        {!bill && !free ? (
          <View style={styles.seg} accessibilityRole="radiogroup">
            {(['month', 'year'] as const).map((e) => (
              <Tap key={e} onPress={() => setEvery(e)} style={[styles.segBtn, every === e && styles.segOn]} accessibilityRole="radio" accessibilityState={{ checked: every === e }}>
                <Text style={[styles.segText, every === e && { color: colors.ink }]}>{e === 'month' ? 'Monthly' : 'Yearly'}</Text>
                {e === 'year' ? <Text style={styles.save}>Save {yearlySaving('pro')}%</Text> : null}
              </Tap>
            ))}
          </View>
        ) : null}

        {card('basic', 'Everything you need to budget every month.', BASIC)}
        {card('pro', 'Your whole financial life in one app.', PRO)}

        {free ? null : (
          <Text style={styles.foot}>
            {s.canBuy || bill
              ? `Plans renew automatically every month or year until you cancel. Cancel anytime here and keep your plan for the time you’ve paid for. ${s.reason === 'trial' ? 'If you choose a plan during your trial, your first payment is when the trial ends. ' : ''}Tax may be added where it applies. Payments are handled by Stripe and Link; we never see your card.`
              : 'Payments are coming soon. Cancel anytime once they’re live.'}
          </Text>
        )}
        <View style={styles.links}>
          <Text style={styles.link} onPress={() => openLink(LEGAL.terms)}>Terms</Text>
          <Text style={styles.link} onPress={() => openLink(LEGAL.refunds)}>Refunds</Text>
          <Text style={styles.link} onPress={emailSupport} accessibilityLabel={`Email ${SUPPORT_EMAIL}`}>Need help?</Text>
        </View>

        {s.owner ? (
          <View style={styles.ownerBox}>
            <Text style={styles.ownerHead}>💳 Payments (only you see this)</Text>
            <Text style={styles.ownerText}>
              {s.stripe === 'live'
                ? '✅ Connected to Stripe for real payments.'
                : s.stripe === 'test'
                  ? '🧪 Connected to Stripe’s test mode. Only you can buy, and no real money moves.'
                  : s.stripe === 'not-connected'
                    ? 'Your Stripe key is in place. Tap Connect to set up the plans in Stripe.'
                    : 'Step 1: add your Stripe key in Cloudflare. Then come back here and tap Connect.'}
            </Text>
            <Tap once onPress={connect} style={styles.ownerBtn}>
              {busy === 'connect' ? <ActivityIndicator color={colors.brand} /> : <Text style={styles.manageText}>{s.stripe === 'live' || s.stripe === 'test' ? 'Connect again' : 'Connect Stripe'}</Text>}
            </Tap>
          </View>
        ) : null}
        {s.owner ? (
          <View style={styles.ownerBox}>
            <Text style={styles.ownerHead}>👀 Preview the app as… (only you see this)</Text>
            <View style={styles.chips}>
              {(
                [
                  [null, 'My real plan'],
                  ['pro', 'Pro'],
                  ['trial', 'Pro trial'],
                  ['basic', 'Basic'],
                  ['none', 'Trial ended'],
                ] as [Preview, string][]
              ).map(([k, label]) => (
                <Chip key={label} label={label} active={s.preview === k} onPress={() => setPreview(k)} />
              ))}
            </View>
            <Text style={styles.ownerNote}>
              Plans are {s.live ? 'live' : 'switched off'}: {s.live ? 'new accounts get a 7-day trial.' : 'everyone has Pro until you turn them on.'} While previewing “Trial ended”, nothing you do is saved.
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

function PlanCard({ name, plan, every, blurb, items, active, upcoming, popular, label, onPress, hideButton }: { name: string; plan: PlanName; every: Every; blurb: string; items: string[]; active?: boolean; upcoming?: boolean; popular?: boolean; label: string; onPress?: () => void; hideButton?: boolean }) {
  const price = PRICES[plan][every];
  return (
    <View style={[styles.card, popular && { borderColor: colors.brand }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.name}>{name}</Text>
        {active ? <Text style={styles.current}>{upcoming ? 'Starts after trial' : 'Current plan'}</Text> : popular ? <Text style={styles.popular}>Everything included</Text> : null}
      </View>
      <Text style={styles.price}>
        ${price}
        <Text style={styles.per}> / {every}</Text>
      </Text>
      {every === 'year' ? <Text style={styles.monthly}>About ${(price / 12).toFixed(2)} a month</Text> : null}
      <Text style={styles.blurb}>{blurb}</Text>
      {items.map((t) => (
        <Text key={t} style={styles.item}>
          ✓ {t}
        </Text>
      ))}
      {hideButton ? null : (
        <Tap once disabled={!onPress} onPress={onPress} style={[styles.btn, (!popular || !onPress) && { backgroundColor: colors.track }]} accessibilityRole="button" accessibilityLabel={label || `Opening ${name}`}>
          {label ? <Text style={[styles.btnText, (!popular || !onPress) && { color: onPress ? colors.ink : colors.sub }]}>{label}</Text> : <ActivityIndicator color={popular ? '#fff' : colors.ink} />}
        </Tap>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  msg: { borderRadius: 16, padding: 14, marginBottom: 14 },
  msgText: { fontSize: 15, fontWeight: '700', lineHeight: 21 },
  status: { backgroundColor: colors.goodBg, borderRadius: 18, padding: 16 },
  statusTitle: { fontSize: 18, fontWeight: '800', color: colors.good },
  statusSub: { fontSize: 14, color: colors.sub, marginTop: 4, lineHeight: 20 },
  bill: { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginTop: 12, borderWidth: 1.5, borderColor: colors.line },
  billTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  billSub: { fontSize: 14, color: colors.sub, marginTop: 4, lineHeight: 20 },
  manage: { height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  manageText: { fontSize: 15, fontWeight: '800', color: colors.brand },
  seg: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 16, padding: 4, marginTop: 18 },
  segBtn: { flex: 1, height: 44, borderRadius: 13, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.card, boxShadow: '0px 2px 8px rgba(26,24,80,0.08)' } as any,
  segText: { fontSize: 15, fontWeight: '700', color: colors.sub },
  save: { fontSize: 12, fontWeight: '800', color: colors.good, backgroundColor: colors.goodBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, marginTop: 16, borderWidth: 2, borderColor: 'transparent' },
  name: { fontSize: 20, fontWeight: '800', color: colors.ink },
  current: { fontSize: 12, fontWeight: '800', color: colors.good, backgroundColor: colors.goodBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  popular: { fontSize: 12, fontWeight: '800', color: '#fff', backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  price: { fontSize: 32, fontWeight: '800', color: colors.ink, marginTop: 6, letterSpacing: -1 },
  per: { fontSize: 15, fontWeight: '600', color: colors.sub, letterSpacing: 0 },
  monthly: { fontSize: 13, fontWeight: '700', color: colors.good, marginTop: 2 },
  blurb: { fontSize: 14, color: colors.sub, marginTop: 4, marginBottom: 6 },
  item: { fontSize: 14, color: colors.ink, marginTop: 7, fontWeight: '600' },
  btn: { height: 50, borderRadius: 15, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  foot: { fontSize: 13, color: colors.sub, textAlign: 'center', marginTop: 16, lineHeight: 19 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 22, marginTop: 12 },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand, paddingVertical: 6 },
  ownerBox: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginTop: 22, borderWidth: 1.5, borderColor: colors.line, borderStyle: 'dashed' },
  ownerHead: { fontSize: 14, fontWeight: '800', color: colors.ink, marginBottom: 8 },
  ownerText: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  ownerBtn: { height: 44, borderRadius: 14, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ownerNote: { fontSize: 12, color: colors.sub, marginTop: 10, lineHeight: 17 },
});
