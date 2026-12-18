import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { money } from '../lib/format';
import { colors, tc } from '../lib/theme';

/**
 * Top of the Calendar: the month in three bars — bills paid, income received, and spending
 * against the budget (with a marker for how far through the month we are).
 */
export function MonthGlance({ billsTotal, billsLeft, incomeIn, incomeExpected, spent, budget, monthPct, label }: { billsTotal: number; billsLeft: number; incomeIn: number; incomeExpected: number; spent: number; budget: number; monthPct?: number; label: string }) {
  const paid = Math.max(0, billsTotal - billsLeft);
  const over = budget > 0 && spent > budget;
  // Ahead of pace = spent a bigger share of the budget than the share of the month gone by.
  const pace = monthPct !== undefined && budget > 0 ? spent / budget - monthPct : undefined;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{label}</Text>
      <Bar
        emoji="🧾"
        name="Bills"
        value={billsTotal > 0 ? `${money(paid)} paid of ${money(billsTotal)}` : 'No bills this month'}
        note={billsTotal <= 0 ? '' : billsLeft > 0.5 ? `${money(billsLeft)} still to pay` : 'All paid ✓'}
        noteColor={billsLeft > 0.5 ? colors.bad : colors.good}
        pct={billsTotal > 0 ? paid / billsTotal : 0}
        color={tc('#E5484D')}
      />
      <Bar
        emoji="💵"
        name="Income"
        value={incomeExpected > 0 ? `${money(incomeIn)} of ${money(incomeExpected)}` : `${money(incomeIn)} received`}
        note={incomeExpected > 0 ? (incomeIn >= incomeExpected - 0.5 ? 'All in ✓' : `${money(incomeExpected - incomeIn)} still coming`) : ''}
        noteColor={incomeIn >= incomeExpected - 0.5 ? colors.good : colors.sub}
        pct={incomeExpected > 0 ? incomeIn / incomeExpected : incomeIn > 0 ? 1 : 0}
        color={tc('#16A36A')}
      />
      <Bar
        emoji="🛍"
        name="Everyday spending"
        value={budget > 0 ? `${money(spent)} of ${money(budget)}` : `${money(spent)} spent`}
        note={
          budget <= 0
            ? ''
            : over
              ? `Over by ${money(spent - budget)}`
              : pace === undefined
                ? `${money(budget - spent)} left`
                : pace > 0.05
                  ? `${money(budget - spent)} left · ahead of pace`
                  : `${money(budget - spent)} left · on track`
        }
        noteColor={over || (pace ?? 0) > 0.05 ? colors.bad : colors.good}
        pct={budget > 0 ? spent / budget : 0}
        color={over ? colors.bad : colors.brand}
        marker={monthPct}
        alert={over}
      />
      {monthPct !== undefined ? <Text style={styles.legend}>┃ marks how far through the month you are</Text> : null}
    </View>
  );
}

function Bar({ emoji, name, value, note, noteColor, pct, color, marker, alert }: { emoji: string; name: string; value: string; note: string; noteColor: string; pct: number; color: string; marker?: number; alert?: boolean }) {
  const w = `${Math.round(Math.min(1, Math.max(0, pct)) * 100)}%` as const;
  return (
    <View style={styles.bar}>
      <View style={styles.barHead}>
        <Text style={styles.barName}>
          {emoji} {name}
        </Text>
        <Text style={[styles.barVal, alert && { color: colors.bad }]} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: w, backgroundColor: color }]} />
        {marker !== undefined ? <View style={[styles.marker, { left: `${Math.round(marker * 100)}%` }]} /> : null}
      </View>
      {note ? <Text style={[styles.note, { color: noteColor }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, marginHorizontal: 16, marginTop: -30, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  title: { fontSize: 12, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.5 },
  bar: { marginTop: 14 },
  barHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  barName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  barVal: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: colors.sub },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.track, marginTop: 7, overflow: 'visible' },
  fill: { height: 10, borderRadius: 5 },
  marker: { position: 'absolute', top: -3, width: 2, height: 16, borderRadius: 1, backgroundColor: colors.ink, marginLeft: -1 },
  note: { fontSize: 12, fontWeight: '700', marginTop: 5 },
  legend: { fontSize: 11, color: colors.faint, marginTop: 12 },
});
