import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fromISO, money, toISO } from '../lib/format';
import { dueDates, nextDate, scheduleText } from '../lib/recurring';
import { autopayAmount, useStore } from '../lib/store';
import { colors, typeMeta } from '../lib/theme';
import { Recurring } from '../lib/types';
import { EmojiBadge, Tap } from './ui';

function shortWhen(iso: string) {
  const w = whenText(iso);
  return w === 'Today' || w === 'Tomorrow' ? w.toLowerCase() : fromISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function whenText(iso: string) {
  const today = toISO(new Date());
  const t = new Date();
  t.setDate(t.getDate() + 1);
  if (iso === today) return 'Today';
  if (iso === toISO(t)) return 'Tomorrow';
  return fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** A recurring item in a list: what it is, when it next happens, how much. */
export function RecurringRow({ r, first }: { r: Recurring; first?: boolean }) {
  const cat = useStore((s) => s.categories.find((c) => c.id === r.categoryId));
  const next = nextDate(r);
  const isIn = r.direction === 'in';
  return (
    <Tap
      onPress={() =>
        r.goalId
          ? router.push({ pathname: '/goal-edit', params: { id: r.goalId } })
          : r.contribTo
          ? router.push({ pathname: '/contrib', params: { key: r.contribTo } })
          : r.payDebt
            ? router.push({ pathname: '/debt-autopay', params: { key: r.payDebt } })
            : router.push({ pathname: '/recurring-edit', params: { id: r.id } })
      }
      style={[styles.row, !first && styles.divider, r.paused && { opacity: 0.5 }]}>
      <EmojiBadge emoji={r.contribTo ? '🌴' : (cat?.emoji ?? '🔁')} tint={cat ? typeMeta[cat.type].tint : colors.track} size={40} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.title} numberOfLines={1}>
          {r.desc}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {r.paused ? 'Paused' : next ? `Next ${shortWhen(next)} · ${scheduleText(r)}` : scheduleText(r)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.amt, (isIn || r.contribTo) && { color: colors.good }]}>
          {r.contribTo
            ? `+${money(r.amount + (r.match ?? 0), { cents: true })}`
            : r.payMode === 'min'
              ? 'Minimum'
              : r.payMode === 'full'
                ? 'Full balance'
                : `${isIn ? '+' : '-'}${money(r.amount, { cents: true })}`}
        </Text>
        <Text style={styles.badge}>{r.auto ? '⚡ Auto' : '✋ Confirm'}</Text>
      </View>
    </Tap>
  );
}

/** "Needs your OK" rows: items set to ask first whose day has come. */
export function DueList({ heading }: { heading?: boolean }) {
  const recurring = useStore((s) => s.recurring);
  const skip = useStore((s) => s.skipRecurring);
  const ledger = useStore();
  const due = recurring
    .filter((r) => !r.auto)
    .flatMap((r) => dueDates(r).slice(0, 1).map((date) => ({ r, date })))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!due.length) return null;
  const paidByHand = (r: Recurring, date: string) => {
    if (!r.payDebt) return undefined;
    const month = date.slice(0, 7);
    const t = ledger.txns.find((x) => x.paysDebt === r.payDebt && x.direction === 'out' && x.date.startsWith(month) && !x.recurringId);
    if (t) return { amount: t.amount, date: t.date };
    const tr = ledger.transfers.find((x) => x.kind !== 'move' && `${x.to.type}:${x.to.id}` === r.payDebt && x.date.startsWith(month) && !x.id.startsWith('rec-'));
    return tr ? { amount: tr.amount, date: tr.date } : undefined;
  };
  return (
    <>
    {heading && <Text style={styles.heading}>Needs your OK</Text>}
    <View style={styles.dueCard}>
      {due.map(({ r, date }, i) => (
        <View key={r.id} style={[styles.dueRow, i > 0 && styles.divider]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>
              {r.desc} · {money(autopayAmount(ledger, r), { cents: true })}
            </Text>
            <Text style={styles.sub}>{date === toISO(new Date()) ? 'Due today' : `Was due ${whenText(date)}`}</Text>
            {(() => {
              // A loan or card already paid by hand this month: say so, so it isn't paid twice.
              const p = paidByHand(r, date);
              return p ? (
                <Text style={[styles.sub, { color: colors.warnInk, fontWeight: '700' }]}>
                  You paid {money(p.amount, { cents: true })} on {whenText(p.date)}. Tap Skip if that was this one.
                </Text>
              ) : null;
            })()}
          </View>
          <Tap onPress={() => skip(r.id, date)} style={styles.skipBtn}>
            <Text style={styles.skipText}>Skip</Text>
          </Tap>
          <Tap onPress={() => router.push({ pathname: '/recurring-confirm', params: { id: r.id, date } })} style={styles.okBtn}>
            <Text style={styles.okText}>{r.direction === 'in' ? 'Got it' : 'Paid'}</Text>
          </Tap>
        </View>
      ))}
    </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  amt: { fontSize: 15, fontWeight: '700', color: colors.ink },
  badge: { fontSize: 11, fontWeight: '700', color: colors.faint, marginTop: 3 },
  heading: { fontSize: 19, fontWeight: '700', color: colors.ink, marginTop: 26, marginBottom: 12, letterSpacing: -0.3 },
  dueCard: { backgroundColor: colors.warnBg, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  dueRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 8 },
  skipBtn: { paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  okBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  okText: { fontSize: 14, fontWeight: '700', color: '#fff' },
});
