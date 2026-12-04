import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Bar, Card, EmojiBadge, Tap } from '../../components/ui';
import { money, monthKey, monthLabel, shiftMonth, shortDate } from '../../lib/format';
import { firstMonth, monthReview } from '../../lib/review';
import { useStore } from '../../lib/store';
import { colors, typeMeta } from '../../lib/theme';

const SHOW_CATS = 8;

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
  const shortMonth = (k: string) => monthLabel(k).split(' ')[0];
  const kept = s.leftOver >= 0;
  const cats = allCats ? r.cats : r.cats.slice(0, SHOW_CATS);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 50 }}>
      <Text style={styles.h1}>Monthly review</Text>

      <View style={styles.monthRow}>
        <Tap onPress={() => canBack && setMonth(shiftMonth(month, -1))} style={[styles.arrow, !canBack && { opacity: 0.3 }]} accessibilityLabel="Previous month">
          <View style={{ transform: [{ rotate: '180deg' }] }}>
            <Icon name="chevron" size={20} color={colors.ink} />
          </View>
        </Tap>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.month}>{monthLabel(month)}</Text>
          <Text style={styles.monthSub}>{s.isCurrent ? `In progress · ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'} left` : 'Final'}</Text>
        </View>
        <Tap onPress={() => canFwd && setMonth(shiftMonth(month, 1))} style={[styles.arrow, !canFwd && { opacity: 0.3 }]} accessibilityLabel="Next month">
          <Icon name="chevron" size={20} color={colors.ink} />
        </Tap>
      </View>

      {r.txnCount === 0 && !r.worth ? (
        <Card style={{ alignItems: 'center', paddingVertical: 30, marginTop: 14 }}>
          <Text style={{ fontSize: 40 }}>🗓️</Text>
          <Text style={[styles.cardTitle, { marginTop: 8 }]}>Nothing logged this month</Text>
          <Text style={[styles.small, { textAlign: 'center' }]}>Transactions you add for {monthLabel(month)} will show up here.</Text>
        </Card>
      ) : (
        <>
          {/* Money in vs out */}
          <LinearGradient colors={kept ? ['#0E9F6E', '#16A36A'] : ['#D9363E', '#E5484D']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <Text style={styles.heroEyebrow}>{kept ? (s.isCurrent ? '🎉 Left over so far' : '🎉 You kept') : '⚠️ Spent more than you made'}</Text>
            <Text style={styles.heroBig}>{money(Math.abs(s.leftOver))}</Text>
            <Text style={styles.heroLine}>
              {money(s.income)} in · {money(s.spent)} out
            </Text>
            <View style={styles.heroPlan}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroPlanLabel}>Planned left over</Text>
                <Text style={styles.heroPlanVal}>{money(r.plannedLeft)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroPlanLabel}>Spending vs plan</Text>
                <Text style={styles.heroPlanVal}>
                  {s.spent <= s.outBudget ? `${money(s.outBudget - s.spent)} under` : `${money(s.spent - s.outBudget)} over`}
                </Text>
              </View>
            </View>
          </LinearGradient>

          {/* Spending by category */}
          {r.cats.length > 0 && (
            <Card style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>By category</Text>
                {r.budgetedCount > 0 && (
                  <Text style={[styles.badge, r.onBudget === r.budgetedCount ? { color: colors.good, backgroundColor: colors.goodBg } : { color: colors.bad, backgroundColor: colors.badBg }]}>
                    {r.onBudget} of {r.budgetedCount} on budget
                  </Text>
                )}
              </View>
              {cats.map((l) => {
                const over = l.status === 'over';
                const meta = typeMeta[l.cat.type];
                return (
                  <View key={l.cat.id} style={{ marginTop: 14 }}>
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 8 }}>
                        <Text style={{ fontSize: 17 }}>{l.cat.emoji}</Text>
                        <Text style={styles.catName} numberOfLines={1}>
                          {l.cat.name}
                        </Text>
                      </View>
                      <Text style={styles.catAmt}>
                        {money(l.actual)}
                        {l.budget > 0 && <Text style={styles.catOf}> / {money(l.budget)}</Text>}
                      </Text>
                    </View>
                    {l.budget > 0 && (
                      <View style={{ marginTop: 6 }}>
                        <Bar pct={Math.min(1, l.pct)} color={over ? colors.bad : meta.color} height={6} />
                      </View>
                    )}
                    {over && <Text style={styles.overText}>Over by {money(l.actual - l.budget)}</Text>}
                  </View>
                );
              })}
              {r.cats.length > SHOW_CATS && (
                <Tap onPress={() => setAllCats(!allCats)} style={{ marginTop: 14, alignItems: 'center' }}>
                  <Text style={styles.link}>{allCats ? 'Show less' : `Show all ${r.cats.length}`}</Text>
                </Tap>
              )}
            </Card>
          )}

          {/* Net worth & debt */}
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Net worth & debt</Text>
            {r.worth ? (
              <>
                <View style={[styles.statRow, { marginTop: 12 }]}>
                  <EmojiBadge emoji="📈" tint={colors.goodBg} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.statLabel}>Net worth {r.worth.netChange >= 0 ? 'up' : 'down'}</Text>
                    <Text style={styles.small}>
                      {money(r.worth.startNet)} → {money(r.worth.endNet)}
                      {r.worth.since ? ` · since ${shortDate(r.worth.since)}` : ''}
                    </Text>
                  </View>
                  <Text style={[styles.statVal, { color: r.worth.netChange >= 0 ? colors.good : colors.bad }]}>
                    {r.worth.netChange >= 0 ? '+' : '−'}
                    {money(Math.abs(r.worth.netChange))}
                  </Text>
                </View>
                <View style={styles.statRow}>
                  <EmojiBadge emoji="🧾" tint={colors.badBg} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.statLabel}>Debt {r.worth.debtChange <= 0 ? 'went down' : 'went up'}</Text>
                    <Text style={styles.small}>
                      {money(r.worth.debtStart)} → {money(r.worth.debtEnd)} owed
                    </Text>
                  </View>
                  <Text style={[styles.statVal, { color: r.worth.debtChange <= 0 ? colors.good : colors.bad }]}>{money(Math.abs(r.worth.debtChange))}</Text>
                </View>
              </>
            ) : (
              <Text style={[styles.small, { marginTop: 8 }]}>Net worth tracking started after this month, so there’s no before-and-after yet.</Text>
            )}
            <View style={styles.statRow}>
              <EmojiBadge emoji="💳" tint={colors.track} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.statLabel}>Debt payments made</Text>
                <Text style={styles.small}>Card and loan payments this month</Text>
              </View>
              <Text style={styles.statVal}>{money(r.debtPaid)}</Text>
            </View>
          </Card>

          {/* Highlights */}
          <Card style={styles.card}>
            <Text style={styles.cardTitle}>Highlights</Text>
            {r.biggest && (
              <View style={styles.statRow}>
                <EmojiBadge emoji={r.biggestCat?.emoji ?? '🧾'} tint={r.biggestCat ? typeMeta[r.biggestCat.type].tint : colors.track} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statLabel}>Biggest purchase</Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {r.biggest.desc || r.biggestCat?.name} · {shortDate(r.biggest.date)}
                  </Text>
                </View>
                <Text style={styles.statVal}>{money(r.biggest.amount)}</Text>
              </View>
            )}
            {r.places.length > 0 && (
              <View style={{ marginTop: 14 }}>
                <Text style={styles.statLabel}>Where most of it went</Text>
                {r.places.map((p, i) => (
                  <View key={p.name} style={[styles.rowBetween, { marginTop: 8 }]}>
                    <Text style={styles.place} numberOfLines={1}>
                      {i + 1}. {p.name}
                      <Text style={styles.small}>{p.count > 1 ? `  ×${p.count}` : ''}</Text>
                    </Text>
                    <Text style={styles.catAmt}>{money(p.total)}</Text>
                  </View>
                ))}
              </View>
            )}
            <View style={styles.statRow}>
              <EmojiBadge emoji="🐷" tint="#E1F3FC" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.statLabel}>Saved & invested</Text>
                <Text style={styles.small}>Savings and investing categories</Text>
              </View>
              <Text style={[styles.statVal, { color: colors.good }]}>{money(r.saved)}</Text>
            </View>
            {r.retireYou + r.retireMatch > 0 && (
              <View style={styles.statRow}>
                <EmojiBadge emoji="🌴" tint="#ECEAFE" size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statLabel}>Into retirement</Text>
                  <Text style={styles.small}>
                    {money(r.retireYou)} from you{r.retireMatch > 0 ? ` + ${money(r.retireMatch)} match` : ''}
                  </Text>
                </View>
                <Text style={[styles.statVal, { color: colors.good }]}>{money(r.retireYou + r.retireMatch)}</Text>
              </View>
            )}
            {r.prev && (
              <View style={styles.statRow}>
                <EmojiBadge emoji="↔️" tint={colors.track} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.statLabel}>Compared with {shortMonth(r.prev.month)}</Text>
                  <Text style={styles.small}>
                    {s.isCurrent ? 'So far you’ve spent ' : 'You spent '}
                    {money(Math.abs(s.spent - r.prev.spent))} {s.spent <= r.prev.spent ? 'less' : 'more'} than all of {shortMonth(r.prev.month)} ({money(r.prev.spent)})
                  </Text>
                </View>
              </View>
            )}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -1 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  month: { fontSize: 19, fontWeight: '800', color: colors.ink },
  monthSub: { fontSize: 12, color: colors.sub, fontWeight: '600', marginTop: 2 },
  hero: { borderRadius: 26, padding: 20, marginTop: 16 },
  heroEyebrow: { color: 'rgba(255,255,255,0.9)', fontSize: 14, fontWeight: '700' },
  heroBig: { color: '#fff', fontSize: 40, fontWeight: '800', letterSpacing: -1.2, marginTop: 4 },
  heroLine: { color: 'rgba(255,255,255,0.92)', fontSize: 15, fontWeight: '600', marginTop: 2 },
  heroPlan: { flexDirection: 'row', gap: 12, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.25)' },
  heroPlanLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
  heroPlanVal: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
  card: { marginTop: 14, padding: 18, borderRadius: 22 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  badge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, overflow: 'hidden' },
  catName: { fontSize: 15, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  catAmt: { fontSize: 15, fontWeight: '700', color: colors.ink },
  catOf: { fontSize: 13, fontWeight: '500', color: colors.faint },
  overText: { fontSize: 12, fontWeight: '700', color: colors.bad, marginTop: 4 },
  link: { fontSize: 14, fontWeight: '700', color: colors.brand },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  statLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  statVal: { fontSize: 16, fontWeight: '800', color: colors.ink },
  small: { fontSize: 13, color: colors.sub, marginTop: 1 },
  place: { fontSize: 15, fontWeight: '600', color: colors.ink, flex: 1 },
});
