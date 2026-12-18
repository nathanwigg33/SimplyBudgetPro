import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PaydayInfo } from '../lib/calendar';
import { fromISO, money, toISO } from '../lib/format';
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
      <Timeline p={p} />

      {p.daysUntil > 0 ? (
        <>
          {p.balance === undefined ? <Text style={styles.note}>Per day uses what’s left in your spending budget. Add a bank balance to base it on your account.</Text> : null}
          {tight ? <Text style={[styles.note, { color: colors.bad }]}>⚠️ Bills before payday are {money(-p.free!)} more than what’s in {accountName ?? 'the account'}.</Text> : p.free !== undefined ? <Text style={styles.note}>Based on {accountName ?? 'your account'} after the bills below.</Text> : null}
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

/** Last payday → next payday: filled up to today, each bill on its date, the paycheck at the end. */
function Timeline({ p }: { p: PaydayInfo }) {
  const [w, setW] = useState(0);
  const end = p.next!.date;
  const start = p.from ?? plusISO(end, -14);
  const span = Math.max(1, dayDiff(start, end));
  const today = toISO(new Date());
  const x = (iso: string) => Math.min(1, Math.max(0, dayDiff(start, iso) / span)) * w;
  const todayX = x(today);
  // Bills on the same or nearby days share a spot; still-waiting ones sit at today.
  const groups: { x: number; date: string; amount: number; emojis: string[]; waiting: boolean }[] = [];
  for (const b of p.bills) {
    const bx = b.waiting ? todayX : x(b.date);
    const g = groups.find((q) => Math.abs(q.x - bx) < 30);
    if (g) {
      g.amount += b.amount;
      if (!g.emojis.includes(b.emoji)) g.emojis.push(b.emoji);
      g.waiting = g.waiting || b.waiting;
    } else groups.push({ x: bx, date: b.date, amount: b.amount, emojis: [b.emoji], waiting: b.waiting });
  }
  const H = 78;
  const lineY = 44;
  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ height: H, marginHorizontal: 14 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 ? (
          <>
            {/* the pay period */}
            <View style={[styles.tlTrack, { top: lineY - 3, width: w }]} />
            <View style={[styles.tlFill, { top: lineY - 3, width: todayX }]} />
            {/* start dot */}
            <View style={[styles.tlDot, { left: -6, top: lineY - 6, backgroundColor: colors.brand }]} />
            {/* today */}
            <View style={[styles.tlToday, { left: todayX - 1, top: lineY - 11 }]} />
            <Text style={[styles.tlTodayText, { left: Math.min(Math.max(todayX - 30, -14), w - 46), top: lineY + 13 }]}>Today</Text>
            {/* bills */}
            {groups.map((g, i) => (
              <React.Fragment key={i}>
                <View style={[styles.tlBill, { left: g.x - 7, top: lineY - 7, backgroundColor: g.waiting ? colors.warn : tc('#E5484D') }]} />
                <View style={[styles.tlBubble, { left: g.x - (g.emojis.length > 1 ? 22 : 15), top: 4, width: g.emojis.length > 1 ? 44 : 30 }]}>
                  <Text style={{ fontSize: 13 }} numberOfLines={1}>
                    {g.emojis.slice(0, 2).join('')}
                  </Text>
                </View>
                <Text style={[styles.tlAmt, { left: g.x - 34, top: lineY + (Math.abs(g.x - todayX) < 36 ? 30 : 13) }]}>−{money(g.amount)}</Text>
              </React.Fragment>
            ))}
            {/* payday */}
            <View style={[styles.tlPay, { left: w - 15, top: lineY - 15 }]}>
              <Text style={{ fontSize: 14 }}>💵</Text>
            </View>
          </>
        ) : null}
      </View>
      <View style={styles.tlEnds}>
        <Text style={styles.tlEnd}>Last paid · {short(start)}</Text>
        <Text style={[styles.tlEnd, { color: colors.good }]}>Payday · {short(end)}</Text>
      </View>
    </View>
  );
}

const dayDiff = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
const plusISO = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
const short = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, marginTop: 14 },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  eyebrow: { fontSize: 12, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5 },
  big: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.8, marginTop: 2 },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  safe: { backgroundColor: colors.goodBg, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  safeBig: { fontSize: 20, fontWeight: '800', color: colors.good, letterSpacing: -0.5 },
  safeSub: { fontSize: 11, fontWeight: '700', color: colors.sub },
  note: { fontSize: 12, color: colors.sub, marginTop: 8, lineHeight: 17 },
  tlTrack: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: colors.track },
  tlFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: colors.brand },
  tlDot: { position: 'absolute', width: 12, height: 12, borderRadius: 6 },
  tlToday: { position: 'absolute', width: 2, height: 22, borderRadius: 1, backgroundColor: colors.ink },
  tlTodayText: { position: 'absolute', width: 60, textAlign: 'center', fontSize: 11, fontWeight: '800', color: colors.ink },
  tlBill: { position: 'absolute', width: 14, height: 14, borderRadius: 7, borderWidth: 2.5, borderColor: colors.card },
  tlBubble: { position: 'absolute', height: 26, borderRadius: 12, backgroundColor: colors.badBg, alignItems: 'center', justifyContent: 'center' },
  tlAmt: { position: 'absolute', width: 68, textAlign: 'center', fontSize: 11, fontWeight: '800', color: tc('#E5484D') },
  tlPay: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: colors.goodBg, borderWidth: 2, borderColor: colors.good, alignItems: 'center', justifyContent: 'center' },
  tlEnds: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  tlEnd: { fontSize: 11, fontWeight: '700', color: colors.sub },
  listHead: { fontSize: 12, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 16 },
  bill: { flexDirection: 'row', alignItems: 'center', paddingTop: 10 },
  billTitle: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  billDate: { fontSize: 12, color: colors.sub, fontWeight: '600', marginHorizontal: 8 },
  billAmt: { fontSize: 14, fontWeight: '700', color: colors.ink, minWidth: 70, textAlign: 'right' },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand, marginTop: 10 },
});
