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
import { colors, typeMeta } from '../../lib/theme';

const SHOW_CATS = 6;

/** Gradients for each story card. */
const G = {
  kept: ['#0B9466', '#1FBF7F'] as const,
  lost: ['#C9303A', '#F0606A'] as const,
  cats: ['#FF8A3D', '#F7568B'] as const,
  worth: ['#3B2FD9', '#9B5CF2'] as const,
  debt: ['#7A3A1E', '#C8642E'] as const,
  places: ['#F2711C', '#F9A23B'] as const,
  saved: ['#0284C7', '#38BDF8'] as const,
  retire: ['#0F9D8F', '#34D1BF'] as const,
  compare: ['#4338CA', '#6D7CF5'] as const,
  biggest: ['#DB2777', '#F472B6'] as const,
};

/** A small line of net worth through the month. */
function Sparkline({ points, width = 300, height = 64 }: { points: number[]; width?: number; height?: number }) {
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
        <SvgGrad id="spark" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.35} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </SvgGrad>
      </Defs>
      <Path d={area} fill="url(#spark)" />
      <Path d={line} stroke="#FFFFFF" strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={4.5} fill="#FFFFFF" />
    </Svg>
  );
}

function Story({ c, children }: { c: readonly [string, string]; children: React.ReactNode }) {
  return (
    <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.story}>
      {children}
    </LinearGradient>
  );
}

/** A small square highlight card. */
function Tile({ c, emoji, label, value, sub }: { c: readonly [string, string]; emoji: string; label: string; value: string; sub?: string }) {
  return (
    <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
      <Text style={styles.tileEmoji}>{emoji}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileVal} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? (
        <Text style={styles.tileSub} numberOfLines={2}>
          {sub}
        </Text>
      ) : null}
    </LinearGradient>
  );
}

