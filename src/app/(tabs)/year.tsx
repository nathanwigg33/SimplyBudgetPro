import { HScroll } from '../../components/HScroll';
import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient as SvgGrad, Line, Path, Rect, Stop } from 'react-native-svg';
import { Icon } from '../../components/Icon';
import { Ring, Tap } from '../../components/ui';
import { money, shortDate } from '../../lib/format';
import { firstMonth } from '../../lib/review';
import { useStore } from '../../lib/store';
import { colors, tc, typeMeta } from '../../lib/theme';
import { CellStatus, MONTH_LETTERS, MONTH_SHORT, yearReview, YearMonth } from '../../lib/yearReview';
import { withPro } from '../../components/ProLock';

const IN = colors.good;
const OUT = tc('#F2711C');
const NET = colors.brand;
const CELL: Record<CellStatus, string> = {
  future: 'transparent',
  none: colors.track,
  under: tc('#3CC48A'),
  near: tc('#F5B83D'),
  over: colors.bad,
  unbudgeted: tc('#B9BDD0'),
};
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;
const mIdx = (k: string) => Number(k.slice(5)) - 1;

function useWidth() {
  const [w, setW] = useState(0);
  return [w, (e: LayoutChangeEvent) => setW(Math.round(e.nativeEvent.layout.width))] as const;
}

function Section({ title, right, children, pad = true }: { title: string; right?: React.ReactNode; children: React.ReactNode; pad?: boolean }) {
  return (
    <View nativeID={`g-sec-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`}>
      <View style={styles.sectionRow}>
        <Text style={styles.section}>{title}</Text>
        {right}
      </View>
      <View style={[styles.card, pad && { padding: 16 }]}>{children}</View>
    </View>
  );
}

function Legend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: i.color }]} />
          <Text style={styles.legendText}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

const LEFT = colors.brand;
const short$ = (n: number) => {
  const a = Math.abs(n);
  const t = a >= 1000 ? `$${(a / 1000).toFixed(a % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(a)}`;
  return n < 0 ? `−${t}` : t;
};
/** A round step for the dollar scale (1, 2, 2.5 or 5 × a power of ten). */
function niceStep(range: number, ticks = 4) {
  const raw = range / ticks;
  const pow = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}
/** A bar with rounded top corners only. */
function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(w / 2, h, 5);
  return `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h} Z`;
}

