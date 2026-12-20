import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Chip, confirmAction, Tap } from '../components/ui';
import { defaultDebtCategory, LoanPaymentFields, LoanPaymentSummary, NEW_CATEGORY, nextPayDate, usePayPlaces } from '../components/LoanPayment';
import { RecurringRow } from '../components/RecurringBits';
import { TransferList } from '../components/TransferList';
import { assetGroups, debtGroups, groupMeta, isDebt, itemValue, retirementKinds } from '../lib/networth';
import { money, uid } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { RetirementKind, WorthGroup } from '../lib/types';
import { withPro } from '../components/ProLock';

const NAME_HINTS: Partial<Record<WorthGroup, string>> = {
  cash: 'e.g. Ally high-yield savings',
  investments: 'e.g. Fidelity brokerage',
  retirement: 'e.g. Work 401(k)',
  crypto: 'e.g. Coinbase',
  property: 'e.g. Our house',
  vehicle: 'e.g. 2021 Toyota Camry',
  otherAsset: 'e.g. Wedding ring',
  creditCard: 'e.g. Store card',
  mortgage: 'e.g. Home mortgage',
  autoLoan: 'e.g. Camry loan',
  studentLoan: 'e.g. Federal student loans',
  personalLoan: 'e.g. SoFi loan',
  medical: 'e.g. Hospital bill',
  otherDebt: 'e.g. Owed to Dad',
};

function num(s: string) {
  const n = parseFloat(s.replace(/[$,%]/g, ''));
  return isNaN(n) ? undefined : n;
}

