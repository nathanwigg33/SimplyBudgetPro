import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { money } from '../lib/format';
import { colors, tc } from '../lib/theme';

const ord = (n: number) => `${n}${[11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

/**
 * Projected bank balance across the month (today onward): a line with a soft fill, a dashed $0 line
 * when it gets close, and the lowest point marked.
 */
export function BalanceChart({ points, daysInMonth, accountName }: { points: { day: number; balance: number }[]; daysInMonth: number; accountName: string }) {
  const [w, setW] = useState(0);
  if (points.length < 2) return null;
  const H = 120;
  const padX = 8;
  const top = 14;
  const bottom = 22;
  const vals = points.map((p) => p.balance);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const showZero = lo < Math.max(500, hi * 0.25);
  const yMin = showZero ? Math.min(0, lo) : lo - (hi - lo || hi || 1) * 0.15;
  const yMax = hi + (hi - yMin || 1) * 0.08;
  const x = (day: number) => padX + ((day - 1) / Math.max(1, daysInMonth - 1)) * (w - padX * 2);
  const y = (v: number) => top + (1 - (v - yMin) / (yMax - yMin || 1)) * (H - top - bottom);
  // Step line: the balance holds all day and changes overnight.
  let d = '';
  points.forEach((p, i) => {
    const px = x(p.day);
    const py = y(p.balance);
    if (i === 0) d = `M${px},${py}`;
    else d += ` H${px} V${py}`;
  });
  const lastX = x(points[points.length - 1].day);
  const area = `${d} V${H - bottom} H${x(points[0].day)} Z`;
  const minP = points.reduce((a, p) => (p.balance < a.balance ? p : a), points[0]);
  const bad = minP.balance < 0;
  const line = bad ? colors.bad : colors.brand;
  const ticks = [1, 8, 15, 22, daysInMonth];

  return (
    <View style={styles.card} onLayout={(e) => setW(e.nativeEvent.layout.width - 28)}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
        <Text style={styles.title}>📈 {accountName} balance</Text>
        <Text style={[styles.low, bad && { color: colors.bad }]}>
          Lowest {money(minP.balance)} on the {ord(minP.day)}
        </Text>
      </View>
      {w > 0 ? (
        <Svg width={w} height={H} style={{ marginTop: 6 }}>
          <Defs>
            <LinearGradient id="balFill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={line} stopOpacity={0.22} />
              <Stop offset="1" stopColor={line} stopOpacity={0.02} />
            </LinearGradient>
          </Defs>
          {showZero ? <Line x1={padX} x2={w - padX} y1={y(0)} y2={y(0)} stroke={tc('#E5484D')} strokeDasharray="4 4" strokeWidth={1} opacity={0.6} /> : null}
          <Path d={area} fill="url(#balFill)" />
          <Path d={d} stroke={line} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
          <Circle cx={x(points[0].day)} cy={y(points[0].balance)} r={4.5} fill={colors.card} stroke={line} strokeWidth={2.5} />
          <Circle cx={x(minP.day)} cy={y(minP.balance)} r={4} fill={bad ? colors.bad : colors.warn} />
          <Circle cx={lastX} cy={y(points[points.length - 1].balance)} r={3} fill={line} />
        </Svg>
      ) : (
        <View style={{ height: H }} />
      )}
      <View style={styles.axis}>
        {ticks.map((t) => (
          <Text key={t} style={styles.tick}>
            {t}
          </Text>
        ))}
      </View>
      {showZero ? <Text style={styles.zero}>- - - $0 line</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 14, marginTop: 14 },
  title: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
  low: { fontSize: 13, fontWeight: '700', color: colors.sub },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -16, paddingHorizontal: 2 },
  tick: { fontSize: 10, color: colors.faint, fontWeight: '600' },
  zero: { fontSize: 10, color: colors.bad, marginTop: 4, opacity: 0.7 },
});
