import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fromISO, money } from '../lib/format';
import { goalStatus, GoalStatus, perMonth } from '../lib/goals';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { Goal } from '../lib/types';
import { Ring, Tap } from './ui';

const monthYear = (ym: string) => fromISO(`${ym.slice(0, 7)}-01`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

/** One line about where a goal stands: reached, on track, or what it needs. */
export function goalLine(g: Goal, st: GoalStatus, autoMonthly: number) {
  if (st.done) return '🎉 Goal reached!';
  if (autoMonthly > 0 && st.eta) {
    if (g.by && st.behind) return `Adding ${money(autoMonthly)}/mo reaches it ${monthYear(st.eta)}, after your date. Needs ${money(st.perMonth ?? 0)}/mo.`;
    return `On track: ${money(autoMonthly)}/mo reaches it ${monthYear(st.eta)}`;
  }
  if (g.by && st.perMonth !== undefined) return `Save ${money(st.perMonth)}/mo to reach it by ${monthYear(g.by)}`;
  return `${money(st.left)} to go`;
}

/** A goal's progress and status, worked out from the store. */
export function useGoalStatus(g: Goal) {
  const s = useStore();
  const auto = s.recurring.find((r) => r.goalId === g.id && !r.paused);
  const autoMonthly = auto ? perMonth(auto.amount, auto.freq) : 0;
  return { st: goalStatus(g, s, autoMonthly), autoMonthly, auto };
}

export function GoalCard({ g, compact }: { g: Goal; compact?: boolean }) {
  const { st, autoMonthly } = useGoalStatus(g);
  const c = tc(g.color);
  return (
    <Tap onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })} style={[styles.card, compact && styles.compact]} accessibilityLabel={`${g.name} goal`}>
      <View style={styles.row}>
        <View style={[styles.emoji, { backgroundColor: c + '22' }]}>
          <Text style={{ fontSize: compact ? 20 : 24 }}>{g.emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.between}>
            <Text style={styles.name} numberOfLines={1}>
              {g.name}
            </Text>
            <Text style={[styles.pct, { color: st.done ? colors.good : c }]}>{Math.round(st.pct * 100)}%</Text>
          </View>
          <Text style={styles.amounts}>
            <Text style={styles.saved}>{money(st.saved)}</Text> of {money(g.target)}
          </Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={{ width: `${st.pct * 100}%`, height: '100%', borderRadius: 5, backgroundColor: st.done ? colors.good : c }} />
      </View>
      {!compact && <Text style={[styles.line, st.behind && { color: colors.warnInk }]}>{goalLine(g, st, autoMonthly)}</Text>}
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginBottom: 12 },
  compact: { padding: 12, marginBottom: 8, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  emoji: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  pct: { fontSize: 15, fontWeight: '800' },
  amounts: { fontSize: 13, color: colors.sub, marginTop: 2 },
  saved: { fontWeight: '800', color: colors.ink },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.track, overflow: 'hidden', marginTop: 12 },
  line: { fontSize: 13, color: colors.sub, marginTop: 8, fontWeight: '600' },
});

/** A square tile for the Goals grid: a ring in the goal's color with its emoji in the middle. */
export function GoalTile({ g }: { g: Goal }) {
  const { st, autoMonthly } = useGoalStatus(g);
  const c = tc(g.color);
  const chip = st.done
    ? { text: '🎉 Done', fg: colors.good, bg: colors.goodBg }
    : st.behind
      ? { text: 'Behind', fg: colors.warnInk, bg: colors.warnBg }
      : autoMonthly > 0
        ? { text: 'On track', fg: colors.good, bg: colors.goodBg }
        : g.by
          ? { text: `by ${fromISO(g.by).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}`, fg: c, bg: c + '1F' }
          : { text: `${money(st.left)} to go`, fg: colors.sub, bg: colors.track };
  return (
    <Tap onPress={() => router.push({ pathname: '/goal', params: { id: g.id } })} style={tile.card} accessibilityLabel={`${g.name} goal`}>
      <Ring pct={st.pct} size={88} stroke={9} track={c + '22'} from={st.done ? colors.good : c} to={st.done ? colors.good : c}>
        <Text style={{ fontSize: 30 }}>{g.emoji}</Text>
      </Ring>
      <Text style={tile.name} numberOfLines={1}>
        {g.name}
      </Text>
      <Text style={tile.saved} numberOfLines={1}>
        {money(st.saved)}
        <Text style={tile.of}> / {money(g.target)}</Text>
      </Text>
      <View style={tile.foot}>
        <Text style={[tile.pct, { color: st.done ? colors.good : c }]}>{Math.round(st.pct * 100)}%</Text>
        <Text style={[tile.chip, { color: chip.fg, backgroundColor: chip.bg }]} numberOfLines={1}>
          {chip.text}
        </Text>
      </View>
    </Tap>
  );
}

const tile = StyleSheet.create({
  card: { width: '48%', flexGrow: 1, backgroundColor: colors.card, borderRadius: 24, paddingVertical: 18, paddingHorizontal: 12, alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: colors.ink, marginTop: 12 },
  saved: { fontSize: 14, fontWeight: '800', color: colors.ink, marginTop: 2 },
  of: { fontSize: 12, fontWeight: '500', color: colors.faint },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  pct: { fontSize: 13, fontWeight: '800' },
  chip: { fontSize: 11, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
});