/** Income and spending side by side for each month, a line for what was left, and the tapped month's numbers. */
function InOutBars({ months, picked, onPick }: { months: YearMonth[]; picked: number; onPick: (i: number) => void }) {
  const [w, onLayout] = useWidth();
  const h = 190;
  const axisW = 40;
  const top = 8;
  const live = months.filter((m) => !m.future);
  // No money yet: a plain $0–$100 scale rather than $0.25 steps that all read “$1”.
  const hi = Math.max(0, ...live.map((m) => Math.max(m.income, m.spent, m.leftOver))) || 100;
  const lo = Math.min(0, ...live.map((m) => m.leftOver));
  const step = Math.max(1, niceStep(hi - lo));
  const maxV = Math.ceil(hi / step) * step;
  const minV = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = minV; v <= maxV + 0.001; v += step) ticks.push(v);
  const plotW = Math.max(0, w - axisW);
  const col = plotW / 12;
  const y = (v: number) => top + (1 - (v - minV) / (maxV - minV || 1)) * (h - top);
  const zero = y(0);
  const bw = Math.max(4, Math.min(12, col * 0.3));
  const cx = (i: number) => axisW + col * i + col / 2;
  const leftPts = months.map((m, i) => ({ i, m })).filter(({ m }) => !m.future && m.hasData);
  const line = leftPts.map(({ i, m }, k) => `${k ? 'L' : 'M'}${cx(i).toFixed(1)},${y(m.leftOver).toFixed(1)}`).join(' ');
  const m = months[picked];
  return (
    <View>
      <View onLayout={onLayout} style={{ height: h }}>
        {w > 0 && (
          <Svg width={w} height={h}>
            {ticks.map((t) => (
              <Line key={t} x1={axisW} x2={w} y1={y(t)} y2={y(t)} stroke={t === 0 ? tc('#D5D8E5') : colors.line} strokeWidth={t === 0 ? 1.5 : 1} strokeDasharray={t === 0 ? undefined : '3 4'} />
            ))}
            {picked >= 0 && <Rect x={axisW + col * picked + 1} y={0} width={col - 2} height={h} rx={8} fill={tc('#F1F0FF')} />}
            {months.map((mo, i) => {
              if (mo.future) return null;
              const x = cx(i);
              const ih = zero - y(mo.income);
              const oh = zero - y(mo.spent);
              return (
                <G key={mo.key} opacity={i === picked ? 1 : 0.8}>
                  <Path d={barPath(x - bw - 1, zero - ih, bw, ih)} fill={IN} />
                  <Path d={barPath(x + 1, zero - oh, bw, oh)} fill={OUT} />
                </G>
              );
            })}
            {leftPts.length > 1 && <Path d={line} stroke={LEFT} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />}
            {leftPts.map(({ i, m: mo }) => (
              <Circle key={mo.key} cx={cx(i)} cy={y(mo.leftOver)} r={i === picked ? 5 : 3.5} fill={colors.card} stroke={mo.leftOver < 0 ? colors.bad : LEFT} strokeWidth={2.5} />
            ))}
          </Svg>
        )}
        {/* Dollar scale */}
        {w > 0 &&
          ticks.map((t) => (
            <Text key={t} style={[styles.yTick, { top: y(t) - 7 }]}>
              {short$(t)}
            </Text>
          ))}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row', left: axisW }]}>
          {months.map((mo, i) => (
            <Tap key={mo.key} haptic={false} style={{ flex: 1 }} onPress={() => !mo.future && onPick(i)} accessibilityLabel={MONTH_SHORT[i]} />
          ))}
        </View>
      </View>
      <View style={[styles.axis, { marginLeft: axisW }]}>
        {MONTH_LETTERS.map((l, i) => (
          <Text key={i} style={[styles.axisText, i === picked && { color: colors.brand, fontWeight: '800' }, months[i].future && { opacity: 0.4 }]}>
            {l}
          </Text>
        ))}
      </View>
      <Text style={styles.pickedTitle}>
        {MONTH_SHORT[picked]} {m.key.slice(0, 4)}
        {!m.hasData ? ' · no activity' : ''}
      </Text>
      <View style={styles.pickedRow}>
        <View style={[styles.pickedBox, { backgroundColor: tc('#E8F7EF') }]}>
          <Text style={[styles.pickedLabel, { color: IN }]}>Money in</Text>
          <Text style={styles.pickedVal} numberOfLines={1} adjustsFontSizeToFit>
            {money(m.income)}
          </Text>
        </View>
        <View style={[styles.pickedBox, { backgroundColor: tc('#FEF0E6') }]}>
          <Text style={[styles.pickedLabel, { color: OUT }]}>Money out</Text>
          <Text style={styles.pickedVal} numberOfLines={1} adjustsFontSizeToFit>
            {money(m.spent)}
          </Text>
        </View>
        <View style={[styles.pickedBox, { backgroundColor: m.leftOver < 0 ? colors.badBg : tc('#EFEDFF') }]}>
          <Text style={[styles.pickedLabel, { color: m.leftOver < 0 ? colors.bad : LEFT }]}>Left over</Text>
          <Text style={[styles.pickedVal, m.leftOver < 0 && { color: colors.bad }]} numberOfLines={1} adjustsFontSizeToFit>
            {money(m.leftOver)}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Net worth at the end of each month. */
function NetLine({ months }: { months: YearMonth[] }) {
  const [w, onLayout] = useWidth();
  const h = 130;
  const pts = months.map((m, i) => ({ i, v: m.net })).filter((p): p is { i: number; v: number } => p.v !== undefined);
  const vals = pts.map((p) => p.v);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || Math.max(1, Math.abs(max) * 0.1);
  const col = w / 12;
  const x = (i: number) => col * i + col / 2;
  const y = (v: number) => 10 + (1 - (v - min) / span) * (h - 24);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = pts.length > 1 ? `${line} L${x(pts[pts.length - 1].i)},${h} L${x(pts[0].i)},${h} Z` : '';
  return (
    <View>
      <View onLayout={onLayout} style={{ height: h }}>
        {w > 0 && pts.length > 0 && (
          <Svg width={w} height={h}>
            <Defs>
              <SvgGrad id="yr-net" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={NET} stopOpacity={0.2} />
                <Stop offset="1" stopColor={NET} stopOpacity={0} />
              </SvgGrad>
            </Defs>
            {area ? <Path d={area} fill="url(#yr-net)" /> : null}
            {pts.length > 1 && <Path d={line} stroke={NET} strokeWidth={2.5} fill="none" strokeLinejoin="round" />}
            {pts.map((p) => (
              <Circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={3.5} fill={colors.card} stroke={NET} strokeWidth={2} />
            ))}
          </Svg>
        )}
      </View>
      <View style={styles.axis}>
        {MONTH_LETTERS.map((l, i) => (
          <Text key={i} style={styles.axisText}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** The year's spending by kind of category. */
function Donut({ parts }: { parts: { type: keyof typeof typeMeta; value: number }[] }) {
  const size = 150;
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let offset = 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
          {parts.map((p) => {
            const len = (p.value / total) * c;
            const el = (
              <Circle
                key={p.type}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={typeMeta[p.type].color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${Math.max(0, len - 2)} ${c}`}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            );
            offset += len;
            return el;
          })}
        </Svg>
        <Text style={styles.donutLabel}>Total out</Text>
        <Text style={styles.donutVal} numberOfLines={1} adjustsFontSizeToFit>
          {money(total)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 9 }}>
        {parts.map((p) => (
          <View key={p.type} style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
              <View style={[styles.legendDot, { backgroundColor: typeMeta[p.type].color }]} />
              <Text style={styles.donutName} numberOfLines={1}>
                {typeMeta[p.type].label}
              </Text>
            </View>
            <Text style={styles.donutPct}>{Math.round((p.value / total) * 100)}%</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Year review: the year at a glance, then each month side by side. */
function YearTab() {
  useFirstVisitGuide('year');
  const insets = useSafeAreaInsets();
  const categories = useStore((s) => s.categories);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const accounts = useStore((s) => s.accounts);
  const worthItems = useStore((s) => s.worthItems);
  const snapshots = useStore((s) => s.snapshots);
  const warnAt = useStore((s) => s.warnAt);

  const now = new Date();
  const thisYear = now.getFullYear();
  const [year, setYear] = useState(thisYear);
  const firstYear = useMemo(() => Number(firstMonth({ txns, snapshots }).slice(0, 4)), [txns, snapshots]);
  const y = useMemo(
    () => yearReview(year, { categories, txns, transfers, accounts, worthItems, snapshots, warnAt }),
    [year, categories, txns, transfers, accounts, worthItems, snapshots, warnAt],
  );
  const lastWithData = Math.max(0, ...y.months.map((m, i) => (m.hasData ? i : -1)));
  const [pickedRaw, setPicked] = useState<number | null>(null);
  const picked = pickedRaw ?? (year === thisYear ? now.getMonth() : lastWithData);
  const kept = y.total.leftOver >= 0;
  const rate = y.total.income > 0 ? Math.max(0, y.total.leftOver) / y.total.income : 0;
  const netChange = y.netStart !== undefined && y.netEnd !== undefined ? y.netEnd - y.netStart : undefined;
  const shown = y.months.filter((m) => !m.future);
  const changeYear = (d: number) => {
    setYear(year + d);
    setPicked(null);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <View style={{ position: 'absolute', right: 16, top: insets.top + 10, zIndex: 2 }}>
          <GuideButton id="year" light />
        </View>
        <Text style={styles.eyebrow}>YEARLY REVIEW</Text>
        <View nativeID="g-year-row" style={styles.yearRow}>
          <Tap onPress={() => year > firstYear && changeYear(-1)} style={[styles.arrow, year <= firstYear && { opacity: 0.35 }]} accessibilityLabel="Previous year">
            <View style={{ transform: [{ rotate: '180deg' }] }}>
              <Icon name="chevron" size={20} color="#fff" />
            </View>
          </Tap>
          <View style={{ alignItems: 'center', flex: 1 }}>
            <Text style={styles.year}>{year}</Text>
            <View style={styles.statusPill}>
              <Text style={styles.statusText}>{year === thisYear ? `So far · month ${now.getMonth() + 1} of 12` : '✓ Final'}</Text>
            </View>
          </View>
          <Tap onPress={() => year < thisYear && changeYear(1)} style={[styles.arrow, year >= thisYear && { opacity: 0.35 }]} accessibilityLabel="Next year">
            <Icon name="chevron" size={20} color="#fff" />
          </Tap>
        </View>
      </LinearGradient>

      <View style={{ paddingHorizontal: 16, marginTop: -26 }}>
        {!y.hasAny ? (
          <View style={[styles.card, { alignItems: 'center', paddingVertical: 34, paddingHorizontal: 20 }]}>
            <Text style={{ fontSize: 44 }}>📆</Text>
            <Text style={styles.emptyTitle}>Nothing logged in {year}</Text>
          </View>
        ) : (
          <>
            {/* Year summary */}
            <LinearGradient colors={kept ? [tc('#0B9466'), tc('#1FBF7F')] : [tc('#C9303A'), tc('#F0606A')]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.summary}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sumEyebrow}>{kept ? `🎉 Kept in ${year}${year === thisYear ? ' so far' : ''}` : `⚠️ Overspent in ${year}`}</Text>
                  <Text style={styles.sumBig} numberOfLines={1} adjustsFontSizeToFit>
                    {money(Math.abs(y.total.leftOver))}
                  </Text>
                </View>
                {y.total.income > 0 && (
                  <Ring pct={rate} size={84} stroke={9} track="rgba(255,255,255,0.22)" from="#FFFFFF" to={tc('#D7FBE8')}>
                    <Text style={styles.ringPct}>{Math.round(rate * 100)}%</Text>
                    <Text style={styles.ringSub}>kept</Text>
                  </Ring>
                )}
              </View>
              <View style={styles.sumSplit}>
                {[
                  ['Money in', y.total.income],
                  ['Money out', y.total.spent],
                  ['Saved', y.total.saved],
                ].map(([label, v], i) => (
                  <React.Fragment key={label as string}>
                    {i > 0 && <View style={styles.splitDivider} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.splitLabel}>{label}</Text>
                      <Text style={styles.splitVal} numberOfLines={1} adjustsFontSizeToFit>
                        {money(v as number)}
                      </Text>
                    </View>
                  </React.Fragment>
                ))}
              </View>
            </LinearGradient>

            {/* Quick stats */}
            <View nativeID="g-year-stats" style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>📈 Net worth</Text>
                <Text style={[styles.statVal, netChange !== undefined && { color: netChange >= 0 ? colors.good : colors.bad }]} numberOfLines={1} adjustsFontSizeToFit>
                  {netChange !== undefined ? signed(netChange) : '—'}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>⭐ Best month</Text>
                <Text style={styles.statVal} numberOfLines={1}>
                  {y.best ? MONTH_SHORT[mIdx(y.best)] : '—'}
                </Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statLabel}>📅 Avg out</Text>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>
                  {money(y.total.spent / Math.max(1, y.months.filter((m) => m.hasData).length))}
                </Text>
              </View>
            </View>

            {/* In vs out */}
            <Section title="Money in vs out" right={<Legend items={[{ color: IN, label: 'In' }, { color: OUT, label: 'Out' }, { color: colors.brand, label: 'Left over' }]} />}>
              <InOutBars months={y.months} picked={picked} onPick={setPicked} />
            </Section>

            {/* Month by month */}
            <Section title="Month by month" pad={false}>
              <View style={[styles.tr, styles.thead]}>
                <Text style={[styles.th, styles.tMonth]}>Month</Text>
                <Text style={styles.th}>In</Text>
                <Text style={styles.th}>Out</Text>
                <Text style={styles.th}>Left</Text>
                <Text style={styles.th}>Saved</Text>
              </View>
              {shown.map((m) => {
                const i = mIdx(m.key);
                const mark = m.key === y.best ? ' ⭐' : m.key === y.worst ? ' ⚠️' : '';
                return (
                  <View key={m.key} style={[styles.tr, styles.trLine, i === picked && { backgroundColor: tc('#F6F5FF') }]}>
                    <Text style={[styles.td, styles.tMonth, { fontWeight: '700' }]}>
                      {MONTH_SHORT[i]}
                      {mark}
                    </Text>
                    {m.hasData ? (
                      <>
                        <Text style={styles.td}>{money(m.income)}</Text>
                        <Text style={styles.td}>{money(m.spent)}</Text>
                        <Text style={[styles.td, { color: m.leftOver >= 0 ? colors.good : colors.bad, fontWeight: '800' }]}>{money(m.leftOver)}</Text>
                        <Text style={styles.td}>{money(m.saved)}</Text>
                      </>
                    ) : (
                      <Text style={[styles.td, { flex: 4, color: colors.faint, textAlign: 'center' }]}>No activity</Text>
                    )}
                  </View>
                );
              })}
              <View style={[styles.tr, styles.tfoot]}>
                <Text style={[styles.td, styles.tMonth, { fontWeight: '800' }]}>Total</Text>
                <Text style={[styles.td, styles.bold]}>{money(y.total.income)}</Text>
                <Text style={[styles.td, styles.bold]}>{money(y.total.spent)}</Text>
                <Text style={[styles.td, styles.bold, { color: y.total.leftOver >= 0 ? colors.good : colors.bad }]}>{money(y.total.leftOver)}</Text>
                <Text style={[styles.td, styles.bold]}>{money(y.total.saved)}</Text>
              </View>
              {y.best && <Text style={styles.tableNote}>⭐ most left over · ⚠️ least left over</Text>}
            </Section>

            {/* Net worth */}
            <Section
              title="Net worth"
              right={netChange !== undefined ? <Text style={[styles.headVal, { color: netChange >= 0 ? colors.good : colors.bad }]}>{signed(netChange)}</Text> : undefined}
            >
              {y.months.some((m) => m.net !== undefined) ? (
                <>
                  {y.netStart !== undefined && y.netEnd !== undefined && (
                    <Text style={[styles.note, { marginBottom: 8 }]}>
                      {money(y.netStart)} → {money(y.netEnd)}
                      {y.netSince ? ` · tracking since ${shortDate(y.netSince)}` : ''}
                    </Text>
                  )}
                  <NetLine months={y.months} />
                </>
              ) : (
                <Text style={styles.note}>Net worth wasn’t tracked yet in {year}.</Text>
              )}
            </Section>

            {/* Where it went */}
            {y.donut.length > 0 && (
              <Section title="Where the money went">
                <Donut parts={y.donut} />
              </Section>
            )}

            {/* Budget heat grid */}
            {y.cats.length > 0 && (
              <Section title="Budget by month">
                <Legend
                  items={[
                    { color: CELL.under, label: 'On budget' },
                    { color: CELL.near, label: 'Close' },
                    { color: CELL.over, label: 'Over' },
                    { color: CELL.unbudgeted, label: 'No budget' },
                  ]}
                />
                <View style={[styles.gridRow, { marginTop: 12 }]}>
                  <View style={styles.gridName} />
                  {MONTH_LETTERS.map((l, i) => (
                    <Text key={i} style={styles.gridHead}>
                      {l}
                    </Text>
                  ))}
                </View>
                {y.cats.map((c) => (
                  <View key={c.cat.id} style={styles.gridRow}>
                    <Text style={styles.gridName} numberOfLines={1}>
                      {c.cat.emoji} {c.cat.name}
                    </Text>
                    {c.cells.map((cell, i) => (
                      <View key={i} style={styles.gridCellWrap}>
                        <View style={[styles.gridCell, { backgroundColor: CELL[cell.status] }, cell.status === 'future' && styles.gridFuture]} />
                      </View>
                    ))}
                  </View>
                ))}
              </Section>
            )}

            {/* Categories by month */}
            {y.cats.length > 0 && (
              <Section title="Categories by month" right={<Text style={styles.hint}>Swipe →</Text>} pad={false}>
                <View style={{ flexDirection: 'row' }}>
                  <View style={styles.fixedCol}>
                    <Text style={[styles.cth, { textAlign: 'left' }]}>Category</Text>
                    {y.cats.map((c) => (
                      <Text key={c.cat.id} style={[styles.ctd, styles.ctName]} numberOfLines={1}>
                        {c.cat.emoji} {c.cat.name}
                      </Text>
                    ))}
                  </View>
                  <HScroll contentOffset={{ x: Math.max(0, (picked - 3) * 74), y: 0 }}>
                    <View>
                      <View style={{ flexDirection: 'row' }}>
                        {MONTH_SHORT.map((m, i) => (
                          <Text key={m} style={[styles.cth, styles.cCol, y.months[i].future && { color: colors.faint }]}>
                            {m}
                          </Text>
                        ))}
                        <Text style={[styles.cth, styles.cCol, { color: colors.ink }]}>Total</Text>
                      </View>
                      {y.cats.map((c) => (
                        <View key={c.cat.id} style={{ flexDirection: 'row' }}>
                          {c.cells.map((cell, i) => (
                            <Text key={i} style={[styles.ctd, styles.cCol, cell.status === 'over' && { color: colors.bad, fontWeight: '800' }, (cell.status === 'none' || cell.status === 'future') && { color: colors.faint }]}>
                              {cell.status === 'future' ? '' : cell.actual ? money(cell.actual) : '—'}
                            </Text>
                          ))}
                          <Text style={[styles.ctd, styles.cCol, { fontWeight: '800' }]}>{money(c.total)}</Text>
                        </View>
                      ))}
                    </View>
                  </HScroll>
                </View>
              </Section>
            )}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const white = (a: number) => `rgba(255,255,255,${a})`;
const ROW = 40;
const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  eyebrow: { color: white(0.75), fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textAlign: 'center' },
  yearRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  arrow: { width: 42, height: 42, borderRadius: 21, backgroundColor: white(0.18), alignItems: 'center', justifyContent: 'center' },
  year: { color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: -0.8 },
  statusPill: { marginTop: 6, backgroundColor: white(0.2), paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  statusText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 8 },

  summary: { borderRadius: 24, padding: 18 },
  sumEyebrow: { color: white(0.92), fontSize: 14, fontWeight: '700' },
  sumBig: { color: '#fff', fontSize: 38, fontWeight: '800', letterSpacing: -1.2, marginTop: 2 },
  sumSplit: { flexDirection: 'row', alignItems: 'center', marginTop: 14, backgroundColor: white(0.16), borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  splitDivider: { width: 1, alignSelf: 'stretch', backgroundColor: white(0.25), marginHorizontal: 10 },
  splitLabel: { color: white(0.8), fontSize: 11, fontWeight: '700' },
  splitVal: { color: '#fff', fontSize: 15, fontWeight: '800', marginTop: 2 },
  ringPct: { color: '#fff', fontSize: 18, fontWeight: '800' },
  ringSub: { color: white(0.85), fontSize: 10, fontWeight: '700' },

  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 12 },
  statLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  statVal: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 4, letterSpacing: -0.3 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 24, marginBottom: 10, paddingHorizontal: 4 },
  section: { fontSize: 13, fontWeight: '800', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.8 },
  headVal: { fontSize: 15, fontWeight: '800' },
  hint: { fontSize: 12, fontWeight: '700', color: colors.faint },
  card: { backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden' },
  note: { fontSize: 13, color: colors.sub },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },

  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, fontWeight: '700', color: colors.sub },

  axis: { flexDirection: 'row', marginTop: 6 },
  axisText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: colors.faint },
  yTick: { position: 'absolute', left: 0, width: 34, textAlign: 'right', fontSize: 10, fontWeight: '600', color: colors.faint },
  pickedTitle: { fontSize: 14, fontWeight: '800', color: colors.ink, marginTop: 16 },
  pickedRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  pickedBox: { flex: 1, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 10 },
  pickedLabel: { fontSize: 11, fontWeight: '800' },
  pickedVal: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 2, letterSpacing: -0.3 },

  tr: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 38 },
  thead: { backgroundColor: colors.bg },
  trLine: { borderTopWidth: 1, borderTopColor: colors.line },
  tfoot: { borderTopWidth: 2, borderTopColor: colors.line, backgroundColor: colors.bg },
  th: { flex: 1, fontSize: 11, fontWeight: '800', color: colors.sub, textAlign: 'right', textTransform: 'uppercase', letterSpacing: 0.5 },
  td: { flex: 1, fontSize: 13, color: colors.ink, textAlign: 'right', fontWeight: '500' },
  tMonth: { flex: 1.1, textAlign: 'left' },
  bold: { fontWeight: '800' },
  tableNote: { fontSize: 11, color: colors.faint, textAlign: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },

  donutLabel: { fontSize: 11, fontWeight: '700', color: colors.sub },
  donutVal: { fontSize: 17, fontWeight: '800', color: colors.ink, maxWidth: 96 },
  donutName: { fontSize: 14, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  donutPct: { fontSize: 14, fontWeight: '800', color: colors.ink },

  gridRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  gridName: { width: 104, fontSize: 12, fontWeight: '600', color: colors.ink, paddingRight: 6 },
  gridHead: { flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '700', color: colors.faint },
  gridCellWrap: { flex: 1, alignItems: 'center' },
  gridCell: { width: '82%', aspectRatio: 1, borderRadius: 5 },
  gridFuture: { borderWidth: 1, borderColor: colors.line, borderStyle: 'dashed' },

  fixedCol: { width: 128, borderRightWidth: 1, borderRightColor: colors.line, backgroundColor: colors.card },
  cth: { height: ROW, lineHeight: ROW, fontSize: 11, fontWeight: '800', color: colors.sub, textAlign: 'right', paddingHorizontal: 12, backgroundColor: colors.bg, textTransform: 'uppercase' },
  ctd: { height: ROW, lineHeight: ROW, fontSize: 13, color: colors.ink, textAlign: 'right', paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: colors.line },
  ctName: { textAlign: 'left', fontWeight: '600' },
  cCol: { width: 74 },
});

export default withPro(YearTab, 'year');
