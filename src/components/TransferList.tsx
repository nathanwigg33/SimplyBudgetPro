import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { dayLabel, money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { involves, kindLabel, rowText } from '../lib/transfers';
import { MoneyRef, Transfer } from '../lib/types';
import { Icon } from './Icon';
import { Tap } from './ui';

export function TransferRow({ t, first }: { t: Transfer; first?: boolean }) {
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const k = kindLabel[t.kind];
  const txt = rowText(t, accounts, items);
  return (
    <Tap onPress={() => router.push({ pathname: '/transfer', params: { id: t.id } })} style={[styles.row, !first && styles.divider]}>
      <View style={styles.badge}>
        <Text style={{ fontSize: 17 }}>{k.emoji}</Text>
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.title} numberOfLines={1}>
          {txt.title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {txt.sub} · {dayLabel(t.date)}
        </Text>
      </View>
      <Text style={styles.amt}>{money(t.amount, { cents: true })}</Text>
      <Icon name="chevron" size={16} color={colors.faint} />
    </Tap>
  );
}

/** Newest first. Pass `only` to show only transfers in or out of one account. */
export function TransferList({ only, limit }: { only?: MoneyRef; limit?: number }) {
  const transfers = useStore((s) => s.transfers);
  const list = transfers
    .filter((t) => !only || involves(t, only))
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, limit ?? 1000);
  if (!list.length) return null;
  return (
    <View style={styles.card}>
      {list.map((t, i) => (
        <TransferRow key={t.id} t={t} first={i === 0} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, gap: 6 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  badge: { width: 38, height: 38, borderRadius: 12, backgroundColor: tc('#ECEAFE'), alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '600', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  amt: { fontSize: 15, fontWeight: '700', color: colors.ink },
});
