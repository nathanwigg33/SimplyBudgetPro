import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { MonthSwitcher } from '../../components/MonthSwitcher';
import { TransferRow } from '../../components/TransferList';
import { TxnRow } from '../../components/TxnRow';
import { useWide } from '../../lib/layout';
import { Chip, Tap } from '../../components/ui';
import { activeCount, customLabel, filterActivity, Filters, Hit, KIND_LABEL, KindKey, RANGE_LABEL, RangeKey, totals } from '../../lib/activityFilter';
import { dayLabel, fromISO, money, monthLabel, shortDate, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { accountKinds, colors, shadow, textOn } from '../../lib/theme';

const RANGES: RangeKey[] = ['month', 'lastMonth', 'last3', 'year', 'all', 'custom'];
const KINDS: KindKey[] = ['all', 'in', 'out', 'transfers', 'recurring'];
const num = (s: string) => {
  const n = parseFloat(s.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

/** A date with ‹ › (one day) and « » (one month) arrows. */
function DateStepper({ label, value, onChange }: { label: string; value: string; onChange: (iso: string) => void }) {
  const shift = (days: number, months = 0) => {
    const d = fromISO(value);
    if (months) d.setMonth(d.getMonth() + months);
    d.setDate(d.getDate() + days);
    onChange(toISO(d));
  };
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.miniLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Tap onPress={() => shift(0, -1)} style={styles.stepBtn} accessibilityLabel={`${label} a month earlier`}>
          <Text style={styles.stepArrow}>«</Text>
        </Tap>
        <Tap onPress={() => shift(-1)} style={styles.stepBtn} accessibilityLabel={`${label} a day earlier`}>
          <Text style={styles.stepArrow}>‹</Text>
        </Tap>
        <Text style={styles.stepText} numberOfLines={1}>
          {shortDate(value)}
          {value.slice(0, 4) !== String(new Date().getFullYear()) ? ` ’${value.slice(2, 4)}` : ''}
        </Text>
        <Tap onPress={() => shift(1)} style={styles.stepBtn} accessibilityLabel={`${label} a day later`}>
          <Text style={styles.stepArrow}>›</Text>
        </Tap>
        <Tap onPress={() => shift(0, 1)} style={styles.stepBtn} accessibilityLabel={`${label} a month later`}>
          <Text style={styles.stepArrow}>»</Text>
        </Tap>
      </View>
    </View>
  );
}

export default function Activity() {
  const wide = useWide();
  useFirstVisitGuide('activity');
  const insets = useSafeAreaInsets();
  const txns = useStore((s) => s.txns);
  const categories = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const worthItems = useStore((s) => s.worthItems);
  const transfers = useStore((s) => s.transfers);
  const month = useStore((s) => s.month);

  const [q, setQ] = useState('');
  const [range, setRange] = useState<RangeKey>('month');
  const [rangeTouched, setRangeTouched] = useState(false);
  const [from, setFrom] = useState(() => toISO(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [to, setTo] = useState(() => toISO(new Date()));
  const [kind, setKind] = useState<KindKey>('all');
  const [cats, setCats] = useState<string[]>([]);
  const [accts, setAccts] = useState<string[]>([]);
  const [minS, setMinS] = useState('');
  const [maxS, setMaxS] = useState('');
  const [open, setOpen] = useState(false);

  // Typing a search looks through all time, unless you've picked dates yourself.
  const effRange: RangeKey = q.trim() && !rangeTouched && range === 'month' ? 'all' : range;
  const filters: Filters = { q, range: effRange, month, from, to, kind, cats, accts, min: num(minS), max: num(maxS) };
  const hits = useMemo(
    () => filterActivity(filters, { txns, transfers, categories, accounts, worthItems }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, effRange, month, from, to, kind, cats, accts, minS, maxS, txns, transfers, categories, accounts, worthItems],
  );
  const sum = totals(hits);
  const nOn = activeCount({ ...filters, range });

  const sections = useMemo(() => {
    const map = new Map<string, Hit[]>();
    for (const h of hits) {
      const d = (h.t ?? h.x)!.date;
      map.set(d, [...(map.get(d) ?? []), h]);
    }
    return [...map.entries()].map(([date, data]) => ({
      date,
      data,
      net: data.reduce((a, r) => a + (r.t ? (r.t.direction === 'in' ? r.t.amount : -r.t.amount) : 0), 0),
    }));
  }, [hits]);

  // Places money lives, for the account filter.
  const places = [
    ...accounts.map((a) => ({ key: `account:${a.id}`, label: `${accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦'} ${a.name}` })),
    ...worthItems.filter((i) => i.group === 'cash').map((i) => ({ key: `item:${i.id}`, label: `🐷 ${i.name}` })),
  ];
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const pickRange = (r: RangeKey) => {
    setRange(r);
    setRangeTouched(true);
  };
  const clearAll = () => {
    setRange('month');
    setRangeTouched(false);
    setKind('all');
    setCats([]);
    setAccts([]);
    setMinS('');
    setMaxS('');
  };

  // Pills for each filter that's on; tap one to remove it.
  const pills: { key: string; label: string; off: () => void }[] = [];
  if (range !== 'month') pills.push({ key: 'range', label: range === 'custom' ? customLabel(filters) : RANGE_LABEL[range], off: () => pickRange('month') });
  if (kind !== 'all') pills.push({ key: 'kind', label: KIND_LABEL[kind], off: () => setKind('all') });
  for (const id of cats) {
    const c = categories.find((x) => x.id === id);
    if (c) pills.push({ key: `c-${id}`, label: `${c.emoji} ${c.name}`, off: () => toggle(cats, setCats, id) });
  }
  for (const k of accts) {
    const p = places.find((x) => x.key === k);
    if (p) pills.push({ key: `a-${k}`, label: p.label, off: () => toggle(accts, setAccts, k) });
  }
  if (num(minS) !== undefined || num(maxS) !== undefined) {
    const lo = num(minS);
    const hi = num(maxS);
    const label = lo !== undefined && hi !== undefined ? `${money(lo)}–${money(hi)}` : lo !== undefined ? `Over ${money(lo)}` : `Under ${money(hi!)}`;
    pills.push({
      key: 'amt',
      label,
      off: () => {
        setMinS('');
        setMaxS('');
      },
    });
  }

  const what = q.trim() ? `“${q.trim()}”` : null;
  const when = effRange === 'month' ? monthLabel(month) : effRange === 'custom' ? customLabel(filters) : RANGE_LABEL[effRange];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={styles.h1}>Activity</Text>
          <GuideButton id="activity" />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <View nativeID="g-act-search" style={styles.search}>
            <View style={{ width: 18, flexShrink: 0 }}>
              <Icon name="search" size={18} color={colors.faint} />
            </View>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search name, category, amount"
              placeholderTextColor={colors.faint}
              style={styles.searchInput}
              clearButtonMode="while-editing"
              accessibilityLabel="Search activity"
            />
            {!!q && (
              <Tap onPress={() => setQ('')} hitSlop={8} accessibilityLabel="Clear search">
                <Icon name="close" size={16} color={colors.faint} />
              </Tap>
            )}
          </View>
          <Tap nativeID="g-act-filters" onPress={() => setOpen(true)} style={[styles.filterBtn, nOn > 0 && { backgroundColor: colors.brand }]} accessibilityLabel="Filters">
            <Text style={[styles.filterText, nOn > 0 && { color: textOn(colors.brand) }]}>Filters{nOn ? ` · ${nOn}` : ''}</Text>
          </Tap>
        </View>

        {effRange === 'month' && (
          <View nativeID="g-act-month" style={{ marginTop: 12 }}>
            <MonthSwitcher />
          </View>
        )}

        {(pills.length > 0 || (what && !rangeTouched)) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, flexGrow: 0 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
            {what && !rangeTouched && range === 'month' && <Text style={styles.hint}>Searching all time</Text>}
            {pills.map((p) => (
              <Tap key={p.key} onPress={p.off} style={styles.pill} accessibilityLabel={`Remove filter ${p.label}`}>
                <Text style={styles.pillText} numberOfLines={1}>
                  {p.label}
                </Text>
                <Icon name="close" size={12} color={colors.brand} strokeWidth={2.6} />
              </Tap>
            ))}
            {pills.length > 1 && (
              <Tap onPress={clearAll}>
                <Text style={styles.clear}>Clear all</Text>
              </Tap>
            )}
          </ScrollView>
        )}

        {/* What's showing, added up */}
        <View nativeID="g-act-totals" style={styles.totals}>
          <Text style={styles.totalsTitle} numberOfLines={1}>
            {sum.nTx} transaction{sum.nTx === 1 ? '' : 's'}
            {sum.nMoves ? ` · ${sum.nMoves} transfer${sum.nMoves === 1 ? '' : 's'}` : ''}
            <Text style={styles.totalsWhen}> · {when}</Text>
          </Text>
          <View style={styles.totalsRow}>
            <View style={styles.totalCell}>
              <Text style={styles.totalLabel}>Out</Text>
              <Text style={styles.totalVal} numberOfLines={1} adjustsFontSizeToFit>
                {money(sum.out, { cents: true })}
              </Text>
            </View>
            <View style={styles.totalCell}>
              <Text style={styles.totalLabel}>In</Text>
              <Text style={[styles.totalVal, { color: colors.good }]} numberOfLines={1} adjustsFontSizeToFit>
                {money(sum.inn, { cents: true })}
              </Text>
            </View>
            {sum.nMoves > 0 && (
              <View style={styles.totalCell}>
                <Text style={styles.totalLabel}>Moved / paid</Text>
                <Text style={[styles.totalVal, { color: colors.sub }]} numberOfLines={1} adjustsFontSizeToFit>
                  {money(sum.moved, { cents: true })}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(r) => (r.t ? r.t.id : `x-${r.x!.id}`)}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListHeaderComponent={
          wide && sections.length ? (
            <View style={styles.thead}>
              <Text style={[styles.th, { flex: 2.2, marginLeft: 54 }]}>Description</Text>
              <Text style={[styles.th, { flex: 1.3 }]}>Category</Text>
              <Text style={[styles.th, { flex: 1.3 }]}>Account</Text>
              <Text style={[styles.th, { width: 120, textAlign: 'right' }]}>Amount</Text>
            </View>
          ) : undefined
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.dayHead}>
            <Text style={styles.day}>{dayLabel(section.date)}</Text>
            {section.data.some((r) => r.t) && <Text style={styles.dayNet}>{money(section.net, { sign: true, cents: true })}</Text>}
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <View
            nativeID={section === sections[0] && index === 0 ? 'g-act-row' : undefined}
            style={[
              styles.item,
              index === 0 && styles.first,
              index === section.data.length - 1 && styles.last,
              index > 0 && { borderTopWidth: 1, borderTopColor: colors.line },
            ]}
          >
            {item.t ? (
              <TxnRow t={item.t} cat={categories.find((c) => c.id === item.t!.categoryId)} acct={accounts.find((a) => a.id === item.t!.accountId)} table={wide} />
            ) : (
              <TransferRow t={item.x!} first />
            )}
          </View>
        )}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', marginTop: 50 }}>
            <Text style={{ fontSize: 40 }}>{q || nOn ? '🔍' : '🌱'}</Text>
            <Text style={styles.emptyT}>{q || nOn ? 'No matches' : 'No transactions yet'}</Text>
            <Text style={styles.emptyS}>{q || nOn ? 'Try a different word or fewer filters' : 'Tap + to log one in seconds'}</Text>
          </View>
        }
      />

      {/* Filters panel */}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Filters</Text>
            <Tap onPress={clearAll}>
              <Text style={styles.clear}>Clear all</Text>
            </Tap>
          </View>
          <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            <Text style={styles.label}>Dates</Text>
            <View style={styles.wrap}>
              {RANGES.map((r) => (
                <Chip key={r} label={r === 'month' ? `${monthLabel(month)}` : RANGE_LABEL[r]} active={range === r} onPress={() => pickRange(r)} color={colors.ink} />
              ))}
            </View>
            {range === 'custom' && (
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <DateStepper label="From" value={from} onChange={setFrom} />
                <DateStepper label="To" value={to} onChange={setTo} />
              </View>
            )}

            <Text style={styles.label}>Type</Text>
            <View style={styles.wrap}>
              {KINDS.map((k) => (
                <Chip key={k} label={KIND_LABEL[k]} active={kind === k} onPress={() => setKind(k)} color={colors.ink} />
              ))}
            </View>

            <Text style={styles.label}>Categories{cats.length ? ` · ${cats.length}` : ''}</Text>
            <View style={styles.wrap}>
              {categories.map((c) => (
                <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={cats.includes(c.id)} onPress={() => toggle(cats, setCats, c.id)} color={colors.brand} />
              ))}
            </View>

            <Text style={styles.label}>Accounts{accts.length ? ` · ${accts.length}` : ''}</Text>
            <View style={styles.wrap}>
              {places.map((p) => (
                <Chip key={p.key} label={p.label} active={accts.includes(p.key)} onPress={() => toggle(accts, setAccts, p.key)} color={colors.brand} />
              ))}
            </View>

            <Text style={styles.label}>Amount</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLabel}>At least</Text>
                <TextInput value={minS} onChangeText={setMinS} placeholder="$0" placeholderTextColor={colors.faint} keyboardType="decimal-pad" style={styles.amt} accessibilityLabel="At least amount" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.miniLabel}>At most</Text>
                <TextInput value={maxS} onChangeText={setMaxS} placeholder="Any" placeholderTextColor={colors.faint} keyboardType="decimal-pad" style={styles.amt} accessibilityLabel="At most amount" />
              </View>
            </View>
          </ScrollView>
          <Tap onPress={() => setOpen(false)} style={styles.showBtn}>
            <Text style={[styles.showText, { color: textOn(colors.brand) }]}>
              Show {sum.nTx + sum.nMoves} result{sum.nTx + sum.nMoves === 1 ? '' : 's'}
            </Text>
          </Tap>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  thead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 14, paddingBottom: 2 },
  th: { fontSize: 12, fontWeight: '800', color: colors.faint, textTransform: 'uppercase', letterSpacing: 0.6 },
  h1: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 14, height: 46, ...shadow },
  searchInput: { flex: 1, minWidth: 0, marginLeft: 10, fontSize: 16, color: colors.ink, outlineStyle: 'none' } as any,
  filterBtn: { height: 46, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow },
  filterText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 12, fontWeight: '700', color: colors.sub },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.track, paddingHorizontal: 12, height: 32, borderRadius: 16, maxWidth: 220 },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.brand, flexShrink: 1 },
  clear: { fontSize: 14, fontWeight: '700', color: colors.brand },
  totals: { backgroundColor: colors.card, borderRadius: 18, padding: 14, marginTop: 12, ...shadow },
  totalsTitle: { fontSize: 13, fontWeight: '700', color: colors.ink },
  totalsWhen: { fontWeight: '500', color: colors.sub },
  totalsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  totalCell: { flex: 1 },
  totalLabel: { fontSize: 11, fontWeight: '700', color: colors.faint, textTransform: 'uppercase', letterSpacing: 0.5 },
  totalVal: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 2, letterSpacing: -0.3 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 8, paddingHorizontal: 4 },
  day: { fontSize: 14, fontWeight: '700', color: colors.sub },
  dayNet: { fontSize: 13, fontWeight: '600', color: colors.faint },
  item: { backgroundColor: colors.card, paddingHorizontal: 14 },
  first: { borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 4 },
  last: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20, paddingBottom: 4 },
  emptyT: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 10 },
  emptyS: { fontSize: 14, color: colors.sub, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 16 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 18, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  miniLabel: { fontSize: 12, fontWeight: '700', color: colors.faint, marginBottom: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  amt: { backgroundColor: colors.card, borderRadius: 14, height: 46, paddingHorizontal: 14, fontSize: 16, color: colors.ink, outlineStyle: 'none' } as any,
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 14, height: 44 },
  stepBtn: { width: 26, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepArrow: { fontSize: 17, fontWeight: '700', color: colors.ink },
  stepText: { flex: 1, textAlign: 'center', fontSize: 13, fontWeight: '700', color: colors.ink },
  showBtn: { backgroundColor: colors.brand, borderRadius: 16, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  showText: { fontSize: 16, fontWeight: '800' },
});
