import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MonthSwitcher } from '../../components/MonthSwitcher';
import { TxnRow } from '../../components/TxnRow';
import { Chip, Tap } from '../../components/ui';
import { balanceAccounts, buildMonth, CalEvent } from '../../lib/calendar';
import { money, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { colors, isDark, tc } from '../../lib/theme';

const white = (a: number) => `rgba(255,255,255,${a})`;
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DOT = { bill: tc('#E5484D'), debt: tc('#E5484D'), income: tc('#16A36A'), goal: tc('#0EA5E9'), goalDate: tc('#0EA5E9'), paid: tc('#A3A7BC') };
const HEAT = isDark ? '242,113,28' : '242,113,28';

/** $4.5k, $820, -$1.2k: short enough for a calendar square. */
function short(n: number) {
  const a = Math.abs(n);
  const s = a >= 9999.5 ? `${Math.round(a / 1000)}k` : a >= 999.5 ? `${(a / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(a)}`;
  return `${n < -0.5 ? '-' : ''}$${s}`;
}

function longDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

const STATUS: Record<CalEvent['status'], { label: string; color: string; bg: string }> = {
  paid: { label: 'Done ✓', color: colors.good, bg: colors.goodBg },
  upcoming: { label: 'Coming up', color: colors.sub, bg: colors.track },
  today: { label: 'Today', color: colors.warn, bg: colors.warnBg },
  overdue: { label: 'Waiting', color: colors.bad, bg: colors.badBg },
};

export default function CalendarTab() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const month = s.month;
  const today = toISO(new Date());
  const accts = useMemo(() => balanceAccounts(s.accounts), [s.accounts]);
  const [acctId, setAcctId] = useState<string | undefined>(() => (accts.find((a) => a.kind === 'checking') ?? accts[0])?.id);
  const cal = useMemo(
    () => buildMonth(s, month, today, acctId),
    [s.categories, s.accounts, s.worthItems, s.txns, s.transfers, s.recurring, s.goals, month, today, acctId],
  );
  const [sel, setSel] = useState(today);
  // Switching months: pick today if it's in view, else the 1st.
  useEffect(() => setSel(today.startsWith(month) ? today : `${month}-01`), [month, today]);
  const day = cal.days.find((d) => d.date === sel) ?? cal.days[0];

  const [y, m] = month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const cells: (typeof cal.days[number] | null)[] = [...Array(lead).fill(null), ...cal.days];
  while (cells.length % 7) cells.push(null);
  const acct = accts.find((a) => a.id === acctId);

  function act(e: CalEvent) {
    if (e.debtKey) return router.push({ pathname: '/transfer', params: { kind: e.debtKind ?? 'loan', to: e.debtKey } });
    if (e.recurringId && e.payable) return router.push({ pathname: '/recurring-confirm', params: { id: e.recurringId, date: e.date } });
    if (e.goalId) return router.push({ pathname: '/goal', params: { id: e.goalId } });
    if (e.recurringId) return router.push({ pathname: '/recurring-edit', params: { id: e.recurringId } });
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.h1}>Calendar</Text>
        <View style={{ marginTop: 12 }}>
          <MonthSwitcher light />
        </View>
      </LinearGradient>

      {/* Month totals */}
      <View style={styles.tiles}>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>🧾 Bills</Text>
          <Text style={styles.tileBig}>{money(cal.billsTotal)}</Text>
          <Text style={[styles.tileSub, cal.billsLeft > 0 && { color: colors.bad, fontWeight: '700' }]}>{cal.billsLeft > 0 ? `${money(cal.billsLeft)} left` : cal.billsTotal > 0 ? 'All paid ✓' : 'None'}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>💵 Income</Text>
          <Text style={[styles.tileBig, { color: colors.good }]}>{money(cal.incomeReceived)}</Text>
          <Text style={styles.tileSub}>{cal.incomeExpected > 0 ? `of ${money(cal.incomeExpected)} expected` : 'received'}</Text>
        </View>
        <View style={styles.tile}>
          <Text style={styles.tileLabel}>🛍 Spent</Text>
          <Text style={styles.tileBig}>{money(cal.spent)}</Text>
          <Text style={styles.tileSub}>{month === today.slice(0, 7) ? 'so far' : month < today ? 'this month' : 'not yet'}</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        {accts.length > 0 && month >= today.slice(0, 7) ? (
          <View style={styles.balRow}>
            <Text style={styles.balLabel}>Balance:</Text>
            {accts.map((a) => (
              <Chip key={a.id} label={a.name} active={a.id === acctId} onPress={() => setAcctId(a.id)} />
            ))}
            <Chip label="Off" active={!acctId} onPress={() => setAcctId(undefined)} color={colors.sub} />
          </View>
        ) : null}
        {cal.lowest && acct ? (
          <Text style={[styles.lowest, cal.lowest.balance < 0 && { color: colors.bad }]}>
            {cal.lowest.balance < 0 ? '⚠️ ' : ''}Lowest {acct.name} gets this month: <Text style={{ fontWeight: '800' }}>{money(cal.lowest.balance)}</Text> on {longDay(cal.lowest.date)}
          </Text>
        ) : null}

        {/* The month */}
        <View style={styles.card}>
          <View style={styles.weekRow}>
            {WEEK.map((w, i) => (
              <Text key={i} style={styles.weekday}>
                {w}
              </Text>
            ))}
          </View>
          {Array.from({ length: cells.length / 7 }, (_, r) => (
            <View key={r} style={styles.weekRow}>
              {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                if (!d) return <View key={i} style={styles.cell} />;
                const isSel = d.date === sel;
                const isToday = d.date === today;
                const heat = cal.maxSpent > 0 && d.spent > 0 ? 0.1 + 0.5 * (d.spent / cal.maxSpent) : 0;
                const dots = [...new Set(d.events.map((e) => (e.status === 'paid' && e.kind !== 'goalDate' ? 'paid' : e.kind)))].slice(0, 3) as (keyof typeof DOT)[];
                return (
                  <Tap
                    key={i}
                    haptic={false}
                    onPress={() => setSel(d.date)}
                    style={[styles.cell, heat > 0 && !isSel && { backgroundColor: `rgba(${HEAT},${heat.toFixed(2)})` }, isToday && styles.today, isSel && { backgroundColor: colors.brand }]}
                    accessibilityLabel={`${longDay(d.date)}${d.spent ? `, spent ${money(d.spent)}` : ''}${d.events.length ? `, ${d.events.length} scheduled` : ''}`}
                  >
                    <Text style={[styles.dayNum, isSel && { color: '#fff' }, isToday && !isSel && { color: colors.brand }]}>{Number(d.date.slice(8))}</Text>
                    <View style={styles.dots}>
                      {dots.map((k) => (
                        <View key={k} style={[styles.dot, { backgroundColor: isSel ? '#fff' : DOT[k] }]} />
                      ))}
                    </View>
                    {d.balance !== undefined ? (
                      <Text style={[styles.cellBal, d.balance < 0 && { color: colors.bad }, isSel && { color: white(0.9) }]} numberOfLines={1}>
                        {short(d.balance)}
                      </Text>
                    ) : null}
                  </Tap>
                );
              })}
            </View>
          ))}
          <View style={styles.legend}>
            <Legend color={DOT.bill} label="Bill" />
            <Legend color={DOT.income} label="Income" />
            <Legend color={DOT.goal} label="Goal" />
            <Legend color={DOT.paid} label="Done" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={[styles.swatch, { backgroundColor: `rgba(${HEAT},0.45)` }]} />
              <Text style={styles.legendText}>Spending</Text>
            </View>
          </View>
        </View>

        {/* The chosen day */}
        <View style={styles.dayHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dayTitle}>{day.date === today ? `Today · ${longDay(day.date).split(', ')[1]}` : longDay(day.date)}</Text>
            <Text style={styles.daySub}>
              {[day.spent ? `Spent ${money(day.spent, { cents: true })}` : '', day.income ? `Income ${money(day.income, { cents: true })}` : '', day.balance !== undefined && acct ? `${acct.name} ${money(day.balance)}` : '']
                .filter(Boolean)
                .join(' · ') || 'Nothing spent'}
            </Text>
          </View>
          <Tap onPress={() => router.push({ pathname: '/add', params: { date: day.date } })} style={styles.addBtn} accessibilityLabel="Add a transaction on this day">
            <Text style={styles.addText}>＋ Add</Text>
          </Tap>
        </View>

        {day.events.length > 0 ? (
          <View style={[styles.card, { paddingVertical: 4 }]}>
            {day.events.map((e, i) => {
              const st = STATUS[e.status];
              const btn = e.payable && e.status !== 'paid' ? (e.kind === 'income' ? 'Got it' : e.kind === 'goal' ? 'Add now' : 'Pay') : undefined;
              const sub =
                e.kind === 'goalDate'
                  ? `Target ${money(e.amount)}`
                  : e.kind === 'debt'
                    ? e.status === 'paid'
                      ? `Paid ${money(e.amount, { cents: true })}`
                      : `Minimum ${money(e.amount, { cents: true })}`
                    : `${e.kind === 'income' ? '+' : ''}${money(e.amount, { cents: true })}${e.auto ? ' · ⚡ logs itself' : e.status !== 'paid' && e.recurringId ? ' · ✋ needs your OK' : ''}`;
              return (
                <Tap key={e.key} onPress={() => act(e)} style={[styles.evRow, i > 0 && styles.divider]}>
                  <Text style={{ fontSize: 22, width: 34 }}>{e.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.evTitle} numberOfLines={1}>
                      {e.kind === 'goal' ? `Into ${e.title}` : e.title}
                    </Text>
                    <Text style={styles.evSub}>{sub}</Text>
                  </View>
                  {btn ? (
                    <Tap onPress={() => act(e)} style={[styles.payBtn, e.kind === 'income' && { backgroundColor: colors.good }]}>
                      <Text style={styles.payText}>{btn}</Text>
                    </Tap>
                  ) : (
                    <Text style={[styles.pill, { color: st.color, backgroundColor: st.bg }]}>{e.kind === 'goalDate' ? '🎯 Goal' : st.label}</Text>
                  )}
                </Tap>
              );
            })}
          </View>
        ) : null}

        {day.txns.length > 0 ? (
          <>
            <Text style={styles.section}>Transactions</Text>
            <View style={[styles.card, { paddingVertical: 2 }]}>
              {day.txns.map((t) => (
                <TxnRow key={t.id} t={t} cat={s.categories.find((c) => c.id === t.categoryId)} acct={s.accounts.find((a) => a.id === t.accountId)} />
              ))}
            </View>
          </>
        ) : day.events.length === 0 ? (
          <View style={[styles.card, { alignItems: 'center', paddingVertical: 22 }]}>
            <Text style={{ fontSize: 30 }}>🗓️</Text>
            <Text style={styles.empty}>Nothing on this day.</Text>
            <Text style={styles.emptySub}>Tap ＋ Add to log something for {longDay(day.date)}.</Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  h1: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -1 },
  tiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: -30 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 12, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  tileLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  tileBig: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 4, letterSpacing: -0.4 },
  tileSub: { fontSize: 11, color: colors.sub, marginTop: 2 },
  balRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 16 },
  balLabel: { fontSize: 13, fontWeight: '700', color: colors.sub, marginRight: 2 },
  lowest: { fontSize: 13, color: colors.sub, marginTop: 10, lineHeight: 18 },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 10, marginTop: 14 },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.faint, paddingVertical: 6 },
  cell: { flex: 1, height: 58, margin: 2, borderRadius: 12, alignItems: 'center', paddingTop: 6 },
  today: { borderWidth: 2, borderColor: colors.brand },
  dayNum: { fontSize: 14, fontWeight: '700', color: colors.ink },
  dots: { flexDirection: 'row', gap: 3, height: 7, marginTop: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  cellBal: { fontSize: 9, fontWeight: '700', color: colors.sub, marginTop: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, paddingTop: 10, paddingBottom: 4 },
  legendText: { fontSize: 11, color: colors.sub, fontWeight: '600' },
  swatch: { width: 12, height: 10, borderRadius: 3 },
  dayHead: { flexDirection: 'row', alignItems: 'center', marginTop: 22, gap: 10 },
  dayTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  daySub: { fontSize: 13, color: colors.sub, marginTop: 3 },
  addBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  addText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  evRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  evTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  evSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  payBtn: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  payText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  section: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 20, marginLeft: 4 },
  empty: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 6 },
  emptySub: { fontSize: 13, color: colors.sub, marginTop: 4, textAlign: 'center' },
});
