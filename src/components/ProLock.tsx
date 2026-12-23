import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffectivePlan, useIsPro } from '../lib/plan';
import { PRICES } from '../lib/prices';
import { colors } from '../lib/theme';
import { Icon } from './Icon';
import { Tap } from './ui';

/** What each Pro screen is, for its lock screen. */
export const PRO_FEATURES: Record<string, { emoji: string; title: string; blurb: string }> = {
  worth: { emoji: '📈', title: 'Net worth', blurb: 'Track everything you own and owe, with a chart that shows it growing over time.' },
  debt: { emoji: '🧾', title: 'Debt payoff', blurb: 'A payoff plan for your cards and loans, with your debt-free date and progress.' },
  retirement: { emoji: '🌴', title: 'Retirement', blurb: 'Your 401(k), IRA and HSA in one place, with yearly limits and employer match.' },
  goals: { emoji: '🎯', title: 'Savings goals', blurb: 'Save for the things that matter and watch each goal fill up.' },
  calendar: { emoji: '📅', title: 'Calendar', blurb: 'Bills, paydays and spending day by day, with your month at a glance.' },
  review: { emoji: '🗓️', title: 'Monthly review', blurb: 'A clear look back at each month: what came in, what went out, and how you did.' },
  year: { emoji: '📆', title: 'Yearly review', blurb: 'Your whole year month by month, side by side.' },
  recurring: { emoji: '🔁', title: 'Bills & paychecks', blurb: 'Bills, subscriptions and paychecks that log themselves on the day.' },
  notifications: { emoji: '🔔', title: 'Reminders & alerts', blurb: 'Bill reminders and budget alerts sent right to your phone.' },
  assets: { emoji: '🏡', title: 'Net worth', blurb: 'Track your home, car, investments and loans as part of your net worth.' },
};

/** Shown in place of a Pro screen for Basic (and view-only) accounts. */
export function ProLock({ feature, modal }: { feature: string; modal?: boolean }) {
  const insets = useSafeAreaInsets();
  const plan = useEffectivePlan();
  const f = PRO_FEATURES[feature] ?? { emoji: '⭐', title: 'Pro feature', blurb: 'This is part of Dove Dollar Pro.' };
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24, paddingTop: insets.top + (modal ? 16 : 40), paddingBottom: 60 }}>
      {modal || router.canGoBack() ? (
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.close} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
      ) : null}
      <View style={{ alignItems: 'center', marginTop: 20 }}>
        <View style={styles.badge}>
          <Text style={{ fontSize: 46 }}>{f.emoji}</Text>
          <View style={styles.pro}>
            <Text style={styles.proText}>PRO</Text>
          </View>
        </View>
        <Text style={styles.title}>{f.title}</Text>
        <Text style={styles.blurb}>{f.blurb}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardHead}>Dove Dollar Pro includes</Text>
        {['Net worth, 401(k), IRA and loans', 'Bills, subscriptions and paychecks', 'Savings goals and debt payoff plan', 'Calendar, monthly and yearly review', 'Reminders and alerts on your phone'].map((t) => (
          <Text key={t} style={styles.item}>
            ✓ {t}
          </Text>
        ))}
      </View>
      <Tap onPress={() => router.push('/plans')} style={styles.primary}>
        <Text style={styles.primaryText}>{plan.level === 'none' ? 'Choose a plan' : `Upgrade to Pro · $${PRICES.pro.month}/mo`}</Text>
      </Tap>
      <Text style={styles.note}>{plan.level === 'basic' ? 'You’re on Basic. Your data is safe and waiting if you upgrade.' : 'Your data is safe. Pick a plan to keep going.'}</Text>
    </ScrollView>
  );
}

/** Wrap a Pro screen: Pro accounts see it, everyone else sees its lock screen. */
export function withPro<P extends object>(Screen: React.ComponentType<P>, feature: string, opts: { modal?: boolean } = {}) {
  function Gated(props: P) {
    const pro = useIsPro();
    return pro ? <Screen {...props} /> : <ProLock feature={feature} modal={opts.modal} />;
  }
  Gated.displayName = `Pro(${feature})`;
  return Gated;
}

/** Small "PRO" tag for menus. */
export function ProTag() {
  return (
    <View style={[styles.pro, { position: 'relative', top: 0, right: 0 }]}>
      <Text style={styles.proText}>PRO</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', top: 0, left: 0, width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  badge: { width: 96, height: 96, borderRadius: 28, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  pro: { position: 'absolute', top: -6, right: -10, backgroundColor: colors.brand, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  proText: { color: '#fff', fontSize: 11, fontWeight: '900', letterSpacing: 0.8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink, marginTop: 18, letterSpacing: -0.5 },
  blurb: { fontSize: 15, color: colors.sub, textAlign: 'center', marginTop: 8, lineHeight: 21, maxWidth: 320 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginTop: 24 },
  cardHead: { fontSize: 13, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  item: { fontSize: 15, color: colors.ink, marginTop: 8, fontWeight: '600' },
  primary: { height: 54, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  note: { fontSize: 13, color: colors.sub, textAlign: 'center', marginTop: 12 },
});
