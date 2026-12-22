import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { RecurringRow } from '../components/RecurringBits';
import { Card, Chip, Tap, tap } from '../components/ui';
import { catDebtKeys, durationLabel, getDebts, monthLabel, nextDue, simulate, startAmount, timeline, ymLabel } from '../lib/debt';
import { dayLabel, fromISO, money, uid } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { withPro } from '../components/ProLock';

/** One debt: its numbers, the budget category that pays it, and recent payments. */
function DebtDetail() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const cats = useStore((s) => s.categories);
  const plan = useStore((s) => s.debtPlan);
  const link = useStore((s) => s.linkCategory);
  const saveCat = useStore((s) => s.saveCategory);
  const autopay = useStore((s) => s.recurring.find((r) => r.payDebt === key));

  const recurring = useStore((s) => s.recurring);
  const debts = useMemo(() => getDebts(accounts, items, txns, transfers, recurring), [accounts, items, txns, transfers, recurring]);
  const d = debts.find((x) => x.key === key);
  const result = useMemo(() => simulate(debts.filter((x) => x.balance > 0.005), plan.strategy, plan.extra), [debts, plan.strategy, plan.extra]);
  const tl = useMemo(() => timeline(debts, result, txns, transfers), [debts, result, txns, transfers]);
  if (!d) return null;

  const start = startAmount(d, plan.start);
  const startLabel = d.origDate ? ymLabel(d.origDate) : plan.startedAt ? fromISO(plan.startedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : 'Start';
  const paid = Math.max(0, start - d.balance);
  const done = start > 0 ? Math.max(0, Math.min(1, (start - d.balance) / start)) : 0;
  const alone = tl.alone[d.key] ?? Infinity; // paying just its own payment
  const planned = tl.planned[d.key] ?? Infinity; // with the plan
  const m = isFinite(alone) ? alone : undefined;
  const linked = cats.find((c) => catDebtKeys(c).includes(d.key));
  const choices = cats.filter((c) => c.type !== 'income');
  const sharing = linked ? catDebtKeys(linked).filter((k) => k !== d.key).map((k) => debts.find((x) => x.key === k)?.name).filter(Boolean) : [];
  // No due date typed in but a monthly automatic payment is set up: that payment day is when it's paid.
  const dueDay = d.dueDay ?? (autopay && !autopay.paused && autopay.freq === 'monthly' ? autopay.day : undefined);
  const due = dueDay ? nextDue(dueDay) : undefined;
  const payments = [
    ...txns.filter((t) => t.paysDebt === d.key).map((t) => ({ id: t.id, date: t.date, amount: t.amount, principal: t.debtPrincipal ?? 0, how: t.desc })),
    ...transfers.filter((t) => refKey(t.to) === d.key).map((t) => ({ id: t.id, date: t.date, amount: t.amount, principal: t.amount, how: 'Payment' })),
  ]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 12);

  function newCategory() {
    const id = uid();
    saveCat({ id, name: `${d!.name} payment`, type: 'debt', budget: Math.round(d!.min), emoji: d!.emoji });
    link(id, d!.key);
    tap('success');
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title} numberOfLines={1}>
          {d.emoji} {d.name}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        <Card>
          <Text style={styles.label}>Left to pay</Text>
          <Text style={styles.big}>{money(d.balance, { cents: true })}</Text>
          <Text style={[styles.paidLine, paid <= 0 && { color: colors.sub }]}>
            {paid > 0 ? `Paid ${money(paid)} of ${money(start)} · ${Math.round(done * 100)}%` : `Started at ${money(start)}`}
          </Text>

          {/* Journey: where it started, where you are, when it's gone */}
          <View style={styles.journey}>
            <View style={styles.track} />
            <View style={[styles.trackFill, { width: `${done * 100}%`, backgroundColor: d.color }]} />
            <View style={[styles.dot, { left: 0, backgroundColor: d.color }]} />
            <View style={[styles.dot, styles.dotNow, { left: `${done * 100}%`, borderColor: d.color }]} />
            <View style={[styles.dot, { left: '100%', backgroundColor: m !== undefined ? colors.good : colors.line }]} />
          </View>
          <View style={styles.jLabels}>
            <View style={{ alignItems: 'flex-start' }}>
              <Text style={styles.jWhen}>{startLabel}</Text>
              <Text style={styles.jAmt}>{money(start)}</Text>
            </View>
            <View style={[styles.jNow, { left: `${Math.min(0.72, Math.max(0.28, done)) * 100}%` }]}>
              <Text style={[styles.jWhen, { color: colors.ink }]}>Today</Text>
              <Text style={[styles.jAmt, { color: colors.ink }]}>{money(d.balance)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[styles.jWhen, { color: colors.good }]}>{m !== undefined ? monthLabel(m) : 'Paid off'}</Text>
              <Text style={[styles.jAmt, { color: colors.good }]}>$0 🎉</Text>
            </View>
          </View>
          {d.balance > 0.005 && (
            <View style={styles.whenBox}>
              <Text style={styles.whenText}>
                {isFinite(alone) ? (
                  <>
                    🗓 Paid off <Text style={{ fontWeight: '800', color: colors.ink }}>{monthLabel(alone)}</Text> paying {money(d.min)}/mo
                  </>
                ) : (
                  `⚠️ ${money(d.min)}/mo doesn’t cover the interest, so this would never be paid off`
                )}
              </Text>
              {isFinite(planned) && planned < alone && (
                <Text style={[styles.whenText, { color: colors.good, marginTop: 3 }]}>
                  🚀 <Text style={{ fontWeight: '800' }}>{monthLabel(planned)}</Text> with your plan ({durationLabel(alone - planned)} sooner)
                </Text>
              )}
            </View>
          )}
          {d.origAmount === undefined && (
            <Tap onPress={() => router.push({ pathname: '/debt-edit', params: { key: d.key } })} style={styles.addStart}>
              <Text style={styles.addStartText}>📍 Add when it started to count what you’ve already paid</Text>
            </Tap>
          )}
        </Card>

        <View style={styles.grid}>
          {[
            ['APR', `${d.apr}%${d.aprEstimated ? '*' : ''}`],
            [d.kind === 'Credit card' ? 'Minimum' : 'Payment', `${money(d.min)}${d.minEstimated ? '*' : ''}`],
            ['Interest this month', `~${money((d.balance * d.apr) / 1200)}`],
            ['Due', due ? due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Not set'],
          ].map(([l, v]) => (
            <View key={l} style={styles.stat}>
              <Text style={styles.statLabel}>{l}</Text>
              <Text style={styles.statVal}>{v}</Text>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Tap onPress={() => router.push({ pathname: '/transfer', params: { kind: d.kind === 'Credit card' ? 'card' : 'loan', to: d.key } })} style={[styles.btn, { backgroundColor: colors.brand }]}>
            <Text style={[styles.btnText, { color: '#fff' }]}>Pay</Text>
          </Tap>
          <Tap onPress={() => router.push({ pathname: '/debt-edit', params: { key: d.key } })} style={styles.btn}>
            <Text style={styles.btnText}>{d.aprEstimated || d.minEstimated ? 'Add APR & minimum' : 'Edit details'}</Text>
          </Tap>
        </View>

        <Text style={styles.section}>Automatic payment</Text>
        {autopay ? (
          <Card style={{ paddingVertical: 2 }}>
            <RecurringRow r={autopay} first />
          </Card>
        ) : (
          <Tap onPress={() => router.push({ pathname: '/debt-autopay', params: { key: d.key } })} style={styles.autoBtn}>
            <Text style={{ fontSize: 22 }}>🔁</Text>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.autoTitle}>Set up automatic payment</Text>
              <Text style={styles.small}>Pays {d.name} every month from your bank account</Text>
            </View>
            <Icon name="chevron" size={16} color={colors.brand} />
          </Tap>
        )}

        <Text style={styles.section}>Budget category</Text>
        <Card>
          <Text style={styles.body}>
            {linked ? (
              <>
                When you log a transaction in <Text style={{ fontWeight: '800' }}>{linked.emoji} {linked.name}</Text>, it pays down {d.name} right away. The month’s interest comes out first.
                {sharing.length > 0 && ` This category also pays ${sharing.join(', ')}, so you’ll pick which one when you log it.`}
              </>
            ) : (
              `Pick the budget category you log ${d.name} payments under. Each transaction in it will pay down this debt right away, after the month’s interest.`
            )}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 }}>
            {choices.map((c) => (
              <Chip
                key={c.id}
                label={`${c.emoji} ${c.name}`}
                active={catDebtKeys(c).includes(d.key)}
                onPress={() => {
                  tap();
                  link(catDebtKeys(c).includes(d.key) ? undefined : c.id, d.key);
                }}
                color={colors.brand}
              />
            ))}
          </View>
          {!linked && (
            <Tap onPress={newCategory} style={styles.newCat}>
              <Text style={styles.newCatText}>＋ Create “{d.name} payment” category</Text>
            </Tap>
          )}
        </Card>

        <Text style={styles.section}>Payments</Text>
        {payments.length ? (
          <Card style={{ paddingVertical: 4 }}>
            {payments.map((p, i) => (
              <View key={p.id} style={[styles.payRow, i > 0 && styles.divider]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payTitle} numberOfLines={1}>
                    {p.how}
                  </Text>
                  <Text style={styles.small}>
                    {dayLabel(p.date)}
                    {p.principal < p.amount ? ` · ${money(p.principal, { cents: true })} to balance, ${money(p.amount - p.principal, { cents: true })} interest` : ''}
                  </Text>
                </View>
                <Text style={styles.payAmt}>{money(p.amount, { cents: true })}</Text>
              </View>
            ))}
          </Card>
        ) : (
          <Text style={[styles.small, { marginLeft: 4 }]}>No payments yet.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.sub },
  big: { fontSize: 36, fontWeight: '800', color: colors.ink, letterSpacing: -1.2, marginTop: 2 },
  bar: { height: 10, borderRadius: 5, backgroundColor: colors.track, overflow: 'hidden', marginTop: 14 },
  fill: { height: 10, borderRadius: 5 },
  paidLine: { fontSize: 14, fontWeight: '700', color: colors.good, marginTop: 4 },
  journey: { height: 22, marginTop: 20, marginHorizontal: 9, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: colors.track },
  trackFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3 },
  dot: { position: 'absolute', width: 16, height: 16, borderRadius: 8, marginLeft: -8, borderWidth: 3, borderColor: colors.card },
  dotNow: { width: 22, height: 22, borderRadius: 11, marginLeft: -11, backgroundColor: colors.card, borderWidth: 5 },
  jLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, minHeight: 36 },
  jNow: { position: 'absolute', alignItems: 'center', width: 90, marginLeft: -45 },
  jWhen: { fontSize: 12, fontWeight: '700', color: colors.sub },
  jAmt: { fontSize: 13, fontWeight: '800', color: colors.sub, marginTop: 1 },
  whenBox: { backgroundColor: colors.bg, borderRadius: 12, padding: 12, marginTop: 14 },
  whenText: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  addStart: { marginTop: 14, backgroundColor: tc('#ECEAFE'), borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  addStartText: { fontSize: 13, fontWeight: '700', color: colors.brand, textAlign: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  small: { fontSize: 13, color: colors.sub, marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  stat: { width: '48.5%', backgroundColor: colors.card, borderRadius: 16, padding: 14 },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  statVal: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 4 },
  btn: { flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  section: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 26, marginBottom: 12, letterSpacing: -0.3 },
  body: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  autoBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: tc('#ECEAFE'), borderRadius: 18, padding: 16 },
  autoTitle: { fontSize: 16, fontWeight: '700', color: colors.brand },
  newCat: { marginTop: 6, paddingVertical: 10, alignItems: 'center', borderRadius: 12, backgroundColor: tc('#ECEAFE') },
  newCatText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  payRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  payTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  payAmt: { fontSize: 15, fontWeight: '700', color: colors.ink, marginLeft: 10 },
});

export default withPro(DebtDetail, 'debt', { modal: true });
