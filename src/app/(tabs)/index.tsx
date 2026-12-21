import { HScroll } from '../../components/HScroll';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MonthSwitcher } from '../../components/MonthSwitcher';
import { TxnRow } from '../../components/TxnRow';
import { DebtDueList } from '../../components/DebtDue';
import { FinishSetup } from '../../components/FinishSetup';
import { PlanBanner } from '../../components/PlanBanner';
import { InstallCard } from '../../components/InstallCard';
import { useIsPro } from '../../lib/plan';
import { useWide } from '../../lib/layout';
import { GoalCard } from '../../components/GoalCard';
import { Icon } from '../../components/Icon';
import { DueList, RecurringRow } from '../../components/RecurringBits';
import { Bar, Card, EmojiBadge, Pill, Ring, SectionTitle, Tap } from '../../components/ui';
import { nextDate } from '../../lib/recurring';
import { greeting, money, shortDate, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { colors, tc, typeMeta, typeOrder } from '../../lib/theme';
import { useSummary } from '../../lib/useSummary';
import { refreshBell, useBell } from '../../lib/bell';

/** Over-budget red that stays readable on the colored header. */
const OVER_RED = '#FF6B6B';

export default function Home() {
  const insets = useSafeAreaInsets();
  const unread = useBell((b) => b.unread);
  const pro = useIsPro();
  const wide = useWide();
  useEffect(() => {
    void refreshBell();
  }, []);
  const name = useStore((s) => s.name);
  const allGoals = useStore((s) => s.goals);
  const homeGoals = allGoals.filter((g) => !g.archived).slice(0, 3);
  const accounts = useStore((s) => s.accounts);
  const recurring = useStore((s) => s.recurring);
  const weekOut = new Date();
  weekOut.setDate(weekOut.getDate() + 7);
  const upcoming = recurring
    .filter((r) => !r.paused)
    .map((r) => ({ r, next: nextDate(r) }))
    .filter((x) => x.next && x.next > toISO(new Date()) && x.next <= toISO(weekOut)) // today's are under "Needs your OK" or already logged
    .sort((a, b) => (a.next! < b.next! ? -1 : 1))
    .slice(0, 4)
    .map((x) => x.r);
  const s = useSummary();

  const over = s.leftInBudget < 0;
  // The month's plan: budgeted income minus everything budgeted to go out.
  const plannedLeft = s.incomeBudget - s.outBudget;
  const heroLabel = over ? 'Over budget by' : 'Left to spend';
  const watch = s.lines
    .filter((l) => l.cat.type !== 'income' && (l.status === 'over' || l.status === 'near'))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 3);
  const recent = [...s.monthTxns].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5);
  const top = s.lines
    .filter((l) => l.cat.type !== 'income' && l.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .slice(0, 5);

  let mood = { text: 'Right on track', color: colors.good, bg: colors.goodBg };
  if (s.usedPct > 1) mood = { text: 'Over budget', color: colors.bad, bg: colors.badBg };
  else {
    // Bills land early in the month, so judge pace on everyday (variable) spending only.
    const v = s.byType.variable;
    const pace = v.budget > 0 ? v.actual / v.budget : 0;
    const elapsed = s.daysInMonth ? s.daysSoFar / s.daysInMonth : 0;
    if (s.isCurrent && pace > elapsed + 0.15) mood = { text: 'Everyday spending is running fast', color: colors.warn, bg: colors.warnBg };
    else if (s.isPast) mood = s.leftInBudget >= 0 ? { text: 'Finished under budget 🎉', color: colors.good, bg: colors.goodBg } : mood;
  }

  // Computer: summary, where it's going and top categories on the left; what's due, heads-up, goals and recent on the right.
  const summaryBlock = (
    <>
      {/* Income / Spent / Left over */}
      <View style={styles.trio}>
        <Card style={styles.mini}>
          <Text style={styles.miniLabel}>💰 Income</Text>
          <Text style={styles.miniVal} adjustsFontSizeToFit numberOfLines={1}>
            {money(s.income)}
          </Text>
          <Text style={styles.miniSub}>so far</Text>
          <View style={styles.planLine} />
          <Text style={styles.planVal} adjustsFontSizeToFit numberOfLines={1}>
            {money(s.incomeBudget)}
          </Text>
          <Text style={styles.miniSub}>planned</Text>
        </Card>
        <Card style={styles.mini}>
          <Text style={styles.miniLabel}>🧾 Spent</Text>
          <Text style={styles.miniVal} adjustsFontSizeToFit numberOfLines={1}>
            {money(s.spent)}
          </Text>
          <Text style={styles.miniSub}>so far</Text>
          <View style={styles.planLine} />
          <Text style={styles.planVal} adjustsFontSizeToFit numberOfLines={1}>
            {money(s.outBudget)}
          </Text>
          <Text style={styles.miniSub}>planned</Text>
        </Card>
        <Card style={[styles.mini, { backgroundColor: plannedLeft < 0 ? colors.badBg : colors.goodBg }]}>
          <Text style={styles.miniLabel}>🏆 Left over</Text>
          <Text style={[styles.miniVal, { color: s.leftOver < 0 ? colors.bad : colors.good }]} adjustsFontSizeToFit numberOfLines={1}>
            {money(s.leftOver)}
          </Text>
          <Text style={styles.miniSub}>so far</Text>
          <View style={styles.planLine} />
          <Text style={[styles.planVal, { color: plannedLeft < 0 ? colors.bad : colors.good }]} adjustsFontSizeToFit numberOfLines={1}>
            {money(plannedLeft)}
          </Text>
          <Text style={styles.miniSub}>planned</Text>
        </Card>
      </View>
      {plannedLeft < 0 && (
        <Text style={styles.planWarn}>Your plan spends {money(-plannedLeft)} more than you plan to earn. Adjust budgets on the Budget tab.</Text>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingHorizontal: 4 }}>
        <Pill label={mood.text} color={mood.color} bg={mood.bg} />
        {s.daysSoFar > 0 && <Text style={styles.avg}>  Avg {money(s.avgPerDay)}/day so far</Text>}
      </View>

      <PlanBanner />
      <InstallCard />
      <FinishSetup />
    </>
  );
  const dueBlock = (
    <>
      {/* Recurring: anything waiting for an OK, then what's coming in the next week (Pro) */}
      {pro ? <DueList heading /> : null}
      {pro ? <DebtDueList /> : null}
      {pro && upcoming.length > 0 && (
        <>
          <SectionTitle
            right={
              <Tap onPress={() => router.push('/recurring')}>
                <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 14 }}>See all</Text>
              </Tap>
            }
          >
            Coming up
          </SectionTitle>
          <Card style={{ paddingVertical: 2 }}>
            {upcoming.map((r, i) => (
              <RecurringRow key={r.id} r={r} first={i === 0} />
            ))}
          </Card>
        </>
      )}
    </>
  );
  const headsBlock = (
    <>
      {/* Heads up */}
      {watch.length > 0 && (
        <>
          <SectionTitle>Heads up</SectionTitle>
          <Card style={{ paddingVertical: 8 }}>
            {watch.map((l, i) => (
              <Tap key={l.cat.id} onPress={() => router.push({ pathname: '/category', params: { id: l.cat.id } })} style={[styles.watchRow, i > 0 && styles.divider]}>
                <EmojiBadge emoji={l.cat.emoji} tint={typeMeta[l.cat.type].tint} size={38} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.rowTitle}>{l.cat.name}</Text>
                  <Text style={[styles.rowSub, l.status === 'over' && { color: colors.bad, fontWeight: '700' }]}>
                    {money(l.actual)} of {money(l.budget)}
                  </Text>
                </View>
                <Pill
                  label={l.status === 'over' ? `${money(-l.left)} over` : `${money(l.left)} left`}
                  color={l.status === 'over' ? colors.bad : colors.warn}
                  bg={l.status === 'over' ? colors.badBg : colors.warnBg}
                />
              </Tap>
            ))}
          </Card>
        </>
      )}
    </>
  );
  // Nothing budgeted or spent yet (a brand-new budget): leave the section out instead of an empty heading.
  const anyType = typeOrder.some((k) => k !== 'income' && (s.byType[k].budget > 0 || s.byType[k].actual > 0));
  const typeBlock = !anyType ? null : (
    <>
      {/* By type */}
      <SectionTitle>Where it's going</SectionTitle>
      <HScroll style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
        {typeOrder
          .filter((k) => k !== 'income' && (s.byType[k].budget > 0 || s.byType[k].actual > 0))
          .map((k) => {
            const m = typeMeta[k];
            const v = s.byType[k];
            const pct = v.budget > 0 ? v.actual / v.budget : 0;
            return (
              <Tap key={k} onPress={() => router.navigate('/budget')} style={[styles.typeCard, { backgroundColor: m.tint }]}>
                <Text style={{ fontSize: 22 }}>{m.emoji}</Text>
                <Text style={[styles.typeName, { color: m.color }]}>{m.label}</Text>
                <Text style={[styles.typeVal, pct > 1 && { color: colors.bad }]}>{money(v.actual)}</Text>
                <Text style={[styles.typeSub, pct > 1 && { color: colors.bad, fontWeight: '700' }]}>of {money(v.budget)}</Text>
                <View style={{ marginTop: 10 }}>
                  <Bar pct={pct} color={pct > 1 ? colors.bad : m.color} height={6} track="rgba(255,255,255,0.8)" />
                </View>
              </Tap>
            );
          })}
      </HScroll>
    </>
  );
  const topBlock = (
    <>
      {/* Top categories */}
      {top.length > 0 && (
        <>
          <SectionTitle>Top categories</SectionTitle>
          <Card>
            {top.map((l, i) => (
              <View key={l.cat.id} style={[{ paddingVertical: 9 }, i > 0 && styles.divider]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                  <Text style={{ fontSize: 16, width: 28 }}>{l.cat.emoji}</Text>
                  <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                    {l.cat.name}
                  </Text>
                  <Text style={[styles.rowAmt, l.budget > 0 && l.status === 'over' && { color: colors.bad }]}>
                    {money(l.actual)}
                    {l.budget > 0 && <Text style={[styles.rowOf, l.status === 'over' && { color: colors.bad }]}> / {money(l.budget)}</Text>}
                  </Text>
                </View>
                {l.budget > 0 ? (
                  // How much of this category's own budget is used.
                  <Bar
                    pct={Math.min(1, l.actual / l.budget)}
                    color={l.status === 'over' ? colors.bad : l.status === 'near' ? colors.warn : typeMeta[l.cat.type].color}
                    height={6}
                  />
                ) : (
                  <Text style={styles.noBudget}>No budget set</Text>
                )}
                {l.budget > 0 && l.status === 'over' && <Text style={styles.overNote}>Over by {money(l.actual - l.budget)}</Text>}
              </View>
            ))}
          </Card>
        </>
      )}
    </>
  );
  const goalsBlock = (
    <>
      {/* Savings goals */}
      {pro && homeGoals.length > 0 && (
        <>
          <SectionTitle
            right={
              <Tap onPress={() => router.navigate('/goals')}>
                <Text style={styles.link}>See all</Text>
              </Tap>
            }
          >
            Goals
          </SectionTitle>
          {homeGoals.map((g) => (
            <GoalCard key={g.id} g={g} compact />
          ))}
        </>
      )}
    </>
  );
  const recentBlock = (
    <>
      {/* Recent */}
      <SectionTitle
        right={
          <Tap onPress={() => router.navigate('/activity')}>
            <Text style={styles.link}>See all</Text>
          </Tap>
        }
      >
        Recent
      </SectionTitle>
      <Card style={{ paddingVertical: 6 }}>
        {recent.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 26 }}>
            <Text style={{ fontSize: 34 }}>🌱</Text>
            <Text style={[styles.rowTitle, { marginTop: 8 }]}>Nothing logged this month</Text>
            <Text style={styles.rowSub}>Tap the + button to add your first one</Text>
          </View>
        ) : (
          recent.map((t, i) => (
            <View key={t.id} style={i > 0 ? styles.divider : undefined}>
              <TxnRow
                t={t}
                cat={s.lines.find((l) => l.cat.id === t.categoryId)?.cat}
                acct={accounts.find((a) => a.id === t.accountId)}
                showDate={shortDate(t.date)}
              />
            </View>
          ))
        )}
      </Card>
    </>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
      <LinearGradient
        colors={[colors.heroA, colors.heroB, colors.heroC]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { paddingTop: insets.top + 14 }]}
      >
        <View style={styles.blobA} />
        <View style={styles.blobB} />
        <View style={styles.helloRow}>
          <Text style={styles.hello}>
            {greeting()}{name ? `, ${name}` : ''} 👋
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {pro ? (
              <Tap onPress={() => router.push('/alerts')} style={styles.gear} accessibilityLabel={unread ? `Alerts, ${unread} new` : 'Alerts'}>
                <Text style={{ fontSize: 19 }}>🔔</Text>
                {unread > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unread > 9 ? '9+' : unread}</Text>
                  </View>
                ) : null}
              </Tap>
            ) : null}
            <Tap nativeID="tour-settings" onPress={() => router.navigate('/settings')} style={styles.gear} accessibilityLabel="Settings">
              <Icon name="gear" size={22} color="#fff" />
            </Tap>
          </View>
        </View>
        <View style={{ marginTop: 14, marginBottom: 18 }}>
          <MonthSwitcher light />
        </View>

        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <View nativeID="tour-left" style={{ alignSelf: 'flex-start' }}>
            <Text style={styles.heroLabel}>{heroLabel}</Text>
            <Text style={[styles.heroBig, over && { color: OVER_RED }]} adjustsFontSizeToFit numberOfLines={1}>
              {money(Math.abs(s.leftInBudget))}
            </Text>
            <Text style={styles.heroSub}>of {money(s.outBudget)} budgeted</Text>
            </View>
            {s.isCurrent && s.daysLeft > 0 && (
              <View nativeID="tour-perday" style={styles.safe}>
                <Text style={styles.safeBig}>{money(s.safePerDay)}/day</Text>
                <Text style={styles.safeSub}>safe to spend · {s.daysLeft} days left</Text>
              </View>
            )}
          </View>
          <Ring pct={s.usedPct} size={128} stroke={13} to={over ? tc('#FFB4B4') : tc('#CFC2FF')}>
            <Text style={styles.ringPct}>{Math.round(s.usedPct * 100)}%</Text>
            <Text style={styles.ringSub}>used</Text>
          </Ring>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        {wide ? (
          <View style={styles.cols}>
            <View style={styles.col}>
              {summaryBlock}
              {typeBlock}
              {topBlock}
            </View>
            <View style={styles.col}>
              {dueBlock}
              {headsBlock}
              {goalsBlock}
              {recentBlock}
            </View>
          </View>
        ) : (
          <>
            {summaryBlock}
            {dueBlock}
            {headsBlock}
            {typeBlock}
            {topBlock}
            {goalsBlock}
            {recentBlock}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: 'row', gap: 24, alignItems: 'flex-start' },
  col: { flex: 1, minWidth: 0 },
  hero: { paddingHorizontal: 22, paddingBottom: 30, borderBottomLeftRadius: 34, borderBottomRightRadius: 34, overflow: 'hidden' },
  blobA: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.08)', top: -90, right: -80 },
  blobB: { position: 'absolute', width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.06)', bottom: -70, left: -40 },
  helloRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#FF4D5E', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.9)' },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  hello: { color: 'rgba(255,255,255,0.9)', fontSize: 16, fontWeight: '600' },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.78)', fontSize: 14, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 46, fontWeight: '800', letterSpacing: -1.5, marginTop: 2 },
  heroSub: { color: 'rgba(255,255,255,0.72)', fontSize: 13, fontWeight: '500' },
  safe: { marginTop: 14, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  safeBig: { color: '#fff', fontSize: 17, fontWeight: '800' },
  safeSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '500', marginTop: 1 },
  ringPct: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  ringSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600', marginTop: -2 },
  body: { paddingHorizontal: 20, marginTop: -18 },
  trio: { flexDirection: 'row', gap: 10 },
  mini: { flex: 1, padding: 14, borderRadius: 20 },
  miniLabel: { fontSize: 12, color: colors.sub, fontWeight: '600' },
  miniVal: { fontSize: 19, fontWeight: '800', color: colors.ink, marginTop: 6, letterSpacing: -0.4 },
  miniSub: { fontSize: 11, color: colors.faint, marginTop: 2, fontWeight: '500' },
  planLine: { height: 1, backgroundColor: colors.line, marginVertical: 8 },
  planVal: { fontSize: 15, fontWeight: '800', color: colors.sub, letterSpacing: -0.3 },
  planWarn: { fontSize: 13, color: colors.bad, fontWeight: '600', marginTop: 10, marginHorizontal: 4, lineHeight: 18 },
  avg: { fontSize: 13, color: colors.sub, fontWeight: '500' },
  watchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  rowAmt: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowOf: { fontSize: 13, fontWeight: '500', color: colors.faint },
  noBudget: { fontSize: 12, color: colors.faint, fontWeight: '600' },
  overNote: { fontSize: 12, color: colors.bad, fontWeight: '700', marginTop: 4 },
  typeCard: { width: 132, borderRadius: 22, padding: 14, marginRight: 10 },
  typeName: { fontSize: 13, fontWeight: '700', marginTop: 8 },
  typeVal: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 2, letterSpacing: -0.4 },
  typeSub: { fontSize: 12, color: colors.sub, fontWeight: '500' },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
});