/** A look back at one month: money in and out, each category, net worth and debt, and highlights. */
export default function ReviewTab() {
  const insets = useSafeAreaInsets();
  const categories = useStore((s) => s.categories);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const accounts = useStore((s) => s.accounts);
  const worthItems = useStore((s) => s.worthItems);
  const snapshots = useStore((s) => s.snapshots);
  const warnAt = useStore((s) => s.warnAt);

  const current = monthKey(new Date());
  const [month, setMonth] = useState(current);
  const [allCats, setAllCats] = useState(false);
  const earliest = useMemo(() => firstMonth({ txns, snapshots }), [txns, snapshots]);
  const r = useMemo(
    () => monthReview(month, { categories, txns, transfers, accounts, worthItems, snapshots, warnAt }),
    [month, categories, txns, transfers, accounts, worthItems, snapshots, warnAt],
  );
  const { s } = r;
  const canBack = month > earliest;
  const canFwd = month < current;
  const mName = (k: string) => monthLabel(k).split(' ')[0];
  const kept = s.leftOver >= 0;
  const keptPct = s.income > 0 ? Math.max(0, s.leftOver) / s.income : 0;
  const cats = allCats ? r.cats : r.cats.slice(0, SHOW_CATS);
  const allOnBudget = r.budgetedCount > 0 && r.onBudget === r.budgetedCount;
  const overCount = r.budgetedCount - r.onBudget;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.eyebrow}>MONTHLY REVIEW</Text>
        <View style={styles.monthRow}>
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
        {r.txnCount === 0 && !r.worth ? (
          <View style={styles.empty}>
            <Text style={{ fontSize: 44 }}>🗓️</Text>
            <Text style={styles.emptyTitle}>Nothing logged this month</Text>
            <Text style={styles.emptySub}>Transactions you add for {monthLabel(month)} will show up here.</Text>
          </View>
        ) : (
          <>
            {/* Money in vs out */}
            <Story c={kept ? G.kept : G.lost}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.storyEyebrow}>{kept ? (s.isCurrent ? '🎉 Left over so far' : '🎉 You kept') : '⚠️ You overspent by'}</Text>
                  <Text style={styles.storyBig} numberOfLines={1} adjustsFontSizeToFit>
                    {money(Math.abs(s.leftOver))}
                  </Text>
                  <Text style={styles.storyLine}>
                    {money(s.income)} in · {money(s.spent)} out
                  </Text>
                </View>
                {s.income > 0 && (
                  <Ring pct={keptPct} size={92} stroke={10} track="rgba(255,255,255,0.22)" from="#FFFFFF" to="#D7FBE8">
                    <Text style={styles.ringPct}>{Math.round(keptPct * 100)}%</Text>
                    <Text style={styles.ringSub}>kept</Text>
                  </Ring>
                )}
              </View>
              <View style={styles.storySplit}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Planned left over</Text>
                  <Text style={styles.splitVal}>{money(r.plannedLeft)}</Text>
                </View>
                <View style={styles.splitDivider} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Spending vs plan</Text>
                  <Text style={styles.splitVal}>{s.spent <= s.outBudget ? `${money(s.outBudget - s.spent)} under` : `${money(s.spent - s.outBudget)} over`}</Text>
                </View>
              </View>
            </Story>

            {/* Categories */}
            {r.cats.length > 0 && (
              <Story c={G.cats}>
                <Text style={styles.storyEyebrow}>{allOnBudget ? '🏅 Every category on budget' : '🎯 Budget check'}</Text>
                <Text style={styles.storyMid}>{r.budgetedCount > 0 ? `${r.onBudget} of ${r.budgetedCount} on budget` : 'Where it went'}</Text>
                {overCount > 0 && <Text style={styles.storyLine}>{overCount === 1 ? '1 category went over' : `${overCount} categories went over`}</Text>}
                <View style={styles.inner}>
                  {cats.map((l, i) => {
                    const over = l.status === 'over';
                    const meta = typeMeta[l.cat.type];
                    return (
                      <View key={l.cat.id} style={[styles.catRow, i > 0 && styles.catDivider]}>
                        <View style={[styles.catEmoji, { backgroundColor: meta.tint }]}>
                          <Text style={{ fontSize: 18 }}>{l.cat.emoji}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.catName} numberOfLines={1}>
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
                    <Tap onPress={() => setAllCats(!allCats)} style={styles.more}>
                      <Text style={styles.moreText}>{allCats ? 'Show less' : `Show all ${r.cats.length} categories`}</Text>
                    </Tap>
                  )}
                </View>
              </Story>
            )}

            {/* Net worth */}
            <Story c={G.worth}>
              <Text style={styles.storyEyebrow}>📈 Net worth</Text>
              {r.worth ? (
                <>
                  <Text style={styles.storyBig}>
                    {r.worth.netChange >= 0 ? '+' : '−'}
                    {money(Math.abs(r.worth.netChange))}
                  </Text>
                  <Text style={styles.storyLine}>
                    {money(r.worth.startNet)} → {money(r.worth.endNet)}
                    {r.worth.since ? ` · since ${shortDate(r.worth.since)}` : ''}
                  </Text>
                  <View style={{ marginTop: 12 }}>
                    <Sparkline points={r.worth.points} />
                  </View>
                </>
              ) : (
                <Text style={[styles.storyLine, { marginTop: 6 }]}>Net worth tracking started after this month, so there’s no before-and-after yet.</Text>
              )}
            </Story>

            {/* Debt */}
            <Story c={G.debt}>
              <Text style={styles.storyEyebrow}>💳 Debt</Text>
              {r.worth && (
                <>
                  <Text style={styles.storyBig}>{money(Math.abs(r.worth.debtChange))}</Text>
                  <Text style={styles.storyLine}>
                    {r.worth.debtChange <= 0 ? 'less owed' : 'more owed'} · {money(r.worth.debtStart)} → {money(r.worth.debtEnd)}
                  </Text>
                </>
              )}
              <View style={styles.storySplit}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitLabel}>Payments made</Text>
                  <Text style={styles.splitVal}>{money(r.debtPaid)}</Text>
                </View>
                {r.worth && r.worth.debtStart > 0 && (
                  <>
                    <View style={styles.splitDivider} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.splitLabel}>Paid down</Text>
                      <Text style={styles.splitVal}>{Math.max(0, Math.round((-r.worth.debtChange / r.worth.debtStart) * 100))}% of it</Text>
                    </View>
                  </>
                )}
              </View>
            </Story>

            {/* Highlights */}
            <Text style={styles.section}>✨ Highlights</Text>
            {r.places.length > 0 && (
              <Story c={G.places}>
                <Text style={styles.storyEyebrow}>🛍️ Top spot</Text>
                <Text style={styles.storyMid} numberOfLines={1}>
                  {r.places[0].name}
                </Text>
                <Text style={styles.storyLine}>
                  {money(r.places[0].total)}
                  {r.places[0].count > 1 ? ` over ${r.places[0].count} visits` : ''}
                </Text>
                {r.places.length > 1 && (
                  <View style={styles.podium}>
                    {r.places.slice(1).map((p, i) => (
                      <View key={p.name} style={styles.podiumItem}>
                        <Text style={styles.podiumRank}>#{i + 2}</Text>
                        <Text style={styles.podiumName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.podiumAmt}>{money(p.total)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </Story>
            )}

            <View style={styles.tiles}>
              {r.biggest && (
                <Tile c={G.biggest} emoji="🧾" label="Biggest purchase" value={money(r.biggest.amount)} sub={`${r.biggest.desc || r.biggestCat?.name} · ${shortDate(r.biggest.date)}`} />
              )}
              <Tile c={G.saved} emoji="🐷" label="Saved & invested" value={money(r.saved)} />
              {r.retireYou + r.retireMatch > 0 && (
                <Tile c={G.retire} emoji="🌴" label="Into retirement" value={money(r.retireYou + r.retireMatch)} sub={r.retireMatch > 0 ? `incl. ${money(r.retireMatch)} match` : undefined} />
              )}
              {r.prev && (
                <Tile
                  c={G.compare}
                  emoji={s.spent <= r.prev.spent ? '📉' : '📈'}
                  label={`Spending vs ${mName(r.prev.month)}`}
                  value={`${money(Math.abs(s.spent - r.prev.spent))} ${s.spent <= r.prev.spent ? 'less' : 'more'}`}
                  sub={s.isCurrent ? 'so far this month' : undefined}
                />
              )}
            </View>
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
  empty: { backgroundColor: colors.card, borderRadius: 26, alignItems: 'center', paddingVertical: 34, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 8 },
  emptySub: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4 },
  story: { borderRadius: 26, padding: 20, marginBottom: 14, overflow: 'hidden' },
  storyEyebrow: { color: white(0.92), fontSize: 14, fontWeight: '700' },
  storyBig: { color: '#fff', fontSize: 40, fontWeight: '800', letterSpacing: -1.3, marginTop: 4 },
  storyMid: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.6, marginTop: 4 },
  storyLine: { color: white(0.9), fontSize: 14, fontWeight: '600', marginTop: 2 },
  storySplit: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: white(0.16), borderRadius: 16, padding: 12 },
  splitDivider: { width: 1, alignSelf: 'stretch', backgroundColor: white(0.25), marginHorizontal: 12 },
  splitLabel: { color: white(0.8), fontSize: 12, fontWeight: '600' },
  splitVal: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
  ringPct: { color: '#fff', fontSize: 20, fontWeight: '800' },
  ringSub: { color: white(0.85), fontSize: 11, fontWeight: '700' },
  inner: { backgroundColor: '#fff', borderRadius: 18, marginTop: 14, paddingHorizontal: 12, paddingVertical: 4 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  catDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  catEmoji: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  catName: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  catAmt: { fontSize: 14, fontWeight: '800', color: colors.ink },
  catOf: { fontSize: 12, fontWeight: '500', color: colors.faint },
  track: { height: 6, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden', marginTop: 6 },
  overText: { fontSize: 12, fontWeight: '700', color: colors.bad, marginTop: 4 },
  more: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 12, alignItems: 'center' },
  moreText: { fontSize: 14, fontWeight: '700', color: '#E2577A' },
  section: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 6, marginBottom: 10, marginLeft: 4 },
  podium: { flexDirection: 'row', gap: 10, marginTop: 14 },
  podiumItem: { flex: 1, backgroundColor: white(0.18), borderRadius: 14, padding: 10 },
  podiumRank: { color: white(0.8), fontSize: 12, fontWeight: '800' },
  podiumName: { color: '#fff', fontSize: 14, fontWeight: '700', marginTop: 2 },
  podiumAmt: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '47.8%', borderRadius: 22, padding: 16, minHeight: 138 },
  tileEmoji: { fontSize: 24 },
  tileLabel: { color: white(0.88), fontSize: 13, fontWeight: '700', marginTop: 8 },
  tileVal: { color: '#fff', fontSize: 22, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  tileSub: { color: white(0.85), fontSize: 12, fontWeight: '600', marginTop: 2 },
});
