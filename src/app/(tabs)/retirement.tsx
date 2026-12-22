import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Card, Tap } from '../../components/ui';
import { money, toISO } from '../../lib/format';
import { groupLabel, LimitGroup, limitFor, limitGroup } from '../../lib/limits';
import { itemValue, projectRetirement, retirementKinds } from '../../lib/networth';
import { matchThisYear, useStore } from '../../lib/store';
import { colors, tc } from '../../lib/theme';
import { Freq } from '../../lib/types';
import { withPro } from '../../components/ProLock';

const PER_MONTH: Record<Freq, number> = { monthly: 1, twiceMonthly: 2, biweekly: 26 / 12, weekly: 52 / 12, yearly: 1 / 12 };

/** A small number box that keeps exactly what's being typed ("6." on the way to 6.5) until you leave it. */
function PlanInput({ label, value, onValue, max }: { label: string; value: string; onValue: (t: string) => void; max: number }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <TextInput
      value={typed ?? value}
      onChangeText={(t) => {
        const c = t.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
        setTyped(c);
        onValue(c);
      }}
      onBlur={() => setTyped(null)}
      keyboardType="decimal-pad"
      placeholder="—"
      placeholderTextColor={colors.hint}
      maxLength={max}
      accessibilityLabel={label}
      style={styles.planInput}
    />
  );
}

