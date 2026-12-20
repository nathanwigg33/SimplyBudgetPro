import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { trialDaysLeft, useEffectivePlan } from '../lib/plan';
import { colors } from '../lib/theme';
import { Tap } from './ui';

/** Home: trial days left, or "view only" once a trial ends. Nothing for Basic/Pro. */
export function PlanBanner() {
  const p = useEffectivePlan();
  if (p.level === 'none') {
    return (
      <Tap onPress={() => router.push('/plans')} style={[styles.box, { backgroundColor: colors.badBg }]}>
        <Text style={[styles.title, { color: colors.bad }]}>🔒 Your free trial has ended</Text>
        <Text style={styles.sub}>Your budget is view only. Choose a plan to keep adding and changing things.</Text>
        <Text style={[styles.link, { color: colors.bad }]}>Choose a plan ›</Text>
      </Tap>
    );
  }
  if (p.trial) {
    const d = trialDaysLeft(p.trialEndsAt);
    return (
      <Tap onPress={() => router.push('/plans')} style={styles.box}>
        <Text style={styles.title}>✨ Pro free trial · {d} day{d === 1 ? '' : 's'} left</Text>
        <Text style={styles.link}>See plans ›</Text>
      </Tap>
    );
  }
  return null;
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.card, borderRadius: 18, padding: 14, marginTop: 14, borderWidth: 1.5, borderColor: colors.brand },
  title: { fontSize: 15, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 18 },
  link: { fontSize: 14, fontWeight: '800', color: colors.brand, marginTop: 6 },
});
