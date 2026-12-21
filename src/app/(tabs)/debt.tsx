import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { router } from 'expo-router';
import React, { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Card, Tap, tap } from '../../components/ui';
import { durationLabel, getDebts, monthLabel, simulate, startAmount, timeline, ymLabel } from '../../lib/debt';
import { fromISO, money, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { colors, tc } from '../../lib/theme';
import { withPro } from '../../components/ProLock';

/** Simple and clean: what you owe, when you'll be free, and each debt with its own progress bar. */
function DebtTab() {
  useFirstVisitGuide('debt');
  const insets = useSafeAreaInsets();
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const plan = useStore((s) => s.debtPlan);
  const setPlan = useStore((s) => s.setDebtPlan);
  const recurring = useStore((s) => s.recurring);

  const all = useMemo(() => getDebts(accounts, items, txns, transfers), [accounts, items, txns, transfers]);
  const debts = all.filter((d) => d.balance > 0.005);
  const total = debts.reduce((a, d) => a + d.balance, 0);

  // Remember each debt's balance the first time we see it, to measure progress from.
  useEffect(() => {
    const add: Record<string, number> = {};
    for (const d of debts) if (plan.start[d.key] === undefined) add[d.key] = d.balance;
    if (Object.keys(add).length || !plan.startedAt) setPlan({ start: { ...plan.start, ...add }, startedAt: plan.startedAt ?? toISO(new Date()) });
  }, [debts.map((d) => d.key).join(), plan.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo(() => simulate(debts, plan.strategy, plan.extra), [debts, plan.strategy, plan.extra]);
  const tl = useMemo(() => timeline(debts, result, txns, transfers), [debts, result, txns, transfers]);
  const startTotal = all.reduce((a, d) => a + startAmount(d, plan.start), 0);
  const paidDown = Math.max(0, startTotal - total);
  const pct = startTotal > 0 ? paidDown / startTotal : 0;
  // Measured from the earliest start date you entered, else from when the app started tracking.
  const earliest = all.map((d) => d.origDate).filter(Boolean).sort()[0];
  const since = earliest ? ymLabel(earliest) : plan.startedAt ? fromISO(plan.startedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';
  const missingStart = debts.filter((d) => d.origAmount === undefined);

  const paidOff = all.filter((d) => d.balance <= 0.005 && startAmount(d, plan.start) > 0);
  const toCelebrate = paidOff.filter((d) => !plan.celebrated.includes(d.key));
  const needsInfo = debts.filter((d) => d.aprEstimated || d.minEstimated);
  const focus = [...debts].sort((a, b) =>
    plan.strategy === 'snowball' ? a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance,
  )[0];
  const ordered = [...debts].sort((a, b) => (tl.planned[a.key] ?? 9999) - (tl.planned[b.key] ?? 9999) || (tl.alone[a.key] ?? 9999) - (tl.alone[b.key] ?? 9999));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 50 }} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <Text style={styles.h1}>Debt</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <GuideButton id="debt" />
          <Tap nativeID="g-debt-add" onPress={() => router.push({ pathname: '/asset', params: { debt: '1' } })} style={styles.addBtn} accessibilityLabel="Add a debt">
            <Text style={styles.addText}>＋ Add</Text>
          </Tap>
        </View>
      </View>

      {/* Summary */}
      <View nativeID="g-debt-summary">
      <Card style={{ marginTop: 14 }}>
        <Text style={styles.label}>You owe</Text>
        <Text style={styles.big} adjustsFontSizeToFit numberOfLines={1}>
          {money(total)}
        </Text>
        {debts.length > 0 ? (
          <Text style={[styles.free, result.never && { color: colors.bad }]}>
            {!isFinite(tl.freeIn) ? 'Payments don’t cover the interest yet' : `🏁 Debt-free ${monthLabel(tl.freeIn)} · ${durationLabel(tl.freeIn)}`}
          </Text>
        ) : (
          <Text style={styles.free}>{paidOff.length ? '🎉 You’re debt-free!' : 'Add a card or loan to get your payoff plan.'}</Text>
        )}
        {startTotal > 0 && (
          <>
            <View style={styles.bigBar}>
              <View style={[styles.bigFill, { width: `${Math.max(pct * 100, pct > 0 ? 2 : 0)}%` }]} />
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.small}>
                <Text style={{ color: colors.ink, fontWeight: '800' }}>{Math.round(pct * 100)}% paid off</Text> since {since}
              </Text>
              {paidDown > 0 && <Text style={styles.small}>{money(paidDown)} down</Text>}
            </View>
          </>
        )}
      </Card>
      </View>
      {toCelebrate.map((d) => (
        <Tap key={d.key} onPress={() => (tap('success'), setPlan({ celebrated: [...plan.celebrated, d.key] }))} style={styles.party}>
          <Text style={{ fontSize: 26 }}>🎉</Text>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.partyTitle}>{d.name} is paid off!</Text>
            <Text style={styles.small}>{money(startAmount(d, plan.start))} gone for good. Tap to celebrate.</Text>
          </View>
        </Tap>
      ))}

      {needsInfo.length > 0 && (
        <Tap nativeID="g-debt-nudge" onPress={() => router.push({ pathname: '/debt-detail', params: { key: needsInfo[0].key } })} style={styles.nudge}>
          <Text style={{ fontSize: 18 }}>✏️</Text>
          <Text style={styles.nudgeText}>
            Add the APR & minimum for <Text style={{ fontWeight: '800' }}>{needsInfo.length === 1 ? needsInfo[0].name : `${needsInfo.length} debts`}</Text> to make your plan exact
          </Text>
          <Icon name="chevron" size={16} color={colors.warn} />
        </Tap>
      )}

      {missingStart.length > 0 && needsInfo.length === 0 && (
        <Tap onPress={() => router.push({ pathname: '/debt-edit', params: { key: missingStart[0].key } })} style={[styles.nudge, { backgroundColor: tc('#ECEAFE') }]}>
          <Text style={{ fontSize: 18 }}>📍</Text>
          <Text style={styles.nudgeText}>
            Add when <Text style={{ fontWeight: '800' }}>{missingStart.length === 1 ? missingStart[0].name : `${missingStart.length} debts`}</Text> started to see everything you’ve paid off so far
          </Text>
          <Icon name="chevron" size={16} color={colors.brand} />
        </Tap>
      )}

      {/* Debts, in payoff order */}
      {debts.length > 0 && (
        <>
          <View nativeID="g-debt-list">
          <Text style={styles.section}>Your debts</Text>
          <Card style={{ paddingVertical: 4 }}>
            {ordered.map((d, i) => {
              const start = startAmount(d, plan.start);
              const done = start > 0 ? Math.max(0, Math.min(1, (start - d.balance) / start)) : 0;
              const m = tl.alone[d.key]; // paying just its own payment
              const p = tl.planned[d.key]; // with the plan
              return (
                <Tap key={d.key} onPress={() => router.push({ pathname: '/debt-detail', params: { key: d.key } })} style={[styles.debt, i > 0 && styles.divider]}>
                  <View style={styles.rowBetween}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}>
                      <Text style={{ fontSize: 22 }}>{d.emoji}</Text>
                      <Text style={styles.name} numberOfLines={1}>
                        {d.name}
                      </Text>

                    </View>
                    <Text style={styles.bal}>{money(d.balance)}</Text>
                  </View>
                  <View style={styles.barRow}>
                    <View style={styles.bar}>
                      <View style={[styles.fill, { width: `${Math.max(done * 100, done > 0 ? 3 : 0)}%`, backgroundColor: d.color }]} />
                    </View>
                    <Text style={styles.pct}>{Math.round(done * 100)}%</Text>
                    {focus?.key === d.key && debts.length > 1 && <Text style={styles.focus}>🎯 Focus</Text>}
                    {recurring.some((r) => r.payDebt === d.key && !r.paused) && <Text style={styles.auto}>🔁 Auto</Text>}
                    <Text style={styles.gone}>{isFinite(m) ? `gone ${monthLabel(m)}` : 'payment too low'}</Text>
                  </View>
                  {isFinite(p) && p < m && <Text style={styles.withPlan}>{monthLabel(p)} with your plan</Text>}
                </Tap>
              );
            })}
          </Card>
          </View>
          <Tap nativeID="g-debt-plan" onPress={() => router.push('/debt-plan')} style={styles.planRow}>
            <Text style={{ fontSize: 22 }}>{plan.strategy === 'snowball' ? '❄️' : '⛰️'}</Text>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.name}>
                Plan: {plan.strategy === 'snowball' ? 'Snowball' : 'Avalanche'} · +{money(plan.extra)}/mo
              </Text>
              <Text style={styles.small}>Compare strategies or see what paying extra does</Text>
            </View>
            <Icon name="chevron" size={16} color={colors.faint} />
          </Tap>
        </>
      )}

      {debts.length === 0 && !paidOff.length && (
        <Tap nativeID="g-debt-empty" onPress={() => router.push({ pathname: '/asset', params: { debt: '1' } })} style={[styles.planRow, { justifyContent: 'center' }]}>
          <Text style={[styles.name, { color: colors.brand }]}>＋ Add a loan or card balance</Text>
        </Tap>
      )}

      {paidOff.length > 0 && (
        <>
          <Text style={styles.section}>Paid off</Text>
          <Card style={{ paddingVertical: 4 }}>
            {paidOff.map((d, i) => (
              <View key={d.key} style={[styles.rowBetween, styles.paidRow, i > 0 && styles.divider]}>
                <Text style={[styles.name, { color: colors.sub }]} numberOfLines={1}>
                  ✅ {d.name}
                </Text>
                <Text style={[styles.small, { color: colors.good, fontWeight: '800' }]}>{money(startAmount(d, plan.start))} gone</Text>
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -1 },
  addBtn: { backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, height: 36, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  label: { fontSize: 14, fontWeight: '600', color: colors.sub },
  big: { fontSize: 42, fontWeight: '800', color: colors.ink, letterSpacing: -1.4, marginTop: 2 },
  free: { fontSize: 15, fontWeight: '700', color: colors.good, marginTop: 2 },
  bigBar: { height: 12, borderRadius: 6, backgroundColor: colors.track, overflow: 'hidden', marginTop: 16 },
  bigFill: { height: 12, borderRadius: 6, backgroundColor: colors.good },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  small: { fontSize: 13, color: colors.sub, marginTop: 6 },
  section: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 26, marginBottom: 12, letterSpacing: -0.3 },
  debt: { paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  bal: { fontSize: 17, fontWeight: '800', color: colors.ink, marginLeft: 10 },
  focus: { fontSize: 11, fontWeight: '800', color: tc('#C2410C'), backgroundColor: tc('#FFF1E6'), paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  auto: { fontSize: 11, fontWeight: '800', color: colors.brand, backgroundColor: tc('#ECEAFE'), paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  withPlan: { fontSize: 12, fontWeight: '700', color: colors.good, textAlign: 'right', marginTop: 3 },
  pct: { fontSize: 12, fontWeight: '800', color: colors.ink },
  gone: { fontSize: 12, fontWeight: '700', color: colors.sub, textAlign: 'right' },
  planRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 20, padding: 16, marginTop: 12 },
  party: { flexDirection: 'row', alignItems: 'center', backgroundColor: tc('#FFF8E6'), borderRadius: 20, padding: 14, marginTop: 12 },
  partyTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warnBg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12 },
  nudgeText: { flex: 1, fontSize: 14, color: colors.ink, lineHeight: 19 },
  paidRow: { paddingVertical: 12 },
});

export default withPro(DebtTab, 'debt');