/** Everything retirement: total, estimate, this year's contributions, IRS limits, and each account. */
function RetirementTab() {
  useFirstVisitGuide('retirement');
  const insets = useSafeAreaInsets();
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const recurring = useStore((s) => s.recurring);
  const plan = useStore((s) => s.retirement);
  const setPlan = useStore((s) => s.setRetirement);

  const year = new Date().getFullYear();
  const ystr = String(year);
  const accounts = useMemo(() => items.filter((i) => i.group === 'retirement'), [items]);
  const rows = accounts.map((a) => {
    const contrib = recurring.find((r) => r.contribTo === `item:${a.id}` && !r.paused);
    // Logged contributions this calendar year (yours, and the employer's match).
    const logged = txns.filter((t) => t.toItem === a.id && t.date.startsWith(ystr));
    const you = logged.reduce((s, t) => s + t.amount, 0);
    const employer = logged.reduce((s, t) => s + (t.match ?? 0), 0);
    const perMonthYou = contrib ? contrib.amount * PER_MONTH[contrib.freq] : (a.monthlyYou ?? 0);
    const perMonthMatch = contrib
      ? Math.min((contrib.match ?? 0) * PER_MONTH[contrib.freq], contrib.matchCapYear ? contrib.matchCapYear / 12 : Infinity)
      : (a.monthlyEmployer ?? 0);
    return { a, value: itemValue(a, transfers, txns), contrib, you, employer, perMonthYou, perMonthMatch, counted: !a.hideFromNetWorth };
  });
  const total = rows.filter((r) => r.counted).reduce((s, r) => s + r.value, 0);
  const monthlyIn = rows.reduce((s, r) => s + r.perMonthYou + r.perMonthMatch, 0);
  const proj = projectRetirement(total, monthlyIn, plan);
  const youYear = rows.reduce((s, r) => s + r.you, 0);
  const employerYear = rows.reduce((s, r) => s + r.employer, 0);

  // IRS limits, per shared group (HSA counts employer money too; 401(k) limit is just yours).
  const groups = (['workplace', 'ira', 'hsa'] as LimitGroup[])
    .map((g) => {
      const inGroup = rows.filter((r) => limitGroup(r.a.retirementKind) === g);
      if (!inGroup.length) return undefined;
      const used = inGroup.reduce((s, r) => s + r.you + (g === 'hsa' ? r.employer : 0), 0);
      const lim = limitFor(g, year, plan.age, plan.hsaFamily);
      return { g, used, ...lim };
    })
    .filter(Boolean) as { g: LimitGroup; used: number; amount: number; year: number }[];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
      <View style={styles.titleRow}>
        <Text style={styles.h1}>Retirement</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <GuideButton id="retirement" />
          <Tap nativeID="g-ret-add" onPress={() => router.push({ pathname: '/asset', params: { group: 'retirement' } })} style={styles.addBtn}>
            <Text style={styles.addText}>＋ Add</Text>
          </Tap>
        </View>
      </View>

      {accounts.length === 0 ? (
        <View nativeID="g-ret-empty">
        <Card style={{ alignItems: 'center', paddingVertical: 28, marginTop: 14 }}>
          <Text style={{ fontSize: 42 }}>🌴</Text>
          <Text style={[styles.name, { fontSize: 18, marginTop: 8 }]}>Start tracking retirement</Text>
          <Text style={[styles.small, { textAlign: 'center', paddingHorizontal: 12 }]}>
            Add your 401(k), IRA or HSA. Contributions can add themselves every payday, and it all counts toward net worth.
          </Text>
          <Tap onPress={() => router.push({ pathname: '/asset', params: { group: 'retirement' } })} style={[styles.btn, { marginTop: 16, alignSelf: 'stretch', backgroundColor: colors.brand }]}>
            <Text style={[styles.btnText, { color: '#fff' }]}>＋ Add a retirement account</Text>
          </Tap>
        </Card>
        </View>
      ) : (
        <>
          {/* Total + estimate */}
          <Card style={{ marginTop: 14 }}>
            <View nativeID="g-ret-total" style={{ alignSelf: 'flex-start' }}>
            <Text style={styles.label}>Saved for retirement</Text>
            <Text style={styles.big}>{money(total)}</Text>
            {monthlyIn > 0 && <Text style={styles.green}>+{money(monthlyIn)} going in each month</Text>}
            </View>
            <View nativeID="g-ret-plan" style={styles.planRow}>
              {(
                [
                  ['Your age', plan.age ? String(plan.age) : '', (t: string) => setPlan({ age: parseInt(t, 10) || undefined }), 2],
                  ['Retire at', String(plan.retireAge), (t: string) => setPlan({ retireAge: parseInt(t, 10) || 0 }), 2],
                  ['Growth %', String(plan.growth), (t: string) => setPlan({ growth: parseFloat(t) || 0 }), 4],
                ] as const
              ).map(([l, v, on, max]) => (
                <View key={l} style={styles.planField}>
                  <Text style={styles.planLabel}>{l}</Text>
                  <PlanInput label={l} value={v} onValue={on} max={max} />
                </View>
              ))}
            </View>
            {proj ? (
              <View nativeID="g-ret-proj" style={styles.proj}>
                <Text style={styles.projLabel}>At {plan.retireAge} you could have about</Text>
                <Text style={styles.projBig}>{money(Math.round(proj.total / 1000) * 1000)}</Text>
                <Text style={styles.projSub}>
                  Keeping up {money(monthlyIn)}/mo for {proj.years} years at {plan.growth}% a year. That’s in future dollars, and real returns go up and down.
                </Text>
              </View>
            ) : (
              <Text style={styles.small}>Enter your age to see what you could have when you retire.</Text>
            )}
          </Card>

          {/* This year */}
          <View nativeID="g-ret-year">
          <Text style={styles.section}>This year</Text>
          <Card>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.label}>You put in</Text>
                <Text style={styles.mid}>{money(youYear)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.label}>Employer added</Text>
                <Text style={[styles.mid, { color: colors.good }]}>{money(employerYear)}</Text>
              </View>
            </View>
            {rows
              .filter((r) => r.contrib?.match && r.contrib.matchCapYear)
              .map((r) => {
                const so = matchThisYear(txns, r.contrib!, ystr);
                const cap = r.contrib!.matchCapYear!;
                return (
                  <View key={r.a.id} style={{ marginTop: 14 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.small}>{r.a.name} match</Text>
                      <Text style={styles.small}>
                        <Text style={{ fontWeight: '800', color: colors.ink }}>{money(so)}</Text> of {money(cap)} max
                      </Text>
                    </View>
                    <View style={styles.bar}>
                      <View style={[styles.fill, { width: `${Math.min(100, (so / cap) * 100)}%`, backgroundColor: colors.good }]} />
                    </View>
                  </View>
                );
              })}
            <Text style={[styles.small, { marginTop: 10 }]}>Counts contributions logged in {year}. Resets January 1.</Text>
          </Card>
          </View>

          {/* IRS limits */}
          {groups.length > 0 && (
            <>
              <Text nativeID="g-ret-limits" style={styles.section}>IRS limits for {groups[0].year}</Text>
              <Card>
                {groups.map((g, i) => {
                  const pct = Math.min(1, g.used / g.amount);
                  return (
                    <View key={g.g} style={[{ paddingVertical: 10 }, i > 0 && styles.divider]}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.name}>{groupLabel[g.g]}</Text>
                        <Text style={styles.small}>
                          <Text style={{ fontWeight: '800', color: colors.ink }}>{money(g.used)}</Text> of {money(g.amount)}
                        </Text>
                      </View>
                      <View style={styles.bar}>
                        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: pct >= 1 ? colors.warn : colors.brand }]} />
                      </View>
                      <Text style={styles.small}>
                        {g.used >= g.amount ? 'You’ve hit the limit for this year.' : `${money(g.amount - g.used)} of room left this year`}
                        {g.g === 'hsa' ? ' · includes employer money' : g.g === 'workplace' ? ' · your money only, the match doesn’t count' : ''}
                      </Text>
                      {g.g === 'hsa' && (
                        <View style={[styles.rowBetween, { marginTop: 8 }]}>
                          <Text style={styles.small}>Family coverage</Text>
                          <Switch value={!!plan.hsaFamily} onValueChange={(v) => setPlan({ hsaFamily: v })} trackColor={{ true: colors.brand, false: colors.line }} />
                        </View>
                      )}
                    </View>
                  );
                })}
                <Text style={[styles.small, { marginTop: 4 }]}>
                  {!plan.age
                    ? 'Enter your age above to include catch-up contributions (50+).'
                    : plan.age >= 50
                      ? 'Includes the extra catch-up amount for your age.'
                      : `Catch-up contributions are allowed from age 50 (HSA from 55).`}
                </Text>
              </Card>
            </>
          )}

          {/* Accounts */}
          <Text nativeID="g-ret-accounts" style={styles.section}>Accounts</Text>
          {rows.map((r, i) => {
            const kind = retirementKinds.find((k) => k.k === r.a.retirementKind)?.label ?? 'Retirement';
            return (
              <Card key={r.a.id} style={{ marginBottom: 12 }}>
                <Tap onPress={() => router.push({ pathname: '/asset', params: { id: r.a.id } })} style={styles.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}>
                    <Text style={{ fontSize: 24 }}>🌴</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {r.a.name}
                      </Text>
                      <Text style={styles.small}>
                        {kind}
                        {!r.counted ? ' · not counted in net worth' : ''}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.mid}>{money(r.value)}</Text>
                  <Icon name="chevron" size={16} color={colors.faint} />
                </Tap>
                <Tap nativeID={i === 0 ? 'g-ret-contrib' : undefined} onPress={() => router.push({ pathname: '/contrib', params: { key: `item:${r.a.id}` } })} style={[styles.contrib, !r.contrib && { backgroundColor: tc('#ECEAFE') }]}>
                  <Text style={[styles.contribText, !r.contrib && { color: colors.brand }]}>
                    {r.contrib
                      ? `🔁 ${money(r.contrib.amount)}${r.contrib.match ? ` + ${money(r.contrib.match)} match` : ''} each payday${r.contrib.auto ? '' : ' (asks first)'}`
                      : '🔁 Set up automatic contributions'}
                  </Text>
                  <Icon name="chevron" size={14} color={r.contrib ? colors.faint : colors.brand} />
                </Tap>
              </Card>
            );
          })}
          <Text style={styles.foot}>Investment gains aren’t tracked automatically. Tap an account to update its balance from your statement.</Text>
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
  label: { fontSize: 13, fontWeight: '600', color: colors.sub },
  big: { fontSize: 40, fontWeight: '800', color: colors.ink, letterSpacing: -1.3, marginTop: 2 },
  mid: { fontSize: 20, fontWeight: '800', color: colors.ink, letterSpacing: -0.4, marginLeft: 8 },
  green: { fontSize: 14, fontWeight: '700', color: colors.good, marginTop: 2 },
  small: { fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 18 },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  section: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 26, marginBottom: 12, letterSpacing: -0.3 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 8 },
  fill: { height: 8, borderRadius: 4 },
  planRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  planField: { flex: 1, backgroundColor: colors.bg, borderRadius: 14, padding: 10 },
  planLabel: { fontSize: 11, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.4 },
  planInput: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 2, padding: 0, outlineStyle: 'none' } as any,
  proj: { marginTop: 14, backgroundColor: tc('#ECEAFE'), borderRadius: 16, padding: 14 },
  projLabel: { fontSize: 13, color: colors.brand, fontWeight: '700' },
  projBig: { fontSize: 30, fontWeight: '800', color: colors.ink, letterSpacing: -0.8, marginTop: 2 },
  projSub: { fontSize: 12, color: colors.sub, marginTop: 4, lineHeight: 17 },
  btn: { height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  contrib: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12 },
  contribText: { fontSize: 13, fontWeight: '700', color: colors.ink, flex: 1 },
  foot: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 8, lineHeight: 17 },
});

export default withPro(RetirementTab, 'retirement');
