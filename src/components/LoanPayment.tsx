import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { catDebtKeys } from '../lib/debt';
import { groupMeta } from '../lib/networth';
import { useStore } from '../lib/store';
import { accountKinds, colors } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { Category, MoneyRef, WorthGroup } from '../lib/types';
import { Chip, Tap } from './ui';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
export const NEW_CATEGORY = 'new';

/** Where a payment can come from: bank accounts and Worth tab savings. */
export function usePayPlaces() {
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const transfers = useStore((s) => s.transfers);
  const recurring = useStore((s) => s.recurring);
  return useMemo(() => {
    const places = [
      ...accounts
        .filter((a) => a.kind !== 'credit')
        .map((a) => ({ ref: { type: 'account', id: a.id } as MoneyRef, name: a.name, emoji: accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦' })),
      ...items.filter((i) => i.group === 'cash').map((i) => ({ ref: { type: 'item', id: i.id } as MoneyRef, name: i.name, emoji: groupMeta(i.group).emoji })),
    ];
    // Default to the bank other payments come from.
    const lastPay = recurring.find((r) => r.payDebt && r.to)?.to ?? [...transfers].sort((a, b) => b.createdAt - a.createdAt)[0]?.from;
    const fallback = lastPay && places.some((p) => refKey(p.ref) === refKey(lastPay)) ? refKey(lastPay) : places[0] && refKey(places[0].ref);
    return { places, fallback };
  }, [accounts, items, transfers, recurring]);
}

/** Words that point a new loan at an existing budget category ("Student Loan", "Car Payment"…). */
const HINTS: Partial<Record<WorthGroup, string[]>> = {
  studentLoan: ['student'],
  autoLoan: ['car', 'auto', 'vehicle'],
  mortgage: ['mortgage', 'house', 'home'],
  personalLoan: ['personal'],
  medical: ['medical', 'hospital'],
};

/** The category a loan's payments should count in: the linked one, a matching one, or a new one. */
export function defaultDebtCategory(categories: Category[], debtKey: string | undefined, group?: WorthGroup) {
  const linked = debtKey ? categories.find((c) => catDebtKeys(c).includes(debtKey)) : undefined;
  if (linked) return linked.id;
  const words = (group && HINTS[group]) ?? [];
  const match = categories.find((c) => c.type === 'debt' && words.some((w) => c.name.toLowerCase().includes(w)));
  return match?.id ?? NEW_CATEGORY;
}

const ordinal = (d: number) => (d === 31 ? 'last day' : `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`);
export { ordinal };

/** Bank, day, automatic or confirm, and the budget category for a loan's monthly payment. */
export function LoanPaymentFields(p: {
  loanName: string;
  fromKey?: string;
  setFromKey: (k: string) => void;
  day: number;
  setDay: (d: number) => void;
  auto: boolean;
  setAuto: (a: boolean) => void;
  catId: string;
  setCatId: (id: string) => void;
}) {
  const { places } = usePayPlaces();
  const categories = useStore((s) => s.categories);
  const debtCats = categories.filter((c) => c.type === 'debt');
  return (
    <>
      <Text style={styles.label}>Paid from</Text>
      {places.length ? (
        <View style={styles.wrap}>
          {places.map((pl) => (
            <Chip key={refKey(pl.ref)} label={`${pl.emoji} ${pl.name}`} active={p.fromKey === refKey(pl.ref)} onPress={() => p.setFromKey(refKey(pl.ref))} color={colors.ink} />
          ))}
        </View>
      ) : (
        <Text style={styles.help}>Add your bank account first (Settings → Cards & accounts).</Text>
      )}

      <Text style={styles.label}>Day it comes out</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 }}>
        {DAYS.map((d) => (
          <Chip key={d} label={d === 31 ? 'Last' : String(d)} active={p.day === d} onPress={() => p.setDay(d)} color={colors.ink} />
        ))}
      </ScrollView>

      <Text style={styles.label}>Counts in this budget</Text>
      <View style={styles.wrap}>
        {debtCats.map((c) => (
          <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={p.catId === c.id} onPress={() => p.setCatId(c.id)} color={colors.brand} />
        ))}
        <Chip label={`＋ New: ${p.loanName.trim() || 'Loan'} payment`} active={p.catId === NEW_CATEGORY} onPress={() => p.setCatId(NEW_CATEGORY)} color={colors.brand} />
      </View>

      <Text style={styles.label}>When the day comes</Text>
      <View style={{ gap: 8 }}>
        <Tap onPress={() => p.setAuto(true)} style={[styles.mode, p.auto && styles.modeOn]}>
          <Text style={styles.modeTitle}>⚡ Log it automatically</Text>
          <Text style={styles.modeSub}>Like autopay at your bank</Text>
        </Tap>
        <Tap onPress={() => p.setAuto(false)} style={[styles.mode, !p.auto && styles.modeOn]}>
          <Text style={styles.modeTitle}>✋ Ask me to confirm</Text>
          <Text style={styles.modeSub}>Shows under “Needs your OK” on Home</Text>
        </Tap>
      </View>
    </>
  );
}

/** The first payment date on or after `from` for a monthly day (31 = last day). */
export function nextPayDate(day: number, from = new Date()) {
  for (let add = 0; add < 2; add++) {
    const y = from.getFullYear();
    const m = from.getMonth() + add;
    const last = new Date(y, m + 1, 0).getDate();
    const d = new Date(y, m, Math.min(day, last));
    if (d >= new Date(from.getFullYear(), from.getMonth(), from.getDate())) return d;
  }
  return from;
}

/** What one loan payment does, in plain words. */
export function LoanPaymentSummary({ amount, day, fromName, loanName, catName, first }: { amount: string; day: number; fromName: string; loanName: string; catName: string; first?: Date }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryText}>
        Every month on the {ordinal(day)}, {amount} comes out of {fromName} for {loanName}.
        {first ? ` First one: ${first.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.` : ''}
      </Text>
      <Text style={styles.summaryNote}>
        It counts as spending in your {catName} budget, lowers {fromName}, and pays down {loanName} on your Debt tab and net worth. The month’s interest comes
        out first, then the rest lowers what you owe.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  help: { fontSize: 13, color: colors.sub, marginHorizontal: 4, lineHeight: 18 },
  mode: { backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  modeOn: { borderColor: colors.brand },
  modeTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  modeSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  summary: { backgroundColor: colors.track, borderRadius: 16, padding: 14, marginTop: 22 },
  summaryText: { fontSize: 15, fontWeight: '700', color: colors.ink, lineHeight: 21 },
  summaryNote: { fontSize: 13, color: colors.sub, marginTop: 6, lineHeight: 18 },
});
