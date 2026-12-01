import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DebtTimeline } from '../../components/DebtTimeline';
import { Icon } from '../../components/Icon';
import { Slider } from '../../components/Slider';
import { Card, SectionTitle, Tap, tap } from '../../components/ui';
import { Debt, durationLabel, getDebts, monthLabel, nextDue, simulate } from '../../lib/debt';
import { fromISO, money, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';

const HERO = [colors.heroA, '#7B3FD9', '#D9649A'] as const;

export default function DebtTab() {
  const insets = useSafeAreaInsets();
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const plan = useStore((s) => s.debtPlan);
  const setPlan = useStore((s) => s.setDebtPlan);

  const all = useMemo(() => getDebts(accounts, items, txns, transfers), [accounts, items, txns, transfers]);
  const debts = all.filter((d) => d.balance > 0.005);
  const total = debts.reduce((a, d) => a + d.balance, 0);

  // Remember each debt's balance the first time we see it, to measure progress from.
  useEffect(() => {
    const add: Record<string, number> = {};
    for (const d of debts) if (plan.start[d.key] === undefined) add[d.key] = d.balance;
    if (Object.keys(add).length || !plan.startedAt) setPlan({ start: { ...plan.start, ...add }, startedAt: plan.startedAt ?? toISO(new Date()) });
  }, [debts.map((d) => d.key).join(), plan.startedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const snow = useMemo(() => simulate(debts, 'snowball', plan.extra), [debts, plan.extra]);
  const aval = useMemo(() => simulate(debts, 'avalanche', plan.extra), [debts, plan.extra]);
  const chosen = plan.strategy === 'snowball' ? snow : aval;
  const baseline = useMemo(() => simulate(debts, plan.strategy, 0), [debts, plan.strategy]);
  const sooner = isFinite(baseline.months) && isFinite(chosen.months) ? baseline.months - chosen.months : 0;
  const saved = isFinite(baseline.months) && isFinite(chosen.months) ? baseline.interest - chosen.interest : 0;
  const minimums = debts.reduce((a, d) => a + d.min, 0);

  // Progress since the tracker started.
  const startTotal = all.reduce((a, d) => a + (plan.start[d.key] ?? d.balance), 0);
  const paidDown = Math.max(0, startTotal - total);
  const pct = startTotal > 0 ? paidDown / startTotal : 0;
  const paidSince = transfers.filter((t) => t.kind !== 'move' && (!plan.startedAt || t.date >= plan.startedAt)).reduce((a, t) => a + t.amount, 0);
  const since = plan.startedAt ? fromISO(plan.startedAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '';

  // Paid off: had a balance when tracking started, now at $0.
  const paidOff = all.filter((d) => d.balance <= 0.005 && (plan.start[d.key] ?? 0) > 0);
  const toCelebrate = paidOff.filter((d) => !plan.celebrated.includes(d.key));
  const needsInfo = debts.filter((d) => d.aprEstimated || d.minEstimated);

  // Where the extra money goes this month.
  const focus = [...debts].sort((a, b) =>
    plan.strategy === 'snowball' ? a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance,
  )[0];
  const firstWin = (p: typeof snow) => Math.min(...Object.values(p.payoffMonth).filter((m) => m > 0), Infinity);
  const cheaper = aval.interest < snow.interest - 1 ? 'avalanche' : snow.interest < aval.interest - 1 ? 'snowball' : undefined;

  function debtCard(d: Debt) {
    const start = plan.start[d.key] ?? d.balance;
    const done = start > 0 ? Math.max(0, Math.min(1, (start - d.balance) / start)) : 0;
    const monthInterest = (d.balance * d.apr) / 1200;
    const due = d.dueDay ? nextDue(d.dueDay) : undefined;
    const payMonth = chosen.payoffMonth[d.key];
    return (
      <Card key={d.key} style={styles.debtCard}>
        <View style={styles.debtTop}>
          <View style={[styles.debtIcon, { backgroundColor: `${d.color}1F` }]}>
            <Text style={{ fontSize: 20 }}>{d.emoji}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.debtName} numberOfLines={1}>
                {d.name}
              </Text>
              {focus?.key === d.key && debts.length > 1 && (
                <View style={styles.focus}>
                  <Text style={styles.focusText}>🎯 Focus</Text>
                </View>
              )}
            </View>
            <Text style={styles.debtKind}>
              {d.kind} · {d.apr}% APR{d.aprEstimated ? '*' : ''}
            </Text>
          </View>
          <Text style={styles.debtBal}>{money(d.balance)}</Text>
        </View>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${done * 100}%`, backgroundColor: d.color }]} />
        </View>
        <View style={styles.debtStats}>
          <Text style={styles.stat}>
            {done > 0 ? `${Math.round(done * 100)}% paid off` : `Started at ${money(start)}`}
          </Text>
          <Text style={styles.stat}>{payMonth ? `Gone ${monthLabel(payMonth)}` : chosen.never ? 'Not on track' : ''}</Text>
        </View>
        <View style={styles.chips}>
          <Text style={styles.chip}>
            Min {money(d.min)}
            {d.minEstimated ? '*' : ''}/mo
          </Text>
          <Text style={styles.chip}>~{money(monthInterest)} interest/mo</Text>
          {due && <Text style={styles.chip}>Due {due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>}
        </View>
        <View style={styles.btnRow}>
          <Tap
            onPress={() => router.push({ pathname: '/transfer', params: { kind: d.kind === 'Credit card' ? 'card' : 'loan', to: d.key } })}
            style={[styles.btn, { backgroundColor: colors.brand }]}
          >
            <Text style={[styles.btnText, { color: '#fff' }]}>Pay</Text>
          </Tap>
          <Tap onPress={() => router.push({ pathname: '/debt-edit', params: { key: d.key } })} style={styles.btn}>
            <Text style={styles.btnText}>{d.aprEstimated || d.minEstimated ? 'Add APR & minimum' : 'Edit details'}</Text>
          </Tap>
        </View>
      </Card>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={HERO} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 18 }]}>
        <View style={styles.blob} />
        <Text style={styles.heroLabel}>Total debt</Text>
        <Text style={styles.heroBig} adjustsFontSizeToFit numberOfLines={1}>
          {money(total)}
        </Text>
        {debts.length > 0 ? (
          <View style={styles.freePill}>
            <Text style={styles.freeText}>
              {chosen.never ? '⚠️ Payments don’t cover the interest yet' : `🏁 Debt-free by ${monthLabel(chosen.months)} · ${durationLabel(chosen.months)}`}
            </Text>
          </View>
        ) : (
          <Text style={styles.heroSub}>{paidOff.length ? 'You’re debt-free! 🎉' : 'Add a card or loan to start your plan'}</Text>
        )}
        {startTotal > 0 && (
          <View style={styles.progressBox}>
            <View style={styles.progressTop}>
              <Text style={styles.progressText}>{Math.round(pct * 100)}% paid off</Text>
              <Text style={styles.progressSub}>since {since}</Text>
            </View>
            <View style={styles.heroBar}>
              <View style={[styles.heroBarFill, { width: `${Math.max(pct * 100, pct > 0 ? 3 : 0)}%` }]} />
            </View>
            <Text style={styles.progressSub}>
              {money(paidDown)} knocked off{paidSince > 0 ? ` · ${money(paidSince)} in payments` : ''}
            </Text>
          </View>
        )}
      </LinearGradient>

      <View style={styles.body}>
        {toCelebrate.map((d) => (
          <Card key={d.key} style={styles.party}>
            <Text style={{ fontSize: 40, textAlign: 'center' }}>🎉</Text>
            <Text style={styles.partyTitle}>You paid off {d.name}!</Text>
            <Text style={styles.partySub}>
              That’s {money(plan.start[d.key] ?? 0)} gone for good.
              {debts.length ? ` Its ${money(d.min)} payment now rolls into ${focus?.name ?? 'your next debt'}.` : ' You’re officially debt-free.'}
            </Text>
            <Tap
              onPress={() => {
                tap('success');
                setPlan({ celebrated: [...plan.celebrated, d.key] });
              }}
              style={styles.partyBtn}
            >
              <Text style={styles.partyBtnText}>Woohoo! 🙌</Text>
            </Tap>
          </Card>
        ))}

        {debts.length === 0 && (
          <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
            <Text style={{ fontSize: 40 }}>{paidOff.length ? '🏆' : '🧾'}</Text>
            <Text style={[styles.debtName, { marginTop: 8, fontSize: 18 }]}>{paidOff.length ? 'Nothing owed' : 'No debts yet'}</Text>
            <Text style={[styles.muted, { textAlign: 'center', marginTop: 6, paddingHorizontal: 12 }]}>
              Add a credit card balance under ⚙︎ → Accounts, or a loan on the Worth tab (“I owe it”). Your payoff plan appears here.
            </Text>
            <Tap onPress={() => router.push({ pathname: '/asset', params: { debt: '1' } })} style={[styles.btn, { backgroundColor: colors.brand, marginTop: 16, alignSelf: 'stretch' }]}>
              <Text style={[styles.btnText, { color: '#fff' }]}>＋ Add a debt</Text>
            </Tap>
          </Card>
        )}

        {needsInfo.length > 0 && (
          <Card style={[styles.nudge, { marginTop: toCelebrate.length ? 14 : 0 }]}>
            <Text style={styles.nudgeTitle}>✏️ Make your plan exact</Text>
            <Text style={styles.muted}>
              Add the interest rate and minimum for {needsInfo.length === 1 ? needsInfo[0].name : `${needsInfo.length} debts`}. Until then we estimate (*), using 24% APR for cards.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
              {needsInfo.map((d) => (
                <Tap key={d.key} onPress={() => router.push({ pathname: '/debt-edit', params: { key: d.key } })} style={styles.nudgeChip}>
                  <Text style={styles.nudgeChipText}>
                    {d.emoji} {d.name}
                  </Text>
                </Tap>
              ))}
            </View>
          </Card>
        )}

        {debts.length > 0 && (
          <>
            <SectionTitle>Your plan</SectionTitle>
            <View style={styles.planRow}>
              {(
                [
                  ['snowball', '❄️', 'Snowball', 'Smallest balance first. Quick wins keep you going.', snow],
                  ['avalanche', '⛰️', 'Avalanche', 'Highest interest first. Pays the least interest.', aval],
                ] as const
              ).map(([k, e, name, blurb, p]) => {
                const on = plan.strategy === k;
                const win = firstWin(p);
                return (
                  <Tap key={k} onPress={() => (tap(), setPlan({ strategy: k }))} style={[styles.planTile, on && styles.planOn]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 22 }}>{e}</Text>
                      <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
                    </View>
                    <Text style={styles.planName}>{name}</Text>
                    <Text style={styles.planBlurb}>{blurb}</Text>
                    <Text style={styles.planLabel}>Debt-free</Text>
                    <Text style={styles.planVal}>{p.never ? 'Not yet' : monthLabel(p.months)}</Text>
                    <Text style={styles.planLabel}>Interest</Text>
                    <Text style={styles.planVal}>{p.never ? '—' : money(p.interest)}</Text>
                    {cheaper === k && <Text style={styles.tag}>Saves {money(Math.abs(snow.interest - aval.interest))}</Text>}
                    {k === 'snowball' && isFinite(win) && win < firstWin(aval) && <Text style={[styles.tag, styles.tagBlue]}>First win in {win} mo</Text>}
                  </Tap>
                );
              })}
            </View>

            <SectionTitle>Pay a little extra?</SectionTitle>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <Text style={styles.extraBig}>+{money(plan.extra)}/mo</Text>
                <Text style={styles.muted}>on top of {money(minimums)} minimums</Text>
              </View>
              <Slider value={plan.extra} max={1000} step={25} onChange={(v) => setPlan({ extra: v })} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 }}>
                {[0, 50, 100, 250, 500].map((v) => (
                  <Tap key={v} onPress={() => setPlan({ extra: v })} style={[styles.quick, plan.extra === v && styles.quickOn]}>
                    <Text style={[styles.quickText, plan.extra === v && { color: colors.good }]}>{v ? `+$${v}` : '$0'}</Text>
                  </Tap>
                ))}
              </View>
              <View style={styles.result}>
                {plan.extra === 0 ? (
                  <Text style={styles.resultText}>Slide to see how a little extra each month gets you debt-free sooner.</Text>
                ) : sooner > 0 || saved > 1 ? (
                  <Text style={styles.resultText}>
                    🚀 Debt-free <Text style={styles.resultBold}>{durationLabel(sooner)} sooner</Text> and{' '}
                    <Text style={styles.resultBold}>{money(saved)} less interest</Text>
                    {focus ? `. The extra goes to ${focus.name} first.` : '.'}
                  </Text>
                ) : (
                  <Text style={styles.resultText}>That gets you there about the same time. Try a bit more.</Text>
                )}
              </View>
            </Card>

            {!chosen.never && (
              <>
                <SectionTitle>Payoff timeline</SectionTitle>
                <Card>
                  <DebtTimeline debts={debts} plan={chosen} />
                  <View style={{ marginTop: 14 }}>
                    {chosen.order.map((k, i) => {
                      const d = debts.find((x) => x.key === k);
                      if (!d) return null;
                      const m = chosen.payoffMonth[k];
                      return (
                        <View key={k} style={[styles.orderRow, i > 0 && styles.divider]}>
                          <View style={[styles.orderNum, { backgroundColor: d.color }]}>
                            <Text style={styles.orderNumText}>{i + 1}</Text>
                          </View>
                          <Text style={styles.orderName} numberOfLines={1}>
                            {d.name}
                          </Text>
                          <Text style={styles.orderWhen}>
                            {monthLabel(m)} · <Text style={{ color: colors.sub, fontWeight: '600' }}>{durationLabel(m)}</Text>
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              </>
            )}

            <SectionTitle
              right={
                <Tap onPress={() => router.push({ pathname: '/asset', params: { debt: '1' } })}>
                  <Text style={styles.link}>＋ Add</Text>
                </Tap>
              }
            >
              Your debts
            </SectionTitle>
            {[...debts].sort((a, b) => (chosen.payoffMonth[a.key] ?? 9999) - (chosen.payoffMonth[b.key] ?? 9999)).map(debtCard)}
          </>
        )}

        {paidOff.length > 0 && (
          <>
            <SectionTitle>Paid off 🏆</SectionTitle>
            <Card style={{ paddingVertical: 4 }}>
              {paidOff.map((d, i) => (
                <View key={d.key} style={[styles.orderRow, i > 0 && styles.divider]}>
                  <Text style={{ fontSize: 20, width: 30 }}>✅</Text>
                  <Text style={[styles.orderName, { textDecorationLine: 'line-through', color: colors.sub }]} numberOfLines={1}>
                    {d.name}
                  </Text>
                  <Text style={[styles.orderWhen, { color: colors.good }]}>{money(plan.start[d.key] ?? 0)} gone</Text>
                </View>
              ))}
            </Card>
          </>
        )}

        {debts.length > 0 && (
          <Text style={styles.foot}>
            Estimates assume your balances don’t grow from new spending and rates stay the same. * means an estimate; tap “Add APR & minimum” to make it exact.
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 22, paddingBottom: 30, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' },
  blob: { position: 'absolute', width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(255,255,255,0.08)', top: -100, right: -90 },
  heroLabel: { color: 'rgba(255,255,255,0.82)', fontSize: 15, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 48, fontWeight: '800', letterSpacing: -1.5, marginTop: 2 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600', marginTop: 4 },
  freePill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 6 },
  freeText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  progressBox: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 18, padding: 14, marginTop: 18 },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  progressText: { color: '#fff', fontSize: 18, fontWeight: '800' },
  progressSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  heroBar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginVertical: 8 },
  heroBarFill: { height: 10, borderRadius: 5, backgroundColor: '#7CF0B4' },
  body: { paddingHorizontal: 20, marginTop: -16 },
  muted: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  party: { backgroundColor: '#FFF8E6', marginBottom: 14, alignItems: 'center' },
  partyTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 6, textAlign: 'center' },
  partySub: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  partyBtn: { marginTop: 14, backgroundColor: colors.good, borderRadius: 14, paddingHorizontal: 22, height: 44, alignItems: 'center', justifyContent: 'center' },
  partyBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  nudge: { backgroundColor: colors.warnBg },
  nudgeTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 4 },
  nudgeChip: { backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, marginBottom: 6 },
  nudgeChipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  planRow: { flexDirection: 'row', gap: 10 },
  planTile: { flex: 1, backgroundColor: colors.card, borderRadius: 20, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  planOn: { borderColor: colors.brand },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },
  planName: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 8 },
  planBlurb: { fontSize: 12, color: colors.sub, marginTop: 3, lineHeight: 16, minHeight: 48 },
  planLabel: { fontSize: 11, fontWeight: '700', color: colors.faint, marginTop: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  planVal: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 1 },
  tag: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: colors.goodBg, color: colors.good, fontSize: 12, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, overflow: 'hidden' },
  tagBlue: { backgroundColor: '#E1F3FC', color: '#0284C7' },
  extraBig: { fontSize: 26, fontWeight: '800', color: colors.good, letterSpacing: -0.6 },
  quick: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.track },
  quickOn: { backgroundColor: colors.goodBg },
  quickText: { fontSize: 13, fontWeight: '700', color: colors.sub },
  result: { backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginTop: 14 },
  resultText: { fontSize: 14, color: colors.ink, lineHeight: 20 },
  resultBold: { fontWeight: '800', color: colors.good },
  orderRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  orderNum: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  orderNumText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  orderName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  orderWhen: { fontSize: 13, fontWeight: '800', color: colors.ink },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  debtCard: { marginBottom: 12 },
  debtTop: { flexDirection: 'row', alignItems: 'center' },
  debtIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  debtName: { fontSize: 16, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  debtKind: { fontSize: 13, color: colors.sub, marginTop: 2 },
  debtBal: { fontSize: 20, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  focus: { backgroundColor: '#FFF1E6', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  focusText: { fontSize: 11, fontWeight: '800', color: '#C2410C' },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 14 },
  barFill: { height: 8, borderRadius: 4 },
  debtStats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  stat: { fontSize: 12, fontWeight: '700', color: colors.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { fontSize: 12, fontWeight: '700', color: colors.sub, backgroundColor: colors.bg, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, overflow: 'hidden' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  btn: { flex: 1, height: 42, borderRadius: 12, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  foot: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 18, lineHeight: 17, paddingHorizontal: 8 },
});
