import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { trialDaysLeft, useEffectivePlan, usePlan } from '../lib/plan';
import { useAuth } from '../lib/sync';
import { colors } from '../lib/theme';
import { Tap } from './ui';

/** Home: trial days left, or "view only" once a trial ends. Nothing for Basic/Pro. */
export function PlanBanner() {
  const p = useEffectivePlan();
  const { ended, billing } = usePlan();
  if (p.level === 'none') {
    return (
      <Tap onPress={() => router.push('/plans')} style={[styles.box, { backgroundColor: colors.badBg }]}>
        <Text style={[styles.title, { color: colors.bad }]}>🔒 Your {ended && !p.preview ? 'plan' : 'free trial'} has ended</Text>
        <Text style={styles.sub}>Your budget is view only. Choose a plan to keep adding and changing things.</Text>
        <Text style={[styles.link, { color: colors.bad }]}>Choose a plan ›</Text>
      </Tap>
    );
  }
  if (p.trial && (p.preview || !billing)) {
    const d = trialDaysLeft(p.trialEndsAt);
    return (
      <Tap onPress={() => router.push('/plans')} style={styles.box}>
        <Text style={styles.title}>✨ Pro free trial · {d} day{d === 1 ? '' : 's'} left</Text>
        <Text style={styles.link}>See plans ›</Text>
      </Tap>
    );
  }
  if (billing?.issue && !p.preview) {
    return (
      <Tap onPress={() => router.push('/plans')} style={[styles.box, { backgroundColor: colors.badBg, borderColor: colors.bad }]}>
        <Text style={[styles.title, { color: colors.bad }]}>💳 Your last payment didn’t go through</Text>
        <Text style={styles.sub}>Update your card to keep your plan.</Text>
        <Text style={[styles.link, { color: colors.bad }]}>Fix it ›</Text>
      </Tap>
    );
  }
  return null;
}

/** Home: until they open the link we emailed. */
export function EmailBanner() {
  const ok = usePlan((s) => s.emailOk);
  const email = useAuth((s) => s.email);
  if (ok !== false) return null;
  return (
    <Tap onPress={() => router.push('/confirm-email')} style={[styles.box, { borderColor: colors.line }]}>
      <Text style={styles.title}>📬 Confirm your email</Text>
      <Text style={styles.sub}>We sent a link to {email}. It’s how we get you back in if you forget your password.</Text>
      <Text style={styles.link}>Send again or fix it ›</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: 18, padding: 14, marginTop: 14, borderWidth: 1.5, borderColor: colors.brand },
  title: { fontSize: 15, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 18 },
  link: { fontSize: 14, fontWeight: '800', color: colors.brand, marginTop: 6 },
});
