import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Chip, Tap } from '../components/ui';
import { PRICES, Preview, setPreview, trialDaysLeft, useEffectivePlan, usePlan } from '../lib/plan';
import { colors } from '../lib/theme';

const BASIC = ['Monthly budget by category', 'Log spending and income in seconds', 'Left to spend and safe-to-spend per day', 'Heads-up when a category is almost used up', 'Activity history with search', 'Sync across your devices', 'Color schemes'];
const PRO = ['Everything in Basic', 'Net worth, 401(k), IRA and loans', 'Bills, subscriptions and paychecks', 'Savings goals and debt payoff plan', 'Calendar, monthly and yearly review', 'Reminders and alerts on your phone'];

/** Your plan, the two plans side by side, and (owner only) a preview switch. */
export default function Plans() {
  const s = usePlan();
  const eff = useEffectivePlan();
  const days = trialDaysLeft(eff.trialEndsAt);
  const status = eff.preview
    ? { title: `Previewing: ${s.preview === 'none' ? 'trial ended' : s.preview === 'trial' ? 'Pro trial' : s.preview === 'basic' ? 'Basic' : 'Pro'}`, sub: 'Only you see this. Your real account is unchanged.' }
    : s.reason === 'trial'
      ? { title: `Pro free trial · ${days} day${days === 1 ? '' : 's'} left`, sub: 'Everything is unlocked. Pick a plan any time to keep going after your trial.' }
      : s.reason === 'expired'
        ? { title: 'Your free trial has ended', sub: 'Your budget is safe and you can still see it. Choose a plan to keep adding and changing things.' }
        : s.reason === 'paid'
          ? { title: `You’re on ${s.level === 'pro' ? 'Pro' : 'Basic'}`, sub: 'Thanks for supporting Dove Dollar!' }
          : s.reason === 'owner'
            ? { title: 'Pro · owner', sub: 'Your account always has everything.' }
            : s.reason === 'comp'
              ? { title: 'Pro · free', sub: 'You have Pro for free. Thanks for helping build Dove Dollar!' }
              : { title: 'Pro · early access', sub: 'Everything is free while Dove Dollar is getting ready to launch.' };
  const current = eff.level;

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
        <View style={[styles.status, current === 'none' && { backgroundColor: colors.badBg }]}>
          <Text style={[styles.statusTitle, current === 'none' && { color: colors.bad }]}>{status.title}</Text>
          <Text style={styles.statusSub}>{status.sub}</Text>
        </View>

        <PlanCard name="Basic" price={PRICES.basic} blurb="Everything you need to budget every month." items={BASIC} active={current === 'basic' && !eff.trial} />
        <PlanCard name="Pro" price={PRICES.pro} blurb="Your whole financial life in one app." items={PRO} active={current === 'pro' && !eff.trial} popular />

        <Text style={styles.foot}>Payments are coming soon. Cancel anytime once they’re live.</Text>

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

function PlanCard({ name, price, blurb, items, active, popular }: { name: string; price: number; blurb: string; items: string[]; active?: boolean; popular?: boolean }) {
  return (
    <View style={[styles.card, popular && { borderColor: colors.brand, borderWidth: 2 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.name}>{name}</Text>
        {active ? <Text style={styles.current}>Current plan</Text> : popular ? <Text style={styles.popular}>Most popular</Text> : null}
      </View>
      <Text style={styles.price}>
        ${price}
        <Text style={styles.per}> / month</Text>
      </Text>
      <Text style={styles.blurb}>{blurb}</Text>
      {items.map((t) => (
        <Text key={t} style={styles.item}>
          ✓ {t}
        </Text>
      ))}
      <View style={[styles.btn, !popular && { backgroundColor: colors.track }]}>
        <Text style={[styles.btnText, !popular && { color: colors.sub }]}>{active ? 'Your plan' : `Choose ${name} · coming soon`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  status: { backgroundColor: colors.goodBg, borderRadius: 18, padding: 16 },
  statusTitle: { fontSize: 18, fontWeight: '800', color: colors.good },
  statusSub: { fontSize: 14, color: colors.sub, marginTop: 4, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 18, marginTop: 16, borderWidth: 2, borderColor: 'transparent' },
  name: { fontSize: 20, fontWeight: '800', color: colors.ink },
  current: { fontSize: 12, fontWeight: '800', color: colors.good, backgroundColor: colors.goodBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  popular: { fontSize: 12, fontWeight: '800', color: '#fff', backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  price: { fontSize: 32, fontWeight: '800', color: colors.ink, marginTop: 6, letterSpacing: -1 },
  per: { fontSize: 15, fontWeight: '600', color: colors.sub, letterSpacing: 0 },
  blurb: { fontSize: 14, color: colors.sub, marginTop: 4, marginBottom: 6 },
  item: { fontSize: 14, color: colors.ink, marginTop: 7, fontWeight: '600' },
  btn: { height: 48, borderRadius: 14, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: 16, opacity: 0.85 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  foot: { fontSize: 13, color: colors.faint, textAlign: 'center', marginTop: 16 },
  ownerBox: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginTop: 22, borderWidth: 1.5, borderColor: colors.line, borderStyle: 'dashed' },
  ownerHead: { fontSize: 14, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ownerNote: { fontSize: 12, color: colors.sub, marginTop: 10, lineHeight: 17 },
});
