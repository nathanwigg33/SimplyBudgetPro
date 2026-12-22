import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Slider } from '../components/Slider';
import { Card, Tap, tap } from '../components/ui';
import { durationLabel, getDebts, monthLabel, simulate, timeline } from '../lib/debt';
import { money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { withPro } from '../components/ProLock';

/** Choose Snowball or Avalanche and see what paying a bit extra does. */
function DebtPlanScreen() {
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const plan = useStore((s) => s.debtPlan);
  const setPlan = useStore((s) => s.setDebtPlan);

  const recurring = useStore((s) => s.recurring);
  const debts = useMemo(() => getDebts(accounts, items, txns, transfers, recurring).filter((d) => d.balance > 0.005), [accounts, items, txns, transfers, recurring]);
  const snow = useMemo(() => simulate(debts, 'snowball', plan.extra), [debts, plan.extra]);
  const aval = useMemo(() => simulate(debts, 'avalanche', plan.extra), [debts, plan.extra]);
  const chosen = plan.strategy === 'snowball' ? snow : aval;
  const tlSnow = useMemo(() => timeline(debts, snow, txns, transfers), [debts, snow, txns, transfers]);
  const tlAval = useMemo(() => timeline(debts, aval, txns, transfers), [debts, aval, txns, transfers]);
  const tl = plan.strategy === 'snowball' ? tlSnow : tlAval;
  const base = useMemo(() => simulate(debts, plan.strategy, 0), [debts, plan.strategy]);
  const sooner = isFinite(base.months) && isFinite(chosen.months) ? base.months - chosen.months : 0;
  const saved = isFinite(base.months) && isFinite(chosen.months) ? base.interest - chosen.interest : 0;
  const minimums = debts.reduce((a, d) => a + d.min, 0);
  const focus = [...debts].sort((a, b) =>
    plan.strategy === 'snowball' ? a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance,
  )[0];
  const diff = Math.abs(snow.interest - aval.interest);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Your payoff plan</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        <Text style={styles.section}>Which debt first?</Text>
        {(
          [
            ['avalanche', '⛰️', 'Avalanche', 'Highest interest first. You pay the least interest overall.', aval, tlAval],
            ['snowball', '❄️', 'Snowball', 'Smallest balance first. Quick wins keep you motivated.', snow, tlSnow],
          ] as const
        ).map(([k, e, name, blurb, p, t]) => {
          const on = plan.strategy === k;
          return (
            <Tap key={k} onPress={() => (tap(), setPlan({ strategy: k }))} style={[styles.option, on && styles.optionOn]}>
              <Text style={{ fontSize: 26 }}>{e}</Text>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.optName}>{name}</Text>
                <Text style={styles.optBlurb}>{blurb}</Text>
                <Text style={styles.optNums}>
                  {p.never ? 'Not on track yet' : `Debt-free ${monthLabel(t.freeIn)} · ${money(p.interest)} interest`}
                </Text>
              </View>
              <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.radioDot} />}</View>
            </Tap>
          );
        })}
        {diff >= 1 && !snow.never && !aval.never && (
          <Text style={styles.note}>
            {aval.interest < snow.interest ? `Avalanche saves ${money(diff)} in interest.` : `Snowball saves ${money(diff)} in interest.`}
          </Text>
        )}

        <Text style={styles.section}>Pay a little extra?</Text>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={styles.extraBig}>+{money(plan.extra)}/mo</Text>
            <Text style={styles.small}>on top of {money(minimums)} minimums</Text>
          </View>
          <Slider value={plan.extra} max={1000} step={25} onChange={(v) => setPlan({ extra: v })} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[0, 50, 100, 250, 500].map((v) => (
              <Tap key={v} onPress={() => setPlan({ extra: v })} style={[styles.quick, plan.extra === v && styles.quickOn]}>
                <Text style={[styles.quickText, plan.extra === v && { color: colors.good }]}>{v ? `+$${v}` : '$0'}</Text>
              </Tap>
            ))}
          </View>
          <Text style={styles.result}>
            {plan.extra === 0
              ? 'Slide to see how a little extra each month gets you there sooner.'
              : sooner > 0 || saved > 1
                ? `🚀 ${durationLabel(sooner)} sooner and ${money(saved)} less interest.${focus ? ` Put the extra toward ${focus.name}.` : ''}`
                : 'About the same finish line. Try a bit more.'}
          </Text>
        </Card>

        {!chosen.never && (
          <>
            <Text style={styles.section}>Countdown</Text>
            <Card style={{ paddingVertical: 4 }}>
              {chosen.order.map((k, i) => {
                const d = debts.find((x) => x.key === k);
                if (!d) return null;
                const mo = tl.planned[k];
                return (
                  <View key={k} style={[styles.countRow, i > 0 && styles.divider]}>
                    <View style={[styles.num, { backgroundColor: d.color }]}>
                      <Text style={styles.numText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.countName} numberOfLines={1}>
                      {d.emoji} {d.name}
                    </Text>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.countWhen}>{monthLabel(mo)}</Text>
                      <Text style={styles.small}>{durationLabel(mo)}</Text>
                    </View>
                  </View>
                );
              })}
            </Card>
          </>
        )}
        <Text style={styles.foot}>Assumes no new charges and rates stay the same.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  section: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 22, marginBottom: 12, letterSpacing: -0.3 },
  option: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 10, borderWidth: 2, borderColor: 'transparent' },
  optionOn: { borderColor: colors.brand },
  optName: { fontSize: 17, fontWeight: '800', color: colors.ink },
  optBlurb: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  optNums: { fontSize: 13, fontWeight: '700', color: colors.ink, marginTop: 6 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },
  note: { fontSize: 13, fontWeight: '700', color: colors.good, marginLeft: 4 },
  extraBig: { fontSize: 26, fontWeight: '800', color: colors.good, letterSpacing: -0.6 },
  small: { fontSize: 13, color: colors.sub },
  quick: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.track },
  quickOn: { backgroundColor: colors.goodBg },
  quickText: { fontSize: 13, fontWeight: '700', color: colors.sub },
  result: { fontSize: 14, color: colors.ink, lineHeight: 20, backgroundColor: colors.bg, borderRadius: 14, padding: 12, marginTop: 14, overflow: 'hidden' },
  countRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#fff', fontSize: 13, fontWeight: '800' },
  countName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  countWhen: { fontSize: 15, fontWeight: '800', color: colors.ink },
  foot: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 18 },
});

export default withPro(DebtPlanScreen, 'debt', { modal: true });
