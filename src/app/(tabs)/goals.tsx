import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoalCard } from '../../components/GoalCard';
import { Card, Ring, Tap } from '../../components/ui';
import { money } from '../../lib/format';
import { goalSaved } from '../../lib/goals';
import { useStore } from '../../lib/store';
import { colors, textOn } from '../../lib/theme';

/** Savings goals: everything you're saving toward, and how close you are. */
export default function GoalsTab() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const goals = s.goals.filter((g) => !g.archived);
  const done = s.goals.filter((g) => g.archived);
  const saved = goals.reduce((a, g) => a + Math.max(0, goalSaved(g, s)), 0);
  const target = goals.reduce((a, g) => a + g.target, 0);
  const pct = target > 0 ? Math.min(1, saved / target) : 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 50 }}>
      <View style={styles.titleRow}>
        <Text style={styles.h1}>Goals</Text>
        <Tap onPress={() => router.push('/goal-edit')} style={styles.addBtn} accessibilityLabel="Add a goal">
          <Text style={styles.addText}>＋ Add</Text>
        </Tap>
      </View>

      {goals.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28, marginTop: 14 }}>
          <Text style={{ fontSize: 44 }}>🎯</Text>
          <Text style={styles.emptyT}>Save for something</Text>
          <Text style={styles.emptyS}>An emergency fund, a trip, a new car. Set an amount and a date, and see how much to put away each month.</Text>
          <Tap onPress={() => router.push('/goal-edit')} style={styles.bigBtn}>
            <Text style={[styles.bigBtnText, { color: textOn(colors.brand) }]}>＋ Add your first goal</Text>
          </Tap>
        </Card>
      ) : (
        <>
          <Card style={styles.summary}>
            <Ring pct={pct} size={86} stroke={10} track={colors.track} from={colors.brand} to={colors.brand2}>
              <Text style={styles.ringPct}>{Math.round(pct * 100)}%</Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={styles.sumLabel}>Saved toward {goals.length === 1 ? 'your goal' : `${goals.length} goals`}</Text>
              <Text style={styles.sumBig}>{money(saved)}</Text>
              <Text style={styles.sumSub}>of {money(target)}</Text>
            </View>
          </Card>
          <View style={{ marginTop: 14 }}>
            {goals.map((g) => (
              <GoalCard key={g.id} g={g} />
            ))}
          </View>
        </>
      )}

      {done.length > 0 && (
        <>
          <Text style={styles.section}>🏆 Completed</Text>
          {done.map((g) => (
            <GoalCard key={g.id} g={g} compact />
          ))}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  h1: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -1 },
  addBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  emptyT: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 8 },
  emptyS: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4, lineHeight: 20, paddingHorizontal: 8 },
  bigBtn: { marginTop: 16, alignSelf: 'stretch', backgroundColor: colors.brand, borderRadius: 16, height: 50, alignItems: 'center', justifyContent: 'center' },
  bigBtnText: { fontSize: 16, fontWeight: '800' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 14, padding: 16 },
  ringPct: { fontSize: 18, fontWeight: '800', color: colors.ink },
  sumLabel: { fontSize: 13, fontWeight: '700', color: colors.sub },
  sumBig: { fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.8, marginTop: 2 },
  sumSub: { fontSize: 13, color: colors.sub },
  section: { fontSize: 13, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 20, marginBottom: 10 },
});
