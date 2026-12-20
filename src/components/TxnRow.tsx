import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc, typeMeta } from '../lib/theme';
import { Account, Category, Txn } from '../lib/types';
import { EmojiBadge, Tap } from './ui';

/** One transaction. `table` (computer Activity): name · category · account · amount in columns. */
export function TxnRow({ t, cat, acct, showDate, table }: { t: Txn; cat?: Category; acct?: Account; showDate?: string; table?: boolean }) {
  const meta = cat ? typeMeta[cat.type] : typeMeta.variable;
  const isIn = t.direction === 'in';
  const isRefund = isIn && cat?.type !== 'income';
  const itemName = useStore((s) => (t.itemId || t.toItem ? s.worthItems.find((i) => i.id === (t.itemId ?? t.toItem))?.name : undefined));
  const goal = useStore((s) => (t.goalId ? s.goals.find((g) => g.id === t.goalId) : undefined));
  const dest = useStore((s) => (t.toAccount ? s.accounts.find((a) => a.id === t.toAccount)?.name : t.toItem ? s.worthItems.find((i) => i.id === t.toItem)?.name : undefined));
  if (t.goalId) {
    // Savings goal money: where it came from and went, and whether it counted as savings.
    const from = acct?.name ?? (t.itemId ? itemName : undefined);
    const route = t.goalMove === 'out' ? [from, dest].filter(Boolean).join(' → ') : [from, dest].filter(Boolean).join(' → ');
    return (
      <Tap onPress={() => goal && router.push({ pathname: '/goal', params: { id: goal.id } })} style={styles.row}>
        <EmojiBadge emoji={goal?.emoji ?? '🎯'} tint={tc('#ECEAFE')} size={42} />
        {table ? (
          <>
            <Text style={[styles.title, styles.cName]} numberOfLines={1}>
              {t.recurringId ? '🔁 ' : ''}
              {t.goalMove === 'out' ? `Out of ${goal?.name ?? 'goal'}` : `Into ${goal?.name ?? 'goal'}`}
            </Text>
            <Text style={[styles.cell, styles.cCat]} numberOfLines={1}>
              {cat ? cat.name : 'Goal'}
            </Text>
            <Text style={[styles.cell, styles.cAcct]} numberOfLines={1}>
              {route}
            </Text>
          </>
        ) : (
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.title} numberOfLines={1}>
              {t.goalMove === 'out' ? `Out of ${goal?.name ?? 'goal'}` : `Into ${goal?.name ?? 'goal'}`}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {t.recurringId ? '🔁 ' : ''}
              {[showDate, cat ? cat.name : 'Goal', route].filter(Boolean).join(' · ')}
            </Text>
          </View>
        )}
        <Text style={[styles.amt, table && styles.cAmt, isIn && { color: colors.good }]}>{isIn ? '+' : '-'}{money(t.amount, { cents: true })}</Text>
      </Tap>
    );
  }
  return (
    <Tap onPress={() => router.push({ pathname: '/add', params: { id: t.id } })} style={styles.row}>
      <EmojiBadge emoji={cat?.emoji ?? '❔'} tint={meta.tint} size={42} />
      {table ? (
        <>
          <Text style={[styles.title, styles.cName]} numberOfLines={1}>
            {t.recurringId ? '🔁 ' : ''}
            {t.desc || cat?.name || 'Transaction'}
            {isRefund ? <Text style={styles.sub}>  · Refund</Text> : null}
          </Text>
          <Text style={[styles.cell, styles.cCat]} numberOfLines={1}>
            {cat?.name ?? '—'}
          </Text>
          <Text style={[styles.cell, styles.cAcct]} numberOfLines={1}>
            {acct?.name ?? itemName ?? '—'}
          </Text>
        </>
      ) : (
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.title} numberOfLines={1}>
            {t.desc || cat?.name || 'Transaction'}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {t.recurringId ? '🔁 ' : ''}
            {[showDate, cat?.name, acct?.name ?? itemName].filter(Boolean).join(' · ')}
            {isRefund ? ' · Refund' : ''}
          </Text>
        </View>
      )}
      <Text style={[styles.amt, table && styles.cAmt, isIn && { color: colors.good }]}>{isIn ? '+' : '-'}{money(t.amount, { cents: true })}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  cell: { fontSize: 14, color: colors.sub, fontWeight: '600' },
  cName: { flex: 2.2, marginLeft: 12, paddingRight: 12 },
  cCat: { flex: 1.3, paddingRight: 12 },
  cAcct: { flex: 1.3, paddingRight: 12 },
  cAmt: { width: 120, textAlign: 'right' },
  amt: { fontSize: 16, fontWeight: '700', color: colors.ink, marginLeft: 8, fontVariant: ['tabular-nums'] },
});
