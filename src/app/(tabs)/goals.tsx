import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalTile } from '../../components/GoalCard';
import { Tap } from '../../components/ui';
import { money } from '../../lib/format';
import { goalSaved } from '../../lib/goals';
import { useStore } from '../../lib/store';
import { colors, tc } from '../../lib/theme';
import { withPro } from '../../components/ProLock';

/** Savings goals: a header with the total, then a grid of goal rings. */
function GoalsTab() {
  useFirstVisitGuide('goals');
  const insets = useSafeAreaInsets();
  const s = useStore();
  const goals = s.goals.filter((g) => !g.archived);
  const done = s.goals.filter((g) => g.archived);
  const saved = goals.reduce((a, g) => a + Math.max(0, goalSaved(g, s)), 0);
  const target = goals.reduce((a, g) => a + g.target, 0);
  const pct = target > 0 ? Math.min(1, saved / target) : 0;
  const reached = goals.filter((g) => goalSaved(g, s) >= g.target - 0.005).length;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.titleRow}>
          <Text style={styles.h1}>Goals</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <GuideButton id="goals" light />
            <Tap nativeID="g-goals-add" onPress={() => router.push('/goal-edit')} style={styles.addBtn} accessibilityLabel="Add a goal">
              <Text style={styles.addText}>＋ New goal</Text>
            </Tap>
          </View>
        </View>
        {goals.length > 0 ? (
          <View nativeID="g-goals-total">
            <Text style={styles.eyebrow}>
              Saving toward {goals.length === 1 ? '1 goal' : `${goals.length} goals`}
              {reached ? ` · ${reached} reached 🎉` : ''}
            </Text>
            <Text style={styles.big}>
              {money(saved)}
              <Text style={styles.bigOf}> of {money(target)}</Text>
            </Text>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${pct * 100}%` }]} />
            </View>
            <Text style={styles.barText}>{Math.round(pct * 100)}% of the way there</Text>
          </View>
        ) : (
          <Text style={styles.eyebrow}>Put money aside for the things you want</Text>
        )}
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, marginTop: -22 }}>
        {goals.length === 0 ? (
          <View nativeID="g-goals-empty" style={styles.empty}>
            <Text style={{ fontSize: 46 }}>🎯</Text>
            <Text style={styles.emptyT}>Save for something</Text>
            <Text style={styles.emptyS}>An emergency fund, a trip, a new car. Set an amount and a date, and see how much to put away each month.</Text>
            <View style={styles.ideas}>
              {['🛡️ Emergency fund', '🏖️ Vacation', '🚗 New car', '🎄 Christmas'].map((x) => (
                <Text key={x} style={styles.idea}>
                  {x}
                </Text>
              ))}
            </View>
            <Tap onPress={() => router.push('/goal-edit')} style={styles.bigBtn}>
              <Text style={styles.bigBtnText}>＋ Add your first goal</Text>
            </Tap>
          </View>
        ) : (
          <View nativeID="g-goals-grid" style={styles.grid}>
            {goals.map((g) => (
              <GoalTile key={g.id} g={g} />
            ))}
            {/* A friendly spot for the next goal, so the grid always ends neatly */}
            <Tap onPress={() => router.push('/goal-edit')} style={[styles.newTile, goals.length % 2 === 0 && styles.newWide]} accessibilityLabel="New goal">
              <View style={styles.newCircle}>
                <Text style={styles.newPlus}>＋</Text>
              </View>
              <Text style={[styles.newText, goals.length % 2 === 0 && { marginTop: 0 }]}>New goal</Text>
            </Tap>
          </View>
        )}

        {done.length > 0 && (
          <>
            <Text style={styles.section}>🏆 Completed</Text>
            <View style={styles.doneWrap}>
              {done.map((g) => (
                <Tap key={g.id} onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })} style={[styles.donePill, { borderColor: tc(g.color) + '55' }]}>
                  <Text style={{ fontSize: 16 }}>{g.emoji}</Text>
                  <Text style={styles.doneName} numberOfLines={1}>
                    {g.name}
                  </Text>
                  <Text style={styles.doneAmt}>{money(g.target)}</Text>
                </Tap>
              ))}
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const white = (a: number) => `rgba(255,255,255,${a})`;
const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 42, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -1 },
  addBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: white(0.2), alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, fontWeight: '800', color: '#fff' },
  eyebrow: { color: white(0.85), fontSize: 14, fontWeight: '700', marginTop: 16 },
  big: { color: '#fff', fontSize: 36, fontWeight: '800', letterSpacing: -1.2, marginTop: 4 },
  bigOf: { fontSize: 16, fontWeight: '600', color: white(0.8), letterSpacing: 0 },
  bar: { height: 10, borderRadius: 5, backgroundColor: white(0.22), overflow: 'hidden', marginTop: 12 },
  barFill: { height: '100%', borderRadius: 5, backgroundColor: '#fff' },
  barText: { color: white(0.85), fontSize: 12, fontWeight: '700', marginTop: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  newTile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 120,
    borderRadius: 24,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    paddingVertical: 16,
  },
  newWide: { width: '100%', minHeight: 64, flexDirection: 'row', gap: 10 },
  newCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  newPlus: { fontSize: 18, fontWeight: '800', color: colors.brand },
  newText: { fontSize: 14, fontWeight: '800', color: colors.brand, marginTop: 6 },
  empty: { backgroundColor: colors.card, borderRadius: 26, alignItems: 'center', padding: 22 },
  emptyT: { fontSize: 19, fontWeight: '800', color: colors.ink, marginTop: 8 },
  emptyS: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4, lineHeight: 20 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 },
  idea: { fontSize: 13, fontWeight: '700', color: colors.ink, backgroundColor: colors.track, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, overflow: 'hidden' },
  bigBtn: { marginTop: 18, alignSelf: 'stretch', backgroundColor: colors.brand, borderRadius: 16, height: 50, alignItems: 'center', justifyContent: 'center' },
  bigBtnText: { fontSize: 16, fontWeight: '800', color: '#fff' },
  section: { fontSize: 13, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 24, marginBottom: 10 },
  doneWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  donePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 12, height: 40, borderWidth: 1.5, maxWidth: '100%' },
  doneName: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  doneAmt: { fontSize: 13, fontWeight: '800', color: colors.good },
});

export default withPro(GoalsTab, 'goals');
