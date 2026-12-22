import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getDebts, nextDue } from '../lib/debt';
import { money, toISO } from '../lib/format';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { Tap } from './ui';

const SOON_DAYS = 5;

/** Card and loan payments due in the next few days that haven't been paid yet. */
export function DebtDueList() {
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const recurring = useStore((s) => s.recurring);
  const due = useMemo(() => {
    const today = new Date();
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const recent = new Date(t0 - 20 * 86400000);
    return getDebts(accounts, items, txns, transfers, recurring)
      // Debts with an automatic payment take care of themselves: it logs on its own, or it shows
      // under "Needs your OK" on the day, so the same payment never has two alerts.
      .filter((d) => d.balance > 0.005 && d.dueDay && !recurring.some((r) => r.payDebt === d.key && !r.paused))
      .map((d) => ({ d, when: nextDue(d.dueDay!, today) }))
      .filter(({ when }) => (when.getTime() - t0) / 86400000 <= SOON_DAYS)
      // A payment in the last ~3 weeks counts as this cycle's, however it was entered (Pay, +, or a confirmed automatic payment).
      .filter(
        ({ d }) =>
          !transfers.some((x) => x.kind !== 'move' && refKey(x.to) === d.key && x.date >= toISO(recent)) &&
          !txns.some((t) => t.paysDebt === d.key && t.direction === 'out' && t.date >= toISO(recent)),
      )
      .sort((a, b) => a.when.getTime() - b.when.getTime());
  }, [accounts, items, txns, transfers, recurring]);
  if (!due.length) return null;
  return (
    <>
      <Text style={styles.heading}>Payments due</Text>
      <View style={styles.card}>
        {due.map(({ d, when }, i) => {
          const days = Math.round((when.getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
          return (
            <View key={d.key} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={{ fontSize: 22, width: 32 }}>{d.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {d.name}
                </Text>
                <Text style={[styles.sub, days <= 1 && { color: colors.bad, fontWeight: '700' }]}>
                  {days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due ${when.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`} · min{' '}
                  {money(d.min)}
                </Text>
              </View>
              <Tap
                onPress={() => router.push({ pathname: '/transfer', params: { kind: d.kind === 'Credit card' ? 'card' : 'loan', to: d.key } })}
                style={styles.pay}
              >
                <Text style={styles.payText}>Pay</Text>
              </Tap>
            </View>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 26, marginBottom: 12, letterSpacing: -0.3 },
  card: { backgroundColor: colors.badBg, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: 'rgba(229,72,77,0.15)' },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  pay: { paddingHorizontal: 16, height: 36, borderRadius: 18, backgroundColor: colors.bad, alignItems: 'center', justifyContent: 'center' },
  payText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
