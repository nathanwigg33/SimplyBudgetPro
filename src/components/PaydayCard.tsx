import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PaydayInfo } from '../lib/calendar';
import { fromISO, money } from '../lib/format';
import { colors, tc } from '../lib/theme';
import { Tap } from './ui';

const day = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Top of the Calendar: days until payday, what's still due before it, and what's free per day. */
export function PaydayCard({ p, accountName, budgetPerDay }: { p: PaydayInfo; accountName?: string; budgetPerDay: number }) {
  const [open, setOpen] = useState(false);
  if (!p.next) {
    return (
      <Tap onPress={() => router.push({ pathname: '/setup', params: { mode: 'one', step: 'bills' } })} style={styles.card}>
        <Text style={styles.title}>💵 Until next payday</Text>
        <Text style={styles.sub}>Add your paycheck to see what’s due before payday and what’s safe to spend each day until then.</Text>
        <Text style={styles.link}>Add my paycheck ›</Text>
      </Tap>
    );
  }
  const total = p.from ? Math.max(1, Math.round((fromISO(p.next.date).getTime() - fromISO(p.from).getTime()) / 86400000)) : 14;
  const done = Math.min(1, Math.max(0, 1 - p.daysUntil / total));
  const shown = open ? p.bills : p.bills.slice(0, 3);
  const tight = p.free !== undefined && p.free < 0;
  const perDay = p.perDay ?? budgetPerDay;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>💵 Until next payday</Text>
          <Text style={styles.big}>{p.daysUntil === 0 ? 'Payday is today!' : p.daysUntil === 1 ? 'Payday is tomorrow' : `${p.daysUntil} days`}</Text>
          <Text style={styles.sub}>
            {p.next.desc} · {money(p.next.amount)} · {day(p.next.date)}
          </Text>
        </View>
        {p.daysUntil > 0 ? (
          <View style={[styles.safe, tight && { backgroundColor: colors.badBg }]}>
            <Text style={[styles.safeBig, tight && { color: colors.bad }]}>{tight ? money(0) : money(perDay)}</Text>
            <Text style={styles.safeSub}>per day</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.round(done * 100)}%` }]} />
      </View>

      {p.daysUntil > 0 ? (
        <>
          <View style={styles.math}>
            {p.balance !== undefined ? (
              <>
                <Row label={`${accountName ?? 'Bank'} now`} value={money(p.balance, { cents: true })} />
                <Row label={`Due before payday (${p.bills.length})`} value={`−${money(p.billsTotal, { cents: true })}`} red />
                <View style={styles.line} />
                <Row label={tight ? 'Short before payday' : 'Free to spend'} value={money(p.free!, { cents: true })} strong bad={tight} />
              </>
            ) : (
              <>
                <Row label={`Due before payday (${p.bills.length})`} value={money(p.billsTotal, { cents: true })} />
                <Text style={styles.note}>Per day uses what’s left in your spending budget. Add a bank balance to base it on your account.</Text>
              </>
            )}
          </View>
          {tight ? <Text style={[styles.note, { color: colors.bad }]}>⚠️ Your bills before payday are more than what’s in {accountName ?? 'the account'}. Consider moving money or delaying something.</Text> : null}
          {p.bills.length ? <Text style={styles.listHead}>Due before payday</Text> : null}
          {shown.map((b) => (
            <View key={b.key} style={styles.bill}>
              <Text style={{ fontSize: 16, width: 26 }}>{b.emoji}</Text>
              <Text style={styles.billTitle} numberOfLines={1}>
                {b.title}
              </Text>
              <Text style={[styles.billDate, b.waiting && { color: colors.warn }]}>{b.waiting ? 'Waiting' : day(b.date).replace(/^\w+, /, '')}</Text>
              <Text style={styles.billAmt}>{money(b.amount, { cents: true })}</Text>
            </View>
          ))}
          {p.bills.length > 3 ? (
            <Tap onPress={() => setOpen(!open)}>
              <Text style={styles.link}>{open ? 'Show less' : `+${p.bills.length - 3} more`}</Text>
            </Tap>
          ) : p.bills.length === 0 ? (
            <Text style={styles.note}>Nothing else due before payday 🎉</Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function Row({ label, value, red, strong, bad }: { label: string; value: string; red?: boolean; strong?: boolean; bad?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && { color: colors.ink, fontWeight: '800' }]}>{label}</Text>
      <Text style={[styles.rowVal, red && { color: tc('#E5484D') }, strong && { fontSize: 17, fontWeight: '800', color: bad ? colors.bad : colors.good }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, marginTop: 14 },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  eyebrow: { fontSize: 12, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5 },
  big: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.8, marginTop: 2 },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  safe: { backgroundColor: colors.goodBg, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  safeBig: { fontSize: 20, fontWeight: '800', color: colors.good, letterSpacing: -0.5 },
  safeSub: { fontSize: 11, fontWeight: '700', color: colors.sub },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, marginTop: 14, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.brand },
  math: { marginTop: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowLabel: { fontSize: 14, color: colors.sub, fontWeight: '600' },
  rowVal: { fontSize: 14, color: colors.ink, fontWeight: '700' },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: 2 },
  note: { fontSize: 12, color: colors.sub, marginTop: 8, lineHeight: 17 },
  listHead: { fontSize: 12, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 16 },
  bill: { flexDirection: 'row', alignItems: 'center', paddingTop: 10 },
  billTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  billDate: { fontSize: 12, color: colors.sub, fontWeight: '600', marginHorizontal: 8 },
  billAmt: { fontSize: 14, fontWeight: '700', color: colors.ink, minWidth: 70, textAlign: 'right' },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand, marginTop: 10 },
});
