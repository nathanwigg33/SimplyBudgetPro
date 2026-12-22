import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { goalLine, useGoalStatus } from '../components/GoalCard';
import { Icon } from '../components/Icon';
import { RecurringRow } from '../components/RecurringBits';
import { TxnRow } from '../components/TxnRow';
import { Ring, Tap, tap } from '../components/ui';
import { fromISO, money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc, textOn } from '../lib/theme';
import { Goal } from '../lib/types';
import { withPro } from '../components/ProLock';

/** One goal: progress, what it needs, add or take out money, and its history. */
function GoalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const g = useStore((s) => s.goals.find((x) => x.id === id));
  if (!g) return null;
  return <GoalBody g={g} />;
}

function GoalBody({ g }: { g: Goal }) {
  const s = useStore();
  const { st, autoMonthly, auto } = useGoalStatus(g);
  const c = tc(g.color);
  const history = s.txns.filter((t) => t.goalId === g.id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const linkedName =
    g.mode === 'account' && g.linked
      ? g.linked.type === 'account'
        ? s.accounts.find((x) => x.id === g.linked!.id)?.name
        : s.worthItems.find((x) => x.id === g.linked!.id)?.name
      : undefined;
  const cat = g.countInBudget ? s.categories.find((x) => x.id === g.categoryId) : undefined;
  const celebrate = st.done && !g.celebrated && !g.archived;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title} numberOfLines={1}>
          {g.emoji} {g.name}
        </Text>
        <Tap onPress={() => router.push({ pathname: '/goal-edit', params: { id: g.id } })} style={styles.editBtn}>
          <Text style={styles.editText}>Edit</Text>
        </Tap>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        {celebrate && (
          <View style={styles.party}>
            <Text style={styles.confetti}>🎉 🎊 ✨ 🎉 🎊</Text>
            <Text style={styles.partyTitle}>You did it!</Text>
            <Text style={styles.partyText}>
              You saved {money(g.target)} for {g.name}. That took real discipline.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Tap
                onPress={() => {
                  tap('success');
                  s.saveGoal({ ...g, celebrated: true });
                }}
                style={[styles.partyBtn, { backgroundColor: colors.card }]}
              >
                <Text style={[styles.partyBtnText, { color: colors.ink }]}>Keep saving</Text>
              </Tap>
              <Tap
                onPress={() => {
                  tap('success');
                  s.saveGoal({ ...g, celebrated: true, archived: true });
                  router.back();
                }}
                style={[styles.partyBtn, { backgroundColor: colors.good }]}
              >
                <Text style={[styles.partyBtnText, { color: '#fff' }]}>Mark done</Text>
              </Tap>
            </View>
          </View>
        )}

        <View style={styles.hero}>
          <Ring pct={st.pct} size={150} stroke={14} track={colors.track} from={c} to={c}>
            <Text style={styles.ringPct}>{Math.round(st.pct * 100)}%</Text>
            <Text style={styles.ringSub}>saved</Text>
          </Ring>
          <Text style={styles.saved}>{money(st.saved, { cents: true })}</Text>
          <Text style={styles.of}>
            of {money(g.target)}
            {g.by ? ` by ${fromISO(g.by).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}` : ''}
          </Text>
          <Text style={[styles.line, st.behind && { color: colors.warnInk }]}>{goalLine(g, st, autoMonthly)}</Text>
        </View>

        <View style={styles.btns}>
          <Tap onPress={() => router.push({ pathname: '/goal-move', params: { id: g.id, dir: 'in' } })} style={[styles.btn, { backgroundColor: colors.brand }]}>
            <Text style={[styles.btnText, { color: textOn(colors.brand) }]}>＋ Add money</Text>
          </Tap>
          <Tap onPress={() => router.push({ pathname: '/goal-move', params: { id: g.id, dir: 'out' } })} style={[styles.btn, { backgroundColor: colors.card }]}>
            <Text style={[styles.btnText, { color: colors.ink }]}>Withdraw</Text>
          </Tap>
        </View>

        <View style={styles.facts}>
          <Fact label="Where it is" value={g.mode === 'account' ? `${linkedName ?? 'Account'}${(g.share ?? 100) < 100 ? ` (${g.share}%)` : ''}` : 'Its own total'} />
          <Fact label="Budget" value={g.countInBudget ? `Counts in ${cat?.name ?? 'savings'}` : 'Not counted'} />
          <Fact label="Left to save" value={money(st.left, { cents: true })} last />
        </View>

        <Text style={styles.section}>Automatic contribution</Text>
        {auto ? (
          <View style={styles.card}>
            <RecurringRow r={auto} first />
          </View>
        ) : (
          <Tap onPress={() => router.push({ pathname: '/goal-edit', params: { id: g.id } })} style={styles.setup}>
            <Text style={styles.setupText}>🔁 Set up automatic contributions</Text>
          </Tap>
        )}

        <Text style={styles.section}>History</Text>
        {history.length ? (
          <View style={styles.card}>
            {history.map((t, i) => (
              <View key={t.id} style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }}>
                <TxnRow t={t} cat={s.categories.find((x) => x.id === t.categoryId)} acct={s.accounts.find((a) => a.id === t.accountId)} showDate={fromISO(t.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} />
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.empty}>
            {g.mode === 'account' ? `Money that lands in ${linkedName ?? 'the account'} counts toward this goal. Use Add money to move some in.` : 'Nothing added yet. Tap Add money to start.'}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

function Fact({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.fact, !last && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink, flex: 1, textAlign: 'center' },
  editBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  editText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  party: { backgroundColor: colors.goodBg, borderRadius: 22, padding: 18, alignItems: 'center', marginBottom: 16 },
  confetti: { fontSize: 26, letterSpacing: 4 },
  partyTitle: { fontSize: 24, fontWeight: '800', color: colors.ink, marginTop: 6 },
  partyText: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4, lineHeight: 20 },
  partyBtn: { flex: 1, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  partyBtnText: { fontSize: 15, fontWeight: '800' },
  hero: { backgroundColor: colors.card, borderRadius: 24, alignItems: 'center', paddingVertical: 22, paddingHorizontal: 16 },
  ringPct: { fontSize: 30, fontWeight: '800', color: colors.ink },
  ringSub: { fontSize: 12, fontWeight: '700', color: colors.sub },
  saved: { fontSize: 30, fontWeight: '800', color: colors.ink, marginTop: 14, letterSpacing: -0.8 },
  of: { fontSize: 14, color: colors.sub, marginTop: 2 },
  line: { fontSize: 14, fontWeight: '700', color: colors.ink, marginTop: 12, textAlign: 'center' },
  btns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btn: { flex: 1, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 16, fontWeight: '800' },
  facts: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 16, marginTop: 14 },
  fact: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 13, gap: 12 },
  factLabel: { fontSize: 14, color: colors.sub },
  factValue: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  section: { fontSize: 13, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 22, marginBottom: 8 },
  card: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14 },
  setup: { backgroundColor: colors.card, borderRadius: 16, height: 50, alignItems: 'center', justifyContent: 'center' },
  setupText: { fontSize: 15, fontWeight: '700', color: colors.brand },
  empty: { fontSize: 14, color: colors.sub, lineHeight: 20 },
});

export default withPro(GoalScreen, 'goals', { modal: true });
