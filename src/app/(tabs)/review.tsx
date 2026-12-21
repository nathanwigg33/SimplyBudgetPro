import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Stop } from 'react-native-svg';
import { Icon } from '../../components/Icon';
import { Ring, Tap } from '../../components/ui';
import { money, monthKey, monthLabel, shiftMonth, shortDate } from '../../lib/format';
import { firstMonth, monthReview } from '../../lib/review';
import { useStore } from '../../lib/store';
import { colors, tc, typeMeta } from '../../lib/theme';
import { withPro } from '../../components/ProLock';

const SHOW_CATS = 6;
const C = { worth: tc('#5B4CF0'), debt: tc('#C2410C'), saved: tc('#0EA5E9'), retire: tc('#0F9D8F'), spend: tc('#F2711C'), pink: tc('#DB2777') };

/** A small line of net worth through the month. */
function Sparkline({ points, color, width = 300, height = 56 }: { points: number[]; color: string; width?: number; height?: number }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const pad = 6;
  const xy = points.map((v, i) => [pad + (i / (points.length - 1)) * (width - pad * 2), pad + (1 - (v - min) / span) * (height - pad * 2)]);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${xy[xy.length - 1][0].toFixed(1)},${height} L${xy[0][0].toFixed(1)},${height} Z`;
  const [lx, ly] = xy[xy.length - 1];
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <Defs>
        <SvgGrad id="rv-spark" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.18} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </SvgGrad>
      </Defs>
      <Path d={area} fill="url(#rv-spark)" />
      <Path d={line} stroke={color} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={4} fill={color} />
    </Svg>
  );
}

function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View nativeID={`g-sec-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`}>
      <View style={styles.sectionRow}>
        <Text style={styles.section}>{title}</Text>
        {right}
      </View>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/** One line in a card: tinted emoji, label and note, and the number on the right. */
function Row({ emoji, tint, label, note, value, valueColor, first }: { emoji: string; tint: string; label: string; note?: string; value?: string; valueColor?: string; first?: boolean }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <View style={[styles.badge, { backgroundColor: tint }]}>
        <Text style={{ fontSize: 18 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {note ? (
          <Text style={styles.rowNote} numberOfLines={1}>
            {note}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={[styles.rowVal, valueColor ? { color: valueColor } : null]}>{value}</Text> : null}
    </View>
  );
}

const signed = (n: number) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;
const tint = (hex: string) => `${hex}1A`;

/** A look back at one month: the summary first, then spending, savings & net worth, debt and highlights. */
function ReviewTab() {
  useFirstVisitGuide('review');
  const insets = useSafeAreaInsets();
  const categories = useStore((s) => s.categories);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const accounts = useStore((s) => s.accounts);
  const worthItems = useStore((s) => s.worthItems);
  const snapshots = useStore((s) => s.snapshots);
  const warnAt = useStore((s) => s.warnAt);
  const goals = useStore((s) => s.goals);

  const current = monthKey(new Date());
  const [month, setMonth] = useState(current);
  const [allCats, setAllCats] = useState(false);
  const earliest = useMemo(() => firstMonth({ txns, snapshots }), [txns, snapshots]);
  const r = useMemo(
    () => monthReview(month, { categories, txns, transfers, accounts, worthItems, snapshots, warnAt, goals }),
    [month, categories, txns, transfers, accounts, worthItems, snapshots, warnAt, goals],
  );
  const { s, worth } = r;
  const canBack = month > earliest;
  const canFwd = month < current;
  const mName = (k: string) => monthLabel(k).split(' ')[0];
  const kept = s.leftOver >= 0;
  const keptPct = s.income > 0 ? Math.max(0, s.leftOver) / s.income : 0;
  const cats = allCats ? r.cats : r.cats.slice(0, SHOW_CATS);
  const overCount = r.budgetedCount - r.onBudget;
  const under = s.spent <= s.outBudget;
  const topPlace = r.places[0]?.total ?? 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View style={{ position: 'absolute', right: 16, top: insets.top + 10, zIndex: 2 }}>
          <GuideButton id="review" light />
        </View>
        <Text style={styles.eyebrow}>MONTHLY REVIEW</Text>
        <View nativeID="g-rev-month" style={styles.monthRow}>
          <Tap onPress={() => canBack && setMonth(shiftMonth(month, -1))} style={[styles.arrow, !canBack && { opacity: 0.35 }]} accessibilityLabel="Previous month">
            <View style={{ transform: [{ rotate: '180deg' }] }}>
              <Icon name="chevron" size={20} color="#fff" />
            </View>
          </Tap>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={styles.month}>{monthLabel(month)}</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusText}>{s.isCurrent ? `In progress · ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left` : '✓ Final'}</Text>
            </View>
          </View>
          <Tap onPress={() => canFwd && setMonth(shiftMonth(month, 1))} style={[styles.arrow, !canFwd && { opacity: 0.35 }]} accessibilityLabel="Next month">
            <Icon name="chevron" size={20} color="#fff" />
          </Tap>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, marginTop: -26 }}>
        {r.txnCount === 0 && !worth ? (
          <View style={[styles.card, { alignItems: 'center', paddingVertical: 34 }]}>
            <Text style={{ fontSize: 44 }}>🗓️</Text>
            <Text style={styles.emptyTitle}>Nothing logged this month</Text>
            <Text style={styles.emptySub}>Transactions you add for {monthLabel(month)} will show up here.</Text>
          </View>
        ) : (
          <>
            {/* Summary */}
            <LinearGradient nativeID="g-rev-summary" colors={kept ? [tc('#0B9466'), tc('#1FBF7F')] : [tc('#C9303A'), tc('#F0606A')]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sumEyebrow}>{kept ? (s.isCurrent ? '🎉 Left over so far' : '🎉 You kept') : '⚠️ You overspent by'}</Text>
                  <Text style={styles.sumBig} numberOfLines={1} adjustsFontSizeToFit>
                    {money(Math.abs(s.leftOver))}
                  </Text>
                </View>
                {s.income > 0 && (
                  <Ring pct={keptPct} size={84} stroke={9} track="rgba(255,255,255,0.22)" from="#FFFFFF" to={tc('#D7FBE8')}>
                    <Text style={styles.ringPct}>{Math.round(keptPct * 100)}%</Text>
                    <Text style={styles.ringSub}>kept</Text>
                  </Ring>
                )}
              </View>
              <View style={styles.sumSplit}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Money in</Text>
                  <Text style={styles.splitVal}>{money(s.income)}</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Money out</Text>
                  <Text style={styles.splitVal}>{money(s.spent)}</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Planned</Text>
                  <Text style={styles.splitVal}>{money(r.plannedLeft)}</Text>
                </View>
              </View>
            </LinearGradient>

            {/* Quick stats */}
            <View nativeID="g-rev-stats" style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>📈 Net worth</Text>
                <Text style={[styles.statVal, worth && { color: worth.netChange >= 0 ? colors.good : colors.bad }]} numberOfLines={1} adjustsFontSizeToFit>
                  {worth ? signed(worth.netChange) : '—'}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>💳 Debt</Text>
                <Text style={[styles.statVal, worth && { color: worth.debtChange <= 0 ? colors.good : colors.bad }]} numberOfLines={1} adjustsFontSizeToFit>
                  {worth ? signed(worth.debtChange) : '—'}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>🐷 Saved</Text>
                <Text style={[styles.statVal, { color: C.saved }]} numberOfLines={1} adjustsFontSizeToFit>
                  {money(r.saved)}
                </Text>
              </View>
            </View>

            {/* Spending */}
            {r.cats.length > 0 && (
              <Section
                title="Spending"
                right={
                  r.budgetedCount > 0 ? (
                    <Text style={[styles.pill, overCount === 0 ? { color: colors.good, backgroundColor: colors.goodBg } : { color: colors.bad, backgroundColor: colors.badBg }]}>
                      {r.onBudget} of {r.budgetedCount} on budget
                    </Text>
                  ) : undefined
                }
              >
                <View style={styles.planLine}>
                  <Text style={styles.planText}>
                    {money(s.spent)} of {money(s.outBudget)} planned
                  </Text>
                  <Text style={[styles.planText, { color: under ? colors.good : colors.bad, fontWeight: '800' }]}>
                    {under ? `${money(s.outBudget - s.spent)} under` : `${money(s.spent - s.outBudget)} over`}
                  </Text>
                </View>
                {cats.map((l) => {
                  const over = l.status === 'over';
                  const meta = typeMeta[l.cat.type];
                  return (
                    <View key={l.cat.id} style={[styles.row, styles.divider]}>
                      <View style={[styles.badge, { backgroundColor: meta.tint }]}>
                        <Text style={{ fontSize: 18 }}>{l.cat.emoji}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.rowLabel} numberOfLines={1}>
                            {l.cat.name}
                          </Text>
                          <Text style={styles.catAmt}>
                            {money(l.actual)}
                            {l.budget > 0 && <Text style={styles.catOf}> / {money(l.budget)}</Text>}
                          </Text>
                        </View>
                        {l.budget > 0 && (
                          <View style={styles.track}>
                            <View style={{ width: `${Math.min(1, l.pct) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: over ? colors.bad : meta.color }} />
                          </View>
                        )}
                        {over && <Text style={styles.overText}>Over by {money(l.actual - l.budget)}</Text>}
                      </View>
                    </View>
                  );
                })}
                {r.cats.length > SHOW_CATS && (
                  <Tap onPress={() => setAllCats(!allCats)} style={[styles.moreBtn, styles.divider]}>
                    <Text style={styles.moreText}>{allCats ? 'Show less' : `Show all ${r.cats.length} categories`}</Text>
                  </Tap>
                )}
              </Section>
            )}

            {/* Savings & net worth */}
            <Section title="Savings & net worth">
              {worth ? (
                <View style={{ paddingTop: 14 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowLabel}>Net worth</Text>
                    <Text style={[styles.bigVal, { color: worth.netChange >= 0 ? colors.good : colors.bad }]}>{signed(worth.netChange)}</Text>
                  </View>
                  <Text style={styles.rowNote}>
                    {money(worth.startNet)} → {money(worth.endNet)}
                    {worth.since ? ` · since ${shortDate(worth.since)}` : ''}
                  </Text>
                  <View style={{ marginTop: 10, marginBottom: 4 }}>
                    <Sparkline points={worth.points} color={C.worth} />
                  </View>
                </View>
              ) : (
                <Text style={[styles.rowNote, { paddingVertical: 14 }]}>Net worth tracking started after this month, so there’s no before-and-after yet.</Text>
              )}
              <Row emoji="🐷" tint={tint(C.saved)} label="Saved & invested" note="Savings and investing categories" value={money(r.saved)} valueColor={C.saved} />
              {r.retireYou + r.retireMatch > 0 && (
                <Row
                  emoji="🌴"
                  tint={tint(C.retire)}
                  label="Into retirement"
                  note={`${money(r.retireYou)} from you${r.retireMatch > 0 ? ` + ${money(r.retireMatch)} match` : ''}`}
                  value={money(r.retireYou + r.retireMatch)}
                  valueColor={C.retire}
                />
              )}
              {r.goals.map(({ g, amount }) => (
                <Row
                  key={g.id}
                  emoji={g.emoji}
                  tint={tint(C.saved)}
                  label={g.name}
                  note={amount >= 0 ? 'Added to this goal' : 'Taken out of this goal'}
                  value={`${amount >= 0 ? '+' : '−'}${money(Math.abs(amount))}`}
                  valueColor={amount >= 0 ? colors.good : colors.sub}
                />
              ))}
            </Section>

            {/* Debt */}
            <Section title="Debt">
              {worth && (
                <Row
                  first
                  emoji="📉"
                  tint={tint(C.debt)}
                  label={worth.debtChange <= 0 ? 'Owed less' : 'Owed more'}
                  note={`${money(worth.debtStart)} → ${money(worth.debtEnd)}`}
                  value={money(Math.abs(worth.debtChange))}
                  valueColor={worth.debtChange <= 0 ? colors.good : colors.bad}
                />
              )}
              <Row first={!worth} emoji="💳" tint={tint(C.debt)} label="Payments made" note="Card and loan payments" value={money(r.debtPaid)} />
              {worth && worth.debtStart > 0 && worth.debtChange < 0 && (
                <View style={[styles.divider, { paddingVertical: 14 }]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.rowLabel}>Paid down this month</Text>
                    <Text style={[styles.rowVal, { color: colors.good }]}>{Math.round((-worth.debtChange / worth.debtStart) * 100)}%</Text>
                  </View>
                  <View style={[styles.track, { height: 8, marginTop: 8 }]}>
                    <View style={{ width: `${Math.min(1, -worth.debtChange / worth.debtStart) * 100}%`, height: '100%', borderRadius: 4, backgroundColor: colors.good }} />
                  </View>
                </View>
              )}
            </Section>

            {/* Highlights */}
            {(r.places.length > 0 || r.biggest || r.prev) && (
              <Section title="Highlights">
                {r.places.length > 0 && (
                  <View style={{ paddingVertical: 14 }}>
                    <Text style={styles.rowLabel}>Top spots</Text>
                    {r.places.map((p, i) => (
                      <View key={p.name} style={{ marginTop: 10 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.place} numberOfLines={1}>
                            <Text style={{ color: C.spend, fontWeight: '800' }}>{i + 1} </Text>
                            {p.name}
                            {p.count > 1 ? <Text style={styles.catOf}>  ×{p.count}</Text> : null}
                          </Text>
                          <Text style={styles.catAmt}>{money(p.total)}</Text>
                        </View>
                        <View style={styles.track}>
                          <View style={{ width: `${topPlace ? (p.total / topPlace) * 100 : 0}%`, height: '100%', borderRadius: 4, backgroundColor: C.spend, opacity: 1 - i * 0.25 }} />
                        </View>
                      </View>
                    ))}
                  </View>
                )}
                {r.biggest && (
                  <Row
                    first={r.places.length === 0}
                    emoji={r.biggestCat?.emoji ?? '🧾'}
                    tint={tint(C.pink)}
                    label="Biggest purchase"
                    note={`${r.biggest.desc || r.biggestCat?.name} · ${shortDate(r.biggest.date)}`}
                    value={money(r.biggest.amount)}
                  />
                )}
                {r.prev && (
                  <Row
                    first={r.places.length === 0 && !r.biggest}
                    emoji={s.spent <= r.prev.spent ? '📉' : '📈'}
                    tint={tint(C.worth)}
                    label={`Spending vs ${mName(r.prev.month)}`}
                    note={`${mName(r.prev.month)}: ${money(r.prev.spent)}${s.isCurrent ? ' · this month so far' : ''}`}
                    value={`${money(Math.abs(s.spent - r.prev.spent))} ${s.spent <= r.prev.spent ? 'less' : 'more'}`}
                    valueColor={s.spent <= r.prev.spent ? colors.good : colors.bad}
                  />
                )}
              </Section>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const white = (a: number) => `rgba(255,255,255,${a})`;
const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  eyebrow: { color: white(0.75), fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textAlign: 'center' },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: white(0.18), alignItems: 'center', justifyContent: 'center' },
  month: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.8 },
  statusPill: { marginTop: 6, backgroundColor: white(0.2), paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 8 },
  emptySub: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4 },

  summary: { borderRadius: 24, padding: 18 },
  sumEyebrow: { color: white(0.92), fontSize: 14, fontWeight: '700' },
  sumBig: { color: '#fff', fontSize: 38, fontWeight: '800', letterSpacing: -1.2, marginTop: 2 },
  sumSplit: { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: white(0.16), borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  splitDivider: { width: 1, alignSelf: 'stretch', backgroundColor: white(0.25), marginHorizontal: 10 },
  splitLabel: { color: white(0.8), fontSize: 11, fontWeight: '700' },
  splitVal: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 2 },
  ringPct: { color: '#fff', fontSize: 18, fontWeight: '800' },
  ringSub: { color: white(0.85), fontSize: 10, fontWeight: '700' },

  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 12 },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  statVal: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 4, letterSpacing: -0.3 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10, paddingHorizontal: 4 },
  section: { fontSize: 13, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.8 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  card: { backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 16 },

  planLine: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  planText: { fontSize: 13, fontWeight: '600', color: colors.sub },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  badge: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowLabel: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  rowNote: { fontSize: 13, color: colors.sub, marginTop: 1 },
  rowVal: { fontSize: 16, fontWeight: '800', color: colors.ink },
  bigVal: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  catAmt: { fontSize: 14, fontWeight: '800', color: colors.ink },
  catOf: { fontSize: 12, fontWeight: '500', color: colors.faint },
  track: { height: 6, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 6 },
  overText: { fontSize: 12, fontWeight: '700', color: colors.bad, marginTop: 4 },
  moreBtn: { paddingVertical: 13, alignItems: 'center' },
  moreText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  place: { fontSize: 15, fontWeight: '600', color: colors.ink, flex: 1 },
});

export default withPro(ReviewTab, 'review');
