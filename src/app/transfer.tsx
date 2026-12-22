import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { AutopayGuard, defaultDebtCategory, NEW_CATEGORY, useLoggedIds } from '../components/LoanPayment';
import { monthAutopay } from '../lib/recurring';
import { Button, Chip, confirmAction, Tap, tap } from '../components/ui';
import { fromISO, money, shortDate, toISO } from '../lib/format';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { getDebts, interestDue } from '../lib/debt';
import { kindLabel, MoneyOption, moneyOptions, refKey, sourcesFor, targetsFor } from '../lib/transfers';
import { TransferKind } from '../lib/types';

function num(s: string) {
  const n = parseFloat(s.replace(/[$,]/g, ''));
  return isNaN(n) ? undefined : Math.round(n * 100) / 100;
}

export default function TransferScreen() {
  const params = useLocalSearchParams<{ id?: string; kind?: TransferKind; to?: string; from?: string }>();
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const save = useStore((s) => s.saveTransfer);
  const del = useStore((s) => s.deleteTransfer);
  const categories = useStore((s) => s.categories);
  const ensureDebtCategory = useStore((s) => s.ensureDebtCategory);
  const saveTxn = useStore((s) => s.saveTxn);
  const recurring = useStore((s) => s.recurring);
  const skipRecurring = useStore((s) => s.skipRecurring);
  const loggedIds = useLoggedIds();
  const [guardChoice, setGuardChoice] = useState<'month' | 'extra'>('month');
  const existing = params.id ? transfers.find((t) => t.id === params.id) : undefined;

  // Balances as they'd be without this transfer, so the before → after preview is right when editing.
  const others = useMemo(() => transfers.filter((t) => t.id !== existing?.id), [transfers, existing?.id]);
  const opts = useMemo(() => moneyOptions(accounts, items, txns, others), [accounts, items, txns, others]);

  const [kind, setKind] = useState<TransferKind>(existing?.kind ?? params.kind ?? 'card');
  const targets = targetsFor(kind, opts);
  // Default to the bank used last time (most people pay everything from one account).
  const recent = [...transfers].sort((a, b) => b.createdAt - a.createdAt);
  const lastFrom = (recent.find((t) => t.kind === kind) ?? recent.find((t) => t.kind !== 'move'))?.from;
  const [toKey, setToKey] = useState<string | undefined>(existing ? refKey(existing.to) : (params.to ?? (targets.length === 1 ? targets[0].key : undefined)));
  const to = opts.find((o) => o.key === toKey);
  const sources = sourcesFor(kind, opts, to?.ref);
  const defaultFrom = params.from ?? (lastFrom && sources.some((o) => o.key === refKey(lastFrom)) ? refKey(lastFrom) : sources.length === 1 ? sources[0].key : undefined);
  const [fromKey, setFromKey] = useState<string | undefined>(existing ? refKey(existing.from) : defaultFrom);
  const from = sources.find((o) => o.key === fromKey);

  const debtTarget = kind !== 'move';
  const [mode, setMode] = useState<'paid' | 'left'>('paid');
  const [amt, setAmt] = useState(existing ? String(existing.amount) : '');
  const [date, setDate] = useState(existing?.date ?? toISO(new Date()));
  const today = toISO(new Date());
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = toISO(y);

  // Loan payments count as spending in the loan's budget unless you switch it off (a payment
  // recorded before this switch existed stays as it was until you turn it on).
  const [spend, setSpend] = useState(!existing);
  const asSpending = kind === 'loan' && spend;
  const loanCat = to ? defaultDebtCategory(categories, to.key, items.find((i) => `item:${i.id}` === to.key)?.group) : NEW_CATEGORY;
  const loanCatName = loanCat === NEW_CATEGORY ? `a new “${to?.name ?? 'Loan'} payment”` : (categories.find((c) => c.id === loanCat)?.name ?? '');

  // Paying by hand in a month the automatic payment covers: this month's payment, or an extra one?
  const guard = !existing && kind !== 'move' && to ? monthAutopay(recurring, to.key, date, loggedIds) : undefined;
  // Counted as spending, the month's interest comes out first (same as the real payment does).
  const debt = asSpending && to ? getDebts(accounts, items, txns, transfers).find((d) => d.key === to.key) : undefined;
  const interest = debt && to ? interestDue({ ...debt, balance: to.value }, txns, date) : 0;
  const typed = num(amt);
  // "New balance": what you paid is the drop in the balance, plus this month's interest when it counts as spending.
  const amount = typed === undefined ? undefined : mode === 'left' && to ? Math.round((to.value - typed + interest) * 100) / 100 : typed;
  const ok = !!to && !!from && amount !== undefined && amount > 0;

  function switchKind(k: TransferKind) {
    setKind(k);
    const t = targetsFor(k, opts);
    const toK = t.length === 1 ? t[0].key : undefined;
    setToKey(toK);
    const src = sourcesFor(k, opts, opts.find((o) => o.key === toK)?.ref);
    const last = (recent.find((x) => x.kind === k) ?? recent.find((x) => x.kind !== 'move'))?.from;
    setFromKey(last && src.some((o) => o.key === refKey(last)) ? refKey(last) : src.length === 1 ? src[0].key : undefined);
    setMode('paid');
    setAmt('');
  }

  const shiftDate = (n: number) => {
    const d = fromISO(date);
    d.setDate(d.getDate() + n);
    setDate(toISO(d));
  };

  function onSave() {
    if (!ok) return;
    if (guard?.state === 'upcoming' && guardChoice === 'month') skipRecurring(guard.r.id, guard.date);
    if (asSpending) {
      // Spending in the loan's budget that comes out of the bank and pays down the loan.
      const categoryId = ensureDebtCategory({ debtKey: to!.key, name: to!.name, emoji: to!.emoji, categoryId: loanCat === NEW_CATEGORY ? undefined : loanCat });
      if (existing) del(existing.id);
      saveTxn({
        date,
        desc: `${to!.name} payment`,
        categoryId,
        accountId: from!.ref.type === 'account' ? from!.ref.id : '',
        itemId: from!.ref.type === 'item' ? from!.ref.id : undefined,
        amount: amount!,
        direction: 'out',
        paysDebt: to!.key,
      });
      tap('success');
      router.back();
      return;
    }
    save({ id: existing?.id, kind, date, amount: amount!, from: from!.ref, to: to!.ref });
    tap('success');
    router.back();
  }

  function picker(list: MoneyOption[], sel: string | undefined, onPick: (k: string) => void, owed: boolean) {
    return (
      <View style={styles.pickList}>
        {list.map((o, i) => (
          <Tap key={o.key} onPress={() => onPick(o.key)} style={[styles.pick, i > 0 && styles.divider]}>
            <Text style={styles.pickEmoji}>{o.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.pickName} numberOfLines={1}>
                {o.name}
              </Text>
              <Text style={styles.pickSub}>{owed ? `You owe ${money(o.value, { cents: true })}` : `${money(o.value, { cents: true })} available`}</Text>
            </View>
            <View style={[styles.radio, sel === o.key && styles.radioOn]}>{sel === o.key && <View style={styles.radioDot} />}</View>
          </Tap>
        ))}
      </View>
    );
  }

  const lowersBy = amount !== undefined ? (asSpending ? Math.min(to?.value ?? 0, Math.max(0, amount - interest)) : amount) : 0;
  const toAfter = to && amount !== undefined ? Math.round((debtTarget ? to.value - lowersBy : to.value + amount) * 100) / 100 : undefined;
  const fromAfter = from && amount !== undefined ? Math.round((from.value - amount) * 100) / 100 : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{existing ? 'Edit payment' : kindLabel[kind].title}</Text>
        {existing ? (
          <Tap
            onPress={() =>
              confirmAction('Undo this payment?', 'Both balances go back to what they were before it.', 'Undo', () => {
                del(existing.id);
                router.back();
              })
            }
            style={styles.iconBtn}
          >
            <Text style={{ fontSize: 16 }}>↩︎</Text>
          </Tap>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        {!existing && (
          <View style={styles.seg}>
            {(['card', 'loan', 'move'] as TransferKind[]).map((k) => (
              <Tap key={k} onPress={() => switchKind(k)} style={[styles.segBtn, kind === k && styles.segOn]}>
                <Text style={[styles.segText, kind === k && { color: colors.brand }]}>{k === 'card' ? 'Card' : k === 'loan' ? 'Loan' : 'Move'}</Text>
              </Tap>
            ))}
          </View>
        )}

        <Text style={styles.label}>{kind === 'card' ? 'Which card?' : kind === 'loan' ? 'Which loan?' : 'Move money into'}</Text>
        {targets.length ? (
          picker(targets, toKey, (k) => {
            setToKey(k);
            if (k === fromKey) setFromKey(undefined);
          }, debtTarget)
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {kind === 'card'
                ? 'No credit cards with a balance yet. Add the amount you owe on a card under You → Accounts, or on the Worth tab under “I owe it”.'
                : kind === 'loan'
                  ? 'No loans yet. Add one on the Worth tab under “I owe it” (car loan, mortgage, student loan…).'
                  : 'Add a balance to at least two bank accounts first.'}
            </Text>
          </View>
        )}

        <Text style={styles.label}>{kind === 'move' ? 'Take it from' : 'Paid from'}</Text>
        {sources.length ? (
          picker(sources, fromKey, setFromKey, false)
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Add a balance to your bank account first (You → Accounts → tap the account → Current balance).</Text>
          </View>
        )}

        {debtTarget && (
          <View style={[styles.seg, { marginTop: 22 }]}>
            <Tap onPress={() => (setMode('paid'), setAmt(''))} style={[styles.segBtn, mode === 'paid' && styles.segOn]}>
              <Text style={[styles.segText, mode === 'paid' && { color: colors.brand }]}>Amount I paid</Text>
            </Tap>
            <Tap onPress={() => (setMode('left'), setAmt(''))} style={[styles.segBtn, mode === 'left' && styles.segOn]}>
              <Text style={[styles.segText, mode === 'left' && { color: colors.brand }]}>New balance</Text>
            </Tap>
          </View>
        )}
        <Text style={styles.label}>{!debtTarget ? 'Amount' : mode === 'paid' ? 'How much did you pay?' : `What do you owe now${to ? ` on ${to.name}` : ''}?`}</Text>
        <TextInput value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.hint} style={styles.amount} />
        {debtTarget && to && to.value > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
            <Chip
              label={`Paid in full · ${money(to.value, { cents: true })}`}
              active={mode === 'paid' && typed === to.value}
              onPress={() => (setMode('paid'), setAmt(String(to.value)))}
              color={colors.good}
            />
            {!!to.payment && (
              <Chip
                label={`Monthly payment · ${money(to.payment, { cents: true })}`}
                active={mode === 'paid' && typed === to.payment}
                onPress={() => (setMode('paid'), setAmt(String(to.payment)))}
                color={colors.ink}
              />
            )}
          </View>
        )}

        <Text style={styles.label}>When</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip label="Today" active={date === today} onPress={() => setDate(today)} color={colors.ink} />
          <Chip label="Yesterday" active={date === yesterday} onPress={() => setDate(yesterday)} color={colors.ink} />
          {/* Any day, earlier or later, like adding a transaction */}
          <View style={styles.stepper}>
            <Tap onPress={() => shiftDate(-1)} hitSlop={8} style={styles.stepBtn} accessibilityLabel="Day before">
              <Icon name="back" size={16} color={colors.ink} strokeWidth={2.4} />
            </Tap>
            <Text style={styles.stepText}>{shortDate(date)}</Text>
            <Tap onPress={() => shiftDate(1)} hitSlop={8} style={styles.stepBtn} accessibilityLabel="Day after">
              <Icon name="chevron" size={16} color={colors.ink} strokeWidth={2.4} />
            </Tap>
          </View>
        </View>
        {date > today && (
          <Text style={styles.futureNote}>
            Dated {shortDate(date)}. Your balances change as soon as you save it, and it counts in {fromISO(date).toLocaleDateString(undefined, { month: 'long' })}’s budget.
          </Text>
        )}

        {to && from && amount !== undefined && amount > 0 && (
          <View style={styles.preview}>
            <Text style={styles.previewHead}>
              {kind === 'move' ? 'Moving' : 'Paying'} {money(amount, { cents: true })}
            </Text>
            <View style={styles.pRow}>
              <Text style={styles.pName} numberOfLines={1}>
                {to.emoji} {to.name}
              </Text>
              <Text style={styles.pVal}>
                {money(to.value, { cents: true })} → <Text style={{ color: colors.good, fontWeight: '800' }}>{money(toAfter!, { cents: true })}</Text>
                {debtTarget ? ' owed' : ''}
              </Text>
            </View>
            <View style={styles.pRow}>
              <Text style={styles.pName} numberOfLines={1}>
                {from.emoji} {from.name}
              </Text>
              <Text style={styles.pVal}>
                {money(from.value, { cents: true })} → <Text style={{ fontWeight: '800', color: colors.ink }}>{money(fromAfter!, { cents: true })}</Text>
              </Text>
            </View>
            {debtTarget && toAfter! < 0 && <Text style={styles.warn}>That’s more than you owe, so {to.name} would show a credit of {money(-toAfter!, { cents: true })}.</Text>}
            {fromAfter! < 0 && <Text style={styles.warn}>This would take {from.name} below $0.</Text>}
            <Text style={styles.previewNote}>
              {asSpending
                ? `Counts as spending in your ${loanCatName} budget.${interest > 0 ? ` ${money(Math.min(interest, amount), { cents: true })} of it is this month’s interest, so ${to.name} drops by ${money(lowersBy, { cents: true })}.` : ''}`
                : kind === 'card'
                  ? 'Doesn’t count as spending. The purchases already did.'
                  : 'Doesn’t count as spending.'}
            </Text>
          </View>
        )}
        {mode === 'left' && amount !== undefined && amount <= 0 && to && (
          <Text style={[styles.warn, { marginTop: 14 }]}>That’s not lower than what you owe now ({money(to.value, { cents: true })}).</Text>
        )}

        {guard && to && <AutopayGuard guard={guard} loanName={to.name} choice={guardChoice} setChoice={setGuardChoice} />}

        {kind === 'loan' && (
          <View style={styles.spendRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.spendTitle}>Count as spending</Text>
              <Text style={styles.spendSub}>{spend ? `In your ${loanCatName} budget` : 'Only moves money to the loan'}</Text>
            </View>
            <Switch value={spend} onValueChange={setSpend} trackColor={{ true: colors.brand, false: colors.line }} />
          </View>
        )}

        <Button label={existing ? 'Save changes' : kind === 'move' ? 'Move money' : 'Record payment'} onPress={onSave} style={{ marginTop: 22, opacity: ok ? 1 : 0.4 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  seg: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 16, padding: 4 },
  segBtn: { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.card, boxShadow: '0px 2px 8px rgba(26,24,80,0.08)' } as any,
  segText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  pickList: { backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 14 },
  pick: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  pickEmoji: { fontSize: 22, width: 36 },
  pickName: { fontSize: 15, fontWeight: '600', color: colors.ink },
  pickSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.brand },
  empty: { backgroundColor: colors.warnBg, borderRadius: 16, padding: 14 },
  emptyText: { fontSize: 14, color: colors.ink, lineHeight: 20 },
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 26, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  preview: { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginTop: 22 },
  previewHead: { fontSize: 16, fontWeight: '800', color: colors.ink, marginBottom: 6 },
  pRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, gap: 10 },
  pName: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.ink },
  pVal: { fontSize: 14, color: colors.sub },
  warn: { fontSize: 13, color: colors.warnInk, fontWeight: '600', marginTop: 8, lineHeight: 18 },
  previewNote: { fontSize: 12, color: colors.faint, marginTop: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 999, borderWidth: 1, borderColor: colors.line, marginBottom: 8, paddingHorizontal: 4 },
  stepBtn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 14, fontWeight: '700', color: colors.ink, minWidth: 54, textAlign: 'center' },
  futureNote: { fontSize: 13, color: colors.sub, marginTop: 2, marginLeft: 4 },
  spendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 18 },
  spendTitle: { fontSize: 16, fontWeight: '600', color: colors.ink },
  spendSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
});
