import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { Debt, monthLabel, Payoff } from '../lib/debt';
import { colors } from '../lib/theme';

/** Stacked bands, one per debt, shrinking month by month until everything is gone. */
export function DebtTimeline({ debts, plan }: { debts: Debt[]; plan: Payoff }) {
  const [w, setW] = useState(0);
  const H = 160;
  const months = plan.totals.length - 1;
  if (months < 1 || plan.never) return null;
  // Last to go at the bottom, first to go on top, so the top band disappears first.
  const keys = [...plan.order].reverse().filter((k) => plan.per[k]);
  const color = (k: string) => debts.find((d) => d.key === k)?.color ?? colors.faint;
  const step = Math.max(1, Math.ceil(months / 120));
  const idx: number[] = [];
  for (let i = 0; i <= months; i += step) idx.push(i);
  if (idx[idx.length - 1] !== months) idx.push(months);
  const max = plan.totals[0] || 1;
  const x = (i: number) => (i / months) * w;
  const y = (v: number) => H - (v / max) * (H - 6);

  const below = idx.map(() => 0);
  const bands = keys.map((k) => {
    const top = idx.map((i, j) => below[j] + (plan.per[k][i] ?? 0));
    const d =
      idx.map((i, j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)},${y(top[j]).toFixed(1)}`).join(' ') +
      ' ' +
      [...idx]
        .reverse()
        .map((i, j) => `L${x(i).toFixed(1)},${y(below[idx.length - 1 - j]).toFixed(1)}`)
        .join(' ') +
      ' Z';
    top.forEach((v, j) => (below[j] = v));
    return { k, d };
  });

  return (
    <View>
      <View style={{ height: H }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Line x1={0} x2={w} y1={H - 0.5} y2={H - 0.5} stroke={colors.line} strokeWidth={1} />
            {bands.map((b) => (
              <Path key={b.k} d={b.d} fill={color(b.k)} fillOpacity={0.85} stroke="#fff" strokeWidth={1} />
            ))}
          </Svg>
        )}
      </View>
      <View style={styles.axis}>
        <Text style={styles.axisText}>Now</Text>
        {months >= 6 && <Text style={styles.axisText}>{monthLabel(Math.round(months / 2))}</Text>}
        <Text style={[styles.axisText, { color: colors.good, fontWeight: '800' }]}>Debt-free {monthLabel(months)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 12, fontWeight: '600', color: colors.faint },
});
