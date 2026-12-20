import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { defaultDebtCategory, NEW_CATEGORY } from '../components/LoanPayment';
import { Button, Chip, confirmAction, Tap, tap } from '../components/ui';
import { catDebtKeys, getDebts } from '../lib/debt';
import { money, toISO, uid } from '../lib/format';
import { groupMeta } from '../lib/networth';
import { useStore } from '../lib/store';
import { accountKinds, colors, tc } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { MoneyRef } from '../lib/types';
import { withPro } from '../components/ProLock';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Set up (or change) an automatic monthly payment for one debt. */
function DebtAutopay() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const s = useStore();
  const debt = useMemo(() => getDebts(s.accounts, s.worthItems, s.txns, s.transfers).find((d) => d.key === key), [s.accounts, s.worthItems, s.txns, s.transfers, key]);
  const existing = s.recurring.find((r) => r.payDebt === key);
  const card = debt?.kind === 'Credit card';

  // Where the payment comes from: bank accounts and Worth tab savings.
  const places = useMemo(
    () => [
      ...s.accounts
        .filter((a) => a.kind !== 'credit')
        .map((a) => ({ ref: { type: 'account', id: a.id } as MoneyRef, name: a.name, emoji: accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦' })),
      ...s.worthItems.filter((i) => i.group === 'cash').map((i) => ({ ref: { type: 'item', id: i.id } as MoneyRef, name: i.name, emoji: groupMeta(i.group).emoji })),
    ],
    [s.accounts, s.worthItems],
  );
  const lastFrom = [...s.transfers].sort((a, b) => b.createdAt - a.createdAt)[0]?.from;

  const [mode, setMode] = useState<'min' | 'fixed' | 'full'>(existing?.payMode ?? (card ? 'min' : 'fixed'));
  const [amt, setAmt] = useState(existing && (existing.payMode ?? 'fixed') === 'fixed' ? String(existing.amount) : debt && !card ? String(debt.min) : '');
  const [day, setDay] = useState(existing?.day ?? debt?.dueDay ?? 1);
  const [fromKey, setFromKey] = useState<string | undefined>(
    existing ? refKey(existing.to) : lastFrom && places.some((p) => refKey(p.ref) === refKey(lastFrom)) ? refKey(lastFrom) : places[0] && refKey(places[0].ref),
  );
  const [auto, setAuto] = useState(existing?.auto ?? true);
  const [catPick, setCatPick] = useState<string | null>(null);
  if (!debt) return null;

  const from = places.find((p) => refKey(p.ref) === fromKey);
  const fixed = parseFloat(amt.replace(/[$,]/g, ''));
  const amount = mode === 'fixed' ? fixed : mode === 'min' ? Math.min(debt.min, debt.balance) : debt.balance;
  const ok = !!from && amount > 0 && !isNaN(amount);
  const catId = catPick ?? (existing && s.categories.some((c) => c.id === existing.categoryId) ? existing.categoryId : defaultDebtCategory(s.categories, debt.key, s.worthItems.find((i) => `item:${i.id}` === debt.key)?.group));
  const catName = catId === NEW_CATEGORY ? `new “${debt.name} payment”` : (s.categories.find((c) => c.id === catId)?.name ?? '');

  function onSave() {
    if (!ok) return;
    const d = debt!;
    if (!card) {
      // Loans: one setup covers the budget, the bank, the debt and net worth.
      s.setupLoanPayment({
        debtKey: d.key,
        name: d.name,
        emoji: d.emoji,
        amount,
        day,
        from: from!.ref,
        auto,
        categoryId: catId === NEW_CATEGORY ? undefined : catId,
        recurringId: existing?.id,
      });
      if (!d.dueDay) s.setDebtDetails(d.ref, { dueDay: day });
      tap('success');
      router.back();
      return;
    }
    const categoryId = s.categories.find((c) => catDebtKeys(c).includes(d.key))?.id ?? '';
    s.saveRecurring({
      id: existing?.id,
      desc: `${d.name} payment`,
      categoryId,
      direction: 'out',
      amount: Math.round(amount * 100) / 100,
      freq: 'monthly',
      day,
      start: existing?.start ?? toISO(new Date()),
      auto,
      to: from!.ref,
      payDebt: d.key,
      asTransfer: card,
      payMode: card ? mode : 'fixed',
      lastDone: existing?.lastDone,
    });
    if (!d.dueDay) s.setDebtDetails(d.ref, { dueDay: day });
    s.runRecurring(toISO(new Date())); // due today? log it now
    tap('success');
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Automatic payment</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.head}>
          {debt.emoji} {debt.name}
        </Text>
        <Text style={styles.owe}>You owe {money(debt.balance, { cents: true })}</Text>

        <Text style={styles.label}>How much each month</Text>
        {card ? (
          <View style={styles.modes}>
            {(
              [
                ['min', 'Minimum', `${money(Math.min(debt.min, debt.balance))}${debt.minEstimated ? '*' : ''} now. Follows your minimum`],
                ['fixed', 'Fixed amount', 'The same amount every month'],
                ['full', 'Full balance', 'Pays off whatever the card owes on the day'],
              ] as const
            ).map(([k, t, sub]) => (
              <Tap key={k} onPress={() => setMode(k)} style={[styles.mode, mode === k && styles.modeOn]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modeTitle}>{t}</Text>
                  <Text style={styles.modeSub}>{sub}</Text>
                </View>
                <View style={[styles.radio, mode === k && styles.radioOn]}>{mode === k && <View style={styles.radioDot} />}</View>
              </Tap>
            ))}
          </View>
        ) : null}
        {(!card || mode === 'fixed') && (
          <TextInput value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.faint} style={[styles.amount, card && { marginTop: 10 }]} />
        )}

        <Text style={styles.label}>Paid from</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {places.map((p) => (
            <Chip key={refKey(p.ref)} label={`${p.emoji} ${p.name}`} active={fromKey === refKey(p.ref)} onPress={() => setFromKey(refKey(p.ref))} color={colors.ink} />
          ))}
        </View>

        {!card && (
          <>
            <Text style={styles.label}>Counts in this budget</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {s.categories
                .filter((c) => c.type === 'debt')
                .map((c) => (
                  <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={catId === c.id} onPress={() => setCatPick(c.id)} color={colors.brand} />
                ))}
              <Chip label={`＋ New: ${debt.name} payment`} active={catId === NEW_CATEGORY} onPress={() => setCatPick(NEW_CATEGORY)} color={colors.brand} />
            </View>
          </>
        )}

        <Text style={styles.label}>Day of the month</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 }}>
          {DAYS.map((d) => (
            <Chip key={d} label={d === 31 ? 'Last' : String(d)} active={day === d} onPress={() => setDay(d)} color={colors.ink} />
          ))}
        </ScrollView>

        <Text style={styles.label}>When the day comes</Text>
        <View style={{ gap: 8 }}>
          <Tap onPress={() => setAuto(true)} style={[styles.mode, auto && styles.modeOn]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>⚡ Log it automatically</Text>
              <Text style={styles.modeSub}>Like autopay at your bank</Text>
            </View>
          </Tap>
          <Tap onPress={() => setAuto(false)} style={[styles.mode, !auto && styles.modeOn]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>✋ Ask me to confirm</Text>
              <Text style={styles.modeSub}>Shows under “Needs your OK” on Home</Text>
            </View>
          </Tap>
        </View>

        {ok && (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              Every month on the {day === 31 ? 'last day' : `${day}${day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'}`},{' '}
              {mode === 'full' ? 'the full balance' : mode === 'min' ? 'the minimum' : money(amount, { cents: true })} goes from {from!.name} to {debt.name}.
            </Text>
            <Text style={styles.summaryNote}>
              {card
                ? 'Card payments move money, so they don’t count as spending. Your purchases already did.'
                : `Counts as spending in your ${catName} budget, lowers ${from!.name}, and pays down ${debt.name} on your Debt tab and net worth. The month’s interest comes out first, then the rest lowers the loan.`}
            </Text>
          </View>
        )}

        <Button label={existing ? 'Save changes' : 'Turn on automatic payment'} onPress={onSave} style={{ marginTop: 22, opacity: ok ? 1 : 0.4 }} />
        {existing && (
          <Button
            label="Turn off"
            kind="danger"
            style={{ marginTop: 12 }}
            onPress={() =>
              confirmAction('Turn off automatic payment?', 'Payments already logged stay. Nothing new will be logged.', 'Turn off', () => {
                s.deleteRecurring(existing.id);
                router.back();
              })
            }
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  head: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 4 },
  owe: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4 },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  modes: { gap: 8 },
  mode: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  modeOn: { borderColor: colors.brand },
  modeTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  modeSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', marginLeft: 10 },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 26, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  summary: { backgroundColor: tc('#ECEAFE'), borderRadius: 16, padding: 14, marginTop: 22 },
  summaryText: { fontSize: 15, fontWeight: '700', color: colors.ink, lineHeight: 21 },
  summaryNote: { fontSize: 13, color: colors.sub, marginTop: 6, lineHeight: 18 },
});

export default withPro(DebtAutopay, 'debt', { modal: true });