function AssetEditor() {
  const params = useLocalSearchParams<{ id?: string; group?: WorthGroup; debt?: string }>();
  const items = useStore((s) => s.worthItems);
  const save = useStore((s) => s.saveWorthItem);
  const del = useStore((s) => s.deleteWorthItem);
  const existing = params.id ? items.find((i) => i.id === params.id) : undefined;
  const transfers = useStore((s) => s.transfers);
  const allTxns = useStore((s) => s.txns);
  const live = existing ? itemValue(existing, transfers, allTxns) : undefined; // includes payments made since it was last updated

  const [owe, setOwe] = useState(existing ? isDebt(existing.group) : params.debt === '1' || (params.group ? isDebt(params.group) : false));
  const [group, setGroup] = useState<WorthGroup>(existing?.group ?? params.group ?? (owe ? 'creditCard' : 'cash'));
  const [name, setName] = useState(existing?.name ?? '');
  // Follows the live value (payments move it) until you type in it.
  const [typedValue, setValue] = useState<string | null>(null);
  const value = typedValue ?? (live !== undefined ? String(live) : '');
  const [rk, setRk] = useState<RetirementKind>(existing?.retirementKind ?? '401k');
  const [you, setYou] = useState(existing?.monthlyYou ? String(existing.monthlyYou) : '');
  const [employer, setEmployer] = useState(existing?.monthlyEmployer ? String(existing.monthlyEmployer) : '');
  const [rate, setRate] = useState(existing?.rate !== undefined ? String(existing.rate) : '');
  const [payment, setPayment] = useState(existing?.payment ? String(existing.payment) : '');
  const [inWorth, setInWorth] = useState(!existing?.hideFromNetWorth);
  const contrib = useStore((s) => (existing ? s.recurring.find((r) => r.contribTo === `item:${existing.id}`) : undefined));
  const loanPay = useStore((s) => (existing ? s.recurring.find((r) => r.payDebt === `item:${existing.id}`) : undefined));
  const categories = useStore((s) => s.categories);
  const setupLoanPayment = useStore((s) => s.setupLoanPayment);
  const setDebtDetails = useStore((s) => s.setDebtDetails);

  // A new loan sets up its monthly payment on this same screen.
  const { places, fallback } = usePayPlaces();
  const [payOn, setPayOn] = useState(true);
  const [fromKey, setFromKey] = useState<string | undefined>(fallback);
  const [day, setDay] = useState(new Date().getDate());
  const [auto, setAuto] = useState(true);
  const [catPick, setCatPick] = useState<string | null>(null);

  const groups = owe ? debtGroups : assetGroups;
  const isLoan = owe && group !== 'creditCard';
  const catId = catPick ?? defaultDebtCategory(categories, existing ? `item:${existing.id}` : undefined, group);
  const pay = num(payment);
  const from = places.find((p) => p.ref.type + ':' + p.ref.id === fromKey);
  const settingUp = !existing && isLoan && payOn;
  const payOk = !settingUp || (pay !== undefined && pay > 0 && !!from);
  const v = num(value);
  const nameOk = name.trim() !== '' && v !== undefined && v >= 0;
  const meta = groupMeta(group);
  const ok = nameOk && payOk;

  function switchSide(debt: boolean) {
    setOwe(debt);
    setGroup(debt ? 'creditCard' : 'cash');
  }

  function onSave() {
    if (!ok) return;
    const retire = group === 'retirement';
    const debt = isDebt(group);
    const changed = !existing || (typedValue !== null && Math.abs(v! - live!) >= 0.005);
    const id = existing?.id ?? uid();
    save({
      id,
      name: name.trim(),
      group,
      // Unchanged: keep the stored value and its date so past payments keep counting.
      value: changed ? v! : existing!.value,
      reanchor: changed,
      retirementKind: retire ? rk : undefined,
      monthlyYou: retire ? num(you) : undefined,
      monthlyEmployer: retire ? num(employer) : undefined,
      rate: debt ? num(rate) : undefined,
      payment: debt ? num(payment) : undefined,
      hideFromNetWorth: !inWorth,
    });
    // A new loan's monthly payment: budget, bank, debt and net worth all from this one setup.
    if (settingUp) {
      const key = `item:${id}`;
      setupLoanPayment({
        debtKey: key,
        name: name.trim(),
        emoji: meta.emoji,
        amount: pay!,
        day,
        from: from!.ref,
        auto,
        categoryId: catId === NEW_CATEGORY ? undefined : catId,
        startTomorrow: true,
      });
      setDebtDetails({ type: 'item', id }, { dueDay: day });
    }
    // A new 401(k)/IRA goes straight to setting up its paycheck contributions.
    if (!existing && retire) router.replace({ pathname: '/contrib', params: { key: `item:${id}` } });
    else router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{existing ? `Edit ${owe ? 'debt' : 'asset'}` : owe ? 'Add something you owe' : 'Add something you own'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        {!existing && (
          <View style={styles.seg}>
            <Tap onPress={() => switchSide(false)} style={[styles.segBtn, !owe && styles.segOn]}>
              <Text style={[styles.segText, !owe && { color: colors.good }]}>I own it</Text>
            </Tap>
            <Tap onPress={() => switchSide(true)} style={[styles.segBtn, owe && styles.segOn]}>
              <Text style={[styles.segText, owe && { color: colors.bad }]}>I owe it</Text>
            </Tap>
          </View>
        )}

        <Text style={styles.label}>Type</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {groups.map((x) => (
            <Chip key={x.g} label={`${x.emoji} ${x.label}`} active={group === x.g} onPress={() => setGroup(x.g)} color={colors.ink} />
          ))}
        </View>
        {'hint' in meta && <Text style={styles.help}>{meta.hint}</Text>}

        {group === 'retirement' && (
          <>
            <Text style={styles.label}>Account type</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {retirementKinds.map((x) => (
                <Chip key={x.k} label={x.label} active={rk === x.k} onPress={() => setRk(x.k)} color={colors.brand} />
              ))}
            </View>
          </>
        )}

        <Text style={styles.label}>Name</Text>
        <TextInput value={name} onChangeText={setName} placeholder={NAME_HINTS[group]} placeholderTextColor={colors.faint} style={styles.input} />

        <Text style={styles.label}>{owe ? 'Amount you owe' : group === 'property' || group === 'vehicle' || group === 'otherAsset' ? 'What it’s worth today' : 'Current balance'}</Text>
        <TextInput value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.input} />
        {(group === 'property' || group === 'vehicle') && (
          <Text style={styles.help}>
            {group === 'property'
              ? 'A Zillow or Redfin estimate is a good starting point. Add the mortgage separately under “I owe it”.'
              : 'Kelley Blue Book’s private-party value is a good estimate. Add any car loan separately under “I owe it”.'}
          </Text>
        )}

        {group === 'retirement' && existing && (
          <>
            <Text style={styles.label}>Contributions</Text>
            {contrib ? (
              <View style={styles.contribCard}>
                <RecurringRow r={contrib} first />
              </View>
            ) : (
              <Tap onPress={() => router.push({ pathname: '/contrib', params: { key: `item:${existing.id}` } })} style={styles.payBtn}>
                <Text style={styles.payText}>🔁  {existing.monthlyYou ? 'Start adding these every payday' : 'Set up automatic contributions'}</Text>
              </Tap>
            )}
          </>
        )}
        {group === 'retirement' && !contrib && (
          <>
            <Text style={styles.label}>You put in each month (optional)</Text>
            <Text style={[styles.help, { marginTop: -4, marginBottom: 8 }]}>
              Only used for your retirement estimate. It doesn’t add to the balance. To add it every payday, use automatic contributions.
            </Text>
            <TextInput value={you} onChangeText={setYou} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.input} />
            {(rk === '401k' || rk === 'roth401k' || rk === '403b' || rk === 'hsa') && (
              <>
                <Text style={styles.label}>Employer adds each month (optional)</Text>
                <TextInput value={employer} onChangeText={setEmployer} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.input} />
                <Text style={styles.help}>Your pay stub usually shows the employer match in dollars.</Text>
              </>
            )}
          </>
        )}

        {owe && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Interest rate</Text>
              <TextInput value={rate} onChangeText={setRate} keyboardType="decimal-pad" placeholder="e.g. 6.5%" placeholderTextColor={colors.faint} style={styles.input} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Monthly payment</Text>
              <TextInput value={payment} onChangeText={setPayment} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.input} />
            </View>
          </View>
        )}

        {!existing && isLoan && (
          <>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.switchText}>Set up the monthly payment</Text>
                <Text style={styles.help}>One setup: it comes out of your bank, counts in your budget, and pays down this loan.</Text>
              </View>
              <Switch value={payOn} onValueChange={setPayOn} trackColor={{ true: colors.brand, false: colors.line }} />
            </View>
            {payOn && (
              <>
                {pay === undefined && <Text style={[styles.help, { marginTop: 10 }]}>Enter the monthly payment above.</Text>}
                <LoanPaymentFields
                  loanName={name || meta.label}
                  fromKey={fromKey}
                  setFromKey={setFromKey}
                  day={day}
                  setDay={setDay}
                  auto={auto}
                  setAuto={setAuto}
                  catId={catId}
                  setCatId={setCatPick}
                />
                {pay !== undefined && pay > 0 && from && (
                  <LoanPaymentSummary
                    amount={money(pay, { cents: true })}
                    day={day}
                    fromName={from.name}
                    loanName={name.trim() || 'this loan'}
                    first={nextPayDate(day, (() => {
                      const t = new Date();
                      t.setDate(t.getDate() + 1);
                      return t;
                    })())}
                    catName={catId === NEW_CATEGORY ? `new “${name.trim() || 'Loan'} payment”` : (categories.find((c) => c.id === catId)?.name ?? '')}
                  />
                )}
              </>
            )}
          </>
        )}
        {existing && isLoan && (
          <>
            <Text style={styles.label}>Monthly payment</Text>
            {loanPay ? (
              <View style={styles.contribCard}>
                <RecurringRow r={loanPay} first />
              </View>
            ) : (
              <Tap onPress={() => router.push({ pathname: '/debt-autopay', params: { key: `item:${existing.id}` } })} style={[styles.payBtn, { marginTop: 0 }]}>
                <Text style={styles.payText}>🔁  Set up the monthly payment</Text>
              </Tap>
            )}
          </>
        )}

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchText}>Count toward net worth</Text>
            <Text style={styles.help}>
              {inWorth ? 'Included in your totals.' : isDebt(group) ? 'Left out of net worth, but still in your Debt tab plan.' : 'Still listed on the Worth tab, just left out of the totals.'}
            </Text>
          </View>
          <Switch value={inWorth} onValueChange={setInWorth} trackColor={{ true: colors.brand, false: colors.line }} />
        </View>

        {existing && (isDebt(existing.group) || ['cash', 'investments', 'crypto'].includes(existing.group)) && (
          <>
            <Tap
              style={styles.payBtn}
              onPress={() =>
                router.push({
                  pathname: '/transfer',
                  params: isDebt(existing.group)
                    ? { kind: existing.group === 'creditCard' ? 'card' : 'loan', to: `item:${existing.id}` }
                    : { kind: 'move', from: `item:${existing.id}` },
                })
              }
            >
              <Text style={styles.payText}>
                {existing.group === 'creditCard' ? '💳  Pay this card' : isDebt(existing.group) ? '🏦  Make a payment' : '↔️  Move money from here'}
              </Text>
            </Tap>
            {transfers.some((t) => t.to.id === existing.id || t.from.id === existing.id) && (
              <>
                <Text style={styles.label}>Payments & transfers</Text>
                <TransferList only={{ type: 'item', id: existing.id }} />
              </>
            )}
          </>
        )}

        <Button label={existing ? 'Save' : settingUp ? 'Add loan & payment' : 'Add'} onPress={onSave} style={{ marginTop: 26, opacity: ok ? 1 : 0.4 }} />
        {existing && (
          <Button
            label="Delete"
            kind="danger"
            style={{ marginTop: 12 }}
            onPress={() =>
              confirmAction(`Delete ${existing.name}?`, 'It comes off your net worth. Your past chart stays as it was.', () => {
                del(existing.id);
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
  seg: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 16, padding: 4 },
  segBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.card, boxShadow: '0px 2px 8px rgba(26,24,80,0.08)' } as any,
  segText: { fontSize: 15, fontWeight: '700', color: colors.sub },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 18, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 22 },
  switchText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  contribCard: { backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 14 },
  payBtn: { backgroundColor: tc('#ECEAFE'), borderRadius: 16, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
  payText: { fontSize: 16, fontWeight: '700', color: colors.brand },
  help: { fontSize: 13, color: colors.sub, marginTop: 4, marginHorizontal: 4, lineHeight: 18 },
  input: { backgroundColor: colors.card, borderRadius: 16, height: 52, paddingHorizontal: 16, fontSize: 17, color: colors.ink, outlineStyle: 'none' } as any,
});

export default withPro(AssetEditor, 'assets', { modal: true });
