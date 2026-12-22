import { useIsPro } from '../lib/plan';
import { ProLock } from '../components/ProLock';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateField, DayField } from '../components/DatePick';
import { Icon } from '../components/Icon';
import { Chip, Tap, tap } from '../components/ui';
import { fromISO, money, toISO, uid } from '../lib/format';
import { retirementKinds } from '../lib/networth';
import {
  AccountDraft,
  bankAccounts,
  BILL_SUGGESTIONS,
  BillDraft,
  CardDraft,
  defaultBank,
  GOAL_SUGGESTIONS,
  GoalDraft,
  LOAN_KINDS,
  LoanDraft,
  mainIncome,
  num,
  PaycheckDraft,
  paycheckMonthly,
  PER_MONTH,
  plusDays,
  RetireDraft,
  saveAccounts,
  saveAmounts,
  saveDebts,
  savePaycheckAndBills,
  saveSavings,
} from '../lib/setup';
import { SETUP_STEPS, SetupStep, STEP_INFO } from '../lib/setupSteps';
import { useStore } from '../lib/store';
import { queueTour } from '../lib/tour';
import { colors, typeMeta, typeOrder } from '../lib/theme';
import { AccountKind, CategoryType, Freq } from '../lib/types';

type Mode = 'first' | 'one' | 'again';
const key = () => uid();
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const pretty = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * The guided setup after sign-up: bank accounts, budget amounts, paycheck & bills, cards & loans,
 * savings & retirement. Every step can be skipped; skipped ones wait on Home under "Finish setting up".
 * ?mode=first (after sign-up) | again (from Settings; adds to what's there) | one&step=… (from Home)
 */
export default function Setup() {
  const params = useLocalSearchParams<{ mode?: Mode; step?: SetupStep }>();
  const mode: Mode = params.mode === 'one' || params.mode === 'again' ? params.mode : 'first';
  const insets = useSafeAreaInsets();
  const todo = useStore((s) => s.setupTodo);
  const setTodo = useStore((s) => s.setSetupTodo);
  const pro = useIsPro();
  // Basic: just accounts and budget amounts (bills, cards & loans, and savings are Pro).
  const steps: SetupStep[] = (mode === 'one' && params.step && SETUP_STEPS.includes(params.step) ? [params.step] : [...SETUP_STEPS]).filter((st) => pro || st === 'accounts' || st === 'amounts');
  const startAt = mode === 'first' && params.step ? Math.max(0, steps.indexOf(params.step)) : 0;
  const [i, setI] = useState(startAt);
  const [results, setResults] = useState<Partial<Record<SetupStep, 'done' | 'skipped'>>>({});
  const [done, setDone] = useState(false);
  const step = steps[i];

  function leave() {
    if (mode === 'first') queueTour();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  function next(saved: boolean) {
    tap(saved ? 'success' : 'light');
    const cur = useStore.getState().setupTodo;
    if (saved) setTodo(cur.filter((x) => x !== step));
    else if (mode === 'first' && !cur.includes(step)) setTodo([...cur, step]);
    setResults((r) => ({ ...r, [step]: saved ? 'done' : 'skipped' }));
    if (mode === 'one') return leave();
    if (i + 1 < steps.length) setI(i + 1);
    else setDone(true);
  }

  if (!step) return <ProLock feature="recurring" modal />;

  if (done) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top + 30, paddingBottom: Math.max(insets.bottom, 20) }]}>
        <ScrollView contentContainerStyle={{ padding: 24 }}>
          <Text style={{ fontSize: 56, textAlign: 'center' }}>🎉</Text>
          <Text style={[styles.q, { textAlign: 'center' }]}>{Object.values(results).includes('done') ? 'You’re all set up!' : 'Nothing changed'}</Text>
          <Text style={[styles.qs, { textAlign: 'center' }]}>Everything you added already shows on Home, Budget, Calendar, Net worth and Debts.</Text>
          <View style={[styles.card, { marginTop: 24 }]}>
            {steps.map((st, k) => {
              const r = results[st];
              const left = todo.includes(st);
              return (
                <View key={st} style={[styles.sumRow, k > 0 && styles.divider]}>
                  <Text style={{ fontSize: 22, width: 34 }}>{STEP_INFO[st].emoji}</Text>
                  <Text style={[styles.rowTitle, { flex: 1 }]}>{STEP_INFO[st].title}</Text>
                  <Text style={[styles.sumState, { color: left || r === 'skipped' ? colors.warnInk : colors.good }]}>{left ? 'Finish later' : r === 'skipped' ? 'Skipped' : 'Done ✓'}</Text>
                </View>
              );
            })}
          </View>
          {todo.length ? <Text style={styles.hint}>Skipped steps wait for you on Home under “Finish setting up”.</Text> : null}
        </ScrollView>
        <View style={{ paddingHorizontal: 24 }}>
          <Tap onPress={() => (mode === 'first' && queueTour(), router.replace('/'))} style={styles.primary}>
            <Text style={styles.primaryText}>Go to my budget</Text>
          </Tap>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        {i > 0 ? (
          <Tap onPress={() => setI(i - 1)} style={styles.iconBtn} accessibilityLabel="Back">
            <Icon name="back" size={20} color={colors.ink} />
          </Tap>
        ) : (
          <View style={{ width: 40 }} />
        )}
        {steps.length > 1 ? (
          <View style={styles.dots}>
            {steps.map((st, k) => (
              <View key={st} style={[styles.pdot, k <= i && { backgroundColor: colors.brand, width: 22 }]} />
            ))}
          </View>
        ) : (
          <Text style={styles.topTitle}>{STEP_INFO[step].title}</Text>
        )}
        <Tap onPress={leave} style={styles.laterBtn} accessibilityLabel="Finish later">
          <Text style={styles.laterText}>{mode === 'one' ? 'Close' : 'Later'}</Text>
        </Tap>
      </View>
      {step === 'accounts' && <AccountsStep key={step} onNext={next} />}
      {step === 'amounts' && <AmountsStep key={step} onNext={next} />}
      {step === 'bills' && <BillsStep key={step} onNext={next} />}
      {step === 'debts' && <DebtsStep key={step} onNext={next} />}
      {step === 'savings' && <SavingsStep key={step} onNext={next} />}
    </KeyboardAvoidingView>
  );
}

// ---------------------------------------------------------------- shared bits

function Frame({ step, sub, children, onSave, onSkip, saveLabel = 'Save & continue', canSave = true }: { step: SetupStep; sub: string; children: React.ReactNode; onSave: () => void; onSkip: () => void; saveLabel?: string; canSave?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>
          {STEP_INFO[step].emoji} {STEP_INFO[step].title}
        </Text>
        <Text style={styles.q}>{STEP_INFO[step].short}</Text>
        <Text style={styles.qs}>{sub}</Text>
        {children}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <Tap once onPress={canSave ? onSave : undefined} style={[styles.primary, !canSave && { opacity: 0.4 }]} disabled={!canSave}>
          <Text style={styles.primaryText}>{saveLabel}</Text>
        </Tap>
        <Tap onPress={onSkip} style={styles.skip}>
          <Text style={styles.skipText}>Skip for now</Text>
        </Tap>
      </View>
    </>
  );
}

function Field({ label, value, onChange, placeholder, money: isMoney, suffix, flex = 1, autoFocus }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; money?: boolean; suffix?: string; flex?: number; autoFocus?: boolean }) {
  return (
    <View style={{ flex }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        {isMoney ? <Text style={styles.dollar}>$</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.hint}
          keyboardType={isMoney || suffix ? 'decimal-pad' : 'default'}
          style={styles.input}
          autoFocus={autoFocus}
          accessibilityLabel={label}
        />
        {suffix ? <Text style={styles.dollar}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

function DayPick({ label, day, onChange }: { label: string; day: number; onChange: (d: number) => void }) {
  return <DayField label={label} day={day} onChange={(d) => d !== undefined && onChange(d)} />;
}

function Row({ children, onRemove, title }: { children: React.ReactNode; onRemove?: () => void; title?: string }) {
  return (
    <View style={styles.card}>
      {title || onRemove ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
          <Text style={[styles.rowTitle, { flex: 1 }]}>{title}</Text>
          {onRemove ? (
            <Tap onPress={onRemove} style={styles.x} accessibilityLabel={`Remove ${title ?? 'this'}`}>
              <Text style={styles.xText}>✕</Text>
            </Tap>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

function Pick<T extends string>({ label, value, options, onChange }: { label?: string; value?: T; options: { k: T; label: string }[]; onChange: (k: T) => void }) {
  return (
    <View style={{ marginTop: 10 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chips}>
        {options.map((o) => (
          <Chip key={o.k} label={o.label} active={value === o.k} onPress={() => onChange(o.k)} color={colors.ink} />
        ))}
      </View>
    </View>
  );
}

function AddBtn({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} style={styles.addBtn}>
      <Text style={styles.addText}>＋ {label}</Text>
    </Tap>
  );
}

function Already({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <View style={styles.already}>
      <Text style={styles.alreadyHead}>Already set up</Text>
      {lines.map((l, k) => (
        <Text key={k} style={styles.alreadyLine}>
          ✓ {l}
        </Text>
      ))}
    </View>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <Text style={styles.h}>{children}</Text>;
const gap = { flexDirection: 'row' as const, gap: 10, marginTop: 10 };

function useBankOptions() {
  const accounts = useStore((s) => s.accounts);
  return useMemo(() => bankAccounts({ accounts }).map((a) => ({ k: a.id, label: a.name })), [accounts]);
}

// ---------------------------------------------------------------- 1. accounts

const BANK_KINDS: { k: AccountKind; label: string }[] = [
  { k: 'checking', label: '🏦 Checking' },
  { k: 'savings', label: '🐷 Savings' },
  { k: 'debit', label: '🏧 Debit card' },
  { k: 'cash', label: '💵 Cash' },
];

function AccountsStep({ onNext }: { onNext: (saved: boolean) => void }) {
  const s = useStore();
  const used = useMemo(() => new Set(s.txns.map((t) => t.accountId)), [s.txns]);
  const [rows, setRows] = useState<AccountDraft[]>(() => {
    const have = bankAccounts(s).map((a) => ({ key: key(), id: a.id, name: a.name, kind: a.kind, balance: typeof a.balance === 'number' ? String(a.balance) : '' }));
    return have.length ? have : [{ key: key(), name: '', kind: 'checking', balance: '' }];
  });
  const [removed, setRemoved] = useState<string[]>([]);
  const set = (k: string, p: Partial<AccountDraft>) => setRows((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));

  function save() {
    for (const id of removed) s.deleteAccount(id);
    saveAccounts(rows);
    onNext(true);
  }

  return (
    <Frame step="accounts" sub="Where your money lives: checking, savings, cash. Rename them to match your bank (like “Wells Fargo checking”) and enter today’s balance so your net worth and calendar are right." onSave={save} onSkip={() => onNext(false)}>
      {rows.map((r, k) => (
        <Row
          key={r.key}
          title={r.name || `Account ${k + 1}`}
          onRemove={!r.id || !used.has(r.id) ? () => (setRows((x) => x.filter((y) => y.key !== r.key)), r.id && setRemoved((x) => [...x, r.id!])) : undefined}
        >
          <View style={gap}>
            <Field label="Name" value={r.name} onChange={(v) => set(r.key, { name: v })} placeholder="e.g. Wells Fargo checking" flex={1.4} />
            <Field label="Balance today" value={r.balance} onChange={(v) => set(r.key, { balance: v })} placeholder="0.00" money />
          </View>
          <Pick value={r.kind} options={BANK_KINDS} onChange={(k2) => set(r.key, { kind: k2 })} />
        </Row>
      ))}
      <AddBtn label="Add another account" onPress={() => setRows((r) => [...r, { key: key(), name: '', kind: r.some((x) => x.kind === 'checking' || x.kind === 'debit') ? 'savings' : 'checking', balance: '' }])} />
      <Text style={styles.hint}>Credit cards come a couple of steps later, with your loans.</Text>
    </Frame>
  );
}

// ---------------------------------------------------------------- 2. amounts

const NEW_TYPES: { k: CategoryType; label: string; emoji: string }[] = [
  { k: 'fixed', label: 'Bill', emoji: '🧾' },
  { k: 'variable', label: 'Spending', emoji: '🛍' },
  { k: 'savings', label: 'Savings', emoji: '🐷' },
  { k: 'giving', label: 'Giving', emoji: '❤️' },
];

function AmountsStep({ onNext }: { onNext: (saved: boolean) => void }) {
  const s = useStore();
  const inc = mainIncome(s);
  const [income, setIncome] = useState(inc?.budget ? String(inc.budget) : '');
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(s.categories.map((c) => [c.id, c.budget ? String(c.budget) : ''])));
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<CategoryType>('variable');
  const otherIncome = s.categories.filter((c) => c.type === 'income' && c.id !== inc?.id).reduce((a, c) => a + (num(vals[c.id]) ?? 0), 0);
  const totalIn = (num(income) ?? 0) + otherIncome;
  const planned = s.categories.filter((c) => c.type !== 'income').reduce((a, c) => a + (num(vals[c.id]) ?? 0), 0);
  const left = totalIn - planned;

  function addCat() {
    const name = newName.trim();
    if (!name) return;
    const id = `c-${uid()}`;
    s.saveCategory({ id, name, type: newType, budget: 0, emoji: NEW_TYPES.find((t) => t.k === newType)!.emoji });
    setVals((v) => ({ ...v, [id]: '' }));
    setNewName('');
  }

  return (
    <Frame step="amounts" sub="How much you plan for each category every month. Bills you add next will bump a category up if it’s too low." onSave={() => (saveAmounts(vals, income), onNext(true))} onSkip={() => onNext(false)}>
      <View style={[styles.card, { marginTop: 18 }]}>
        <Field label="Take-home pay each month" value={income} onChange={setIncome} placeholder="0" money />
      </View>
      <View style={[styles.leftBar, { backgroundColor: left < -0.5 ? colors.badBg : left > 0.5 ? colors.warnBg : colors.goodBg }]}>
        <Text style={[styles.leftText, { color: left < -0.5 ? colors.bad : left > 0.5 ? colors.warnInk : colors.good }]}>
          {totalIn <= 0 ? `Planned ${money(planned)} a month` : left < -0.5 ? `Over by ${money(-left)}` : left > 0.5 ? `${money(left)} left to plan` : 'Every dollar has a job ✓'}
        </Text>
        <Text style={styles.leftSub}>
          {money(planned)} planned of {money(totalIn)}
        </Text>
      </View>
      {typeOrder
        .filter((t) => t !== 'income')
        .map((t) => {
          const list = s.categories.filter((c) => c.type === t);
          if (!list.length) return null;
          return (
            <View key={t}>
              <H>{typeMeta[t].plural}</H>
              <View style={[styles.card, { paddingVertical: 4 }]}>
                {list.map((c, k) => (
                  <View key={c.id} style={[styles.amtRow, k > 0 && styles.divider]}>
                    <Text style={{ fontSize: 20, width: 32 }}>{c.emoji}</Text>
                    <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <View style={[styles.inputWrap, { width: 116, marginTop: 0 }]}>
                      <Text style={styles.dollar}>$</Text>
                      <TextInput
                        value={vals[c.id] ?? ''}
                        onChangeText={(v) => setVals((x) => ({ ...x, [c.id]: v }))}
                        placeholder="0"
                        placeholderTextColor={colors.hint}
                        keyboardType="decimal-pad"
                        style={styles.input}
                        accessibilityLabel={`${c.name} budget`}
                      />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      <H>Add a category</H>
      <View style={styles.card}>
        <Field label="Name" value={newName} onChange={setNewName} placeholder="e.g. Coffee" />
        <Pick value={newType} options={NEW_TYPES.map((t) => ({ k: t.k, label: `${t.emoji} ${t.label}` }))} onChange={setNewType} />
        <AddBtn label="Add category" onPress={addCat} />
      </View>
    </Frame>
  );
}

// ---------------------------------------------------------------- 3. paycheck & bills

const FREQS: { k: Freq; label: string }[] = [
  { k: 'biweekly', label: 'Every 2 weeks' },
  { k: 'twiceMonthly', label: 'Twice a month' },
  { k: 'weekly', label: 'Weekly' },
  { k: 'monthly', label: 'Monthly' },
];

function BillsStep({ onNext }: { onNext: (saved: boolean) => void }) {
  const s = useStore();
  const banks = useBankOptions();
  const bank = defaultBank(s);
  const today = toISO(new Date());
  const hasPay = s.recurring.find((r) => r.direction === 'in' && !r.contribTo && !r.paused);
  const newPay = (name: string): PaycheckDraft => ({ key: key(), name, on: true, amount: '', freq: 'biweekly', day: 1, day2: 15, next: today, to: bank, auto: true });
  // First time: one paycheck to fill in. Again from Settings: the ones already there are listed, add more with the button.
  const [pays, setPays] = useState<PaycheckDraft[]>(() => (hasPay ? [] : [newPay('Paycheck')]));
  const setP = (k: string, p: Partial<PaycheckDraft>) => setPays((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const incomePays = s.recurring.filter((r) => r.direction === 'in' && !r.contribTo && !r.paused);
  const [bills, setBills] = useState<BillDraft[]>([]);
  const [openCat, setOpenCat] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const setB = (k: string, p: Partial<BillDraft>) => setBills((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const existing = s.recurring.filter((r) => r.direction === 'out' && !r.goalId && !r.contribTo && !r.payDebt && !r.paused);
  const haveNames = new Set([...existing.map((r) => r.desc.toLowerCase()), ...bills.map((b) => b.name.toLowerCase())]);
  const billCats = s.categories.filter((c) => c.type === 'fixed' || c.type === 'variable' || c.type === 'giving');
  
  function addBill(name = '', emoji = '🧾', cat?: string) {
    const catId = cat ? (s.categories.some((c) => c.id === cat) ? cat : `starter:${cat}`) : (billCats.find((c) => c.type === 'fixed')?.id ?? billCats[0]?.id ?? '');
    setBills((b) => [...b, { key: key(), name, emoji, categoryId: catId, amount: '', day: 1, auto: true, from: bank }]);
  }
  const catName = (id: string) => (id.startsWith('starter:') ? `${BILL_SUGGESTIONS.find((x) => x.cat === id.slice(8))?.emoji ?? ''} new “${id.slice(8)}” category` : (s.categories.find((c) => c.id === id)?.name ?? 'Pick one'));

  function save() {
    if (!bank) return setNote('Add a bank account first (step 1) so bills know where they’re paid from.');
    const r = savePaycheckAndBills(pays, bills);
    if (r.raised.length) setNote('');
    onNext(true);
  }

  return (
    <Frame step="bills" sub="Anything that repeats. Automatic ones log themselves on the day; ✋ ones ask you first. Loan and card payments come in the next step." onSave={save} onSkip={() => onNext(false)}>
      {!bank ? <Text style={[styles.hint, { color: colors.bad }]}>Add a bank account first (step 1) so paychecks and bills know which account to use.</Text> : null}
      <H>💼 {incomePays.length + pays.length > 1 ? 'Paychecks' : 'Paycheck'}</H>
      {incomePays.length ? <Already lines={incomePays.map((r) => `${r.desc}: ${money(r.amount, { cents: true })} ${FREQS.find((f) => f.k === r.freq)?.label.toLowerCase() ?? ''}`)} /> : null}
      {pays.map((pay, idx) => {
        const fields = (
          <>
            <View style={gap}>
              <Field label="Name" value={pay.name} onChange={(v) => setP(pay.key, { name: v })} placeholder="e.g. Main job" flex={1.3} />
              <Field label="Each paycheck" value={pay.amount} onChange={(v) => setP(pay.key, { amount: v })} placeholder="0" money />
            </View>
            <Pick label="How often?" value={pay.freq} options={FREQS} onChange={(f) => setP(pay.key, { freq: f })} />
            {pay.freq === 'weekly' || pay.freq === 'biweekly' ? (
              <View style={gap}>
                <DateField label="Next payday" value={pay.next} min={today} onChange={(d) => setP(pay.key, { next: d })} />
              </View>
            ) : (
              <View style={gap}>
                <DayPick label="Payday" day={pay.day} onChange={(d) => setP(pay.key, { day: d })} />
                {pay.freq === 'twiceMonthly' ? <DayPick label="Second payday" day={pay.day2} onChange={(d) => setP(pay.key, { day2: d })} /> : null}
              </View>
            )}
            {banks.length > 1 ? <Pick label="Goes into" value={pay.to} options={banks} onChange={(k2) => setP(pay.key, { to: k2 })} /> : null}
            <Pick value={pay.auto ? 'a' : 'm'} options={[{ k: 'a', label: '⚡ Log it automatically' }, { k: 'm', label: '✋ Ask me each time' }]} onChange={(k2) => setP(pay.key, { auto: k2 === 'a' })} />
            {num(pay.amount) ? <Text style={styles.hint}>About {money(paycheckMonthly(pay))} a month.</Text> : null}
          </>
        );
        // The very first paycheck has an on/off switch (some people don't get a regular one); extra ones can be removed.
        if (idx === 0 && !incomePays.length) {
          return (
            <View key={pay.key} style={styles.card}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.rowTitle, { flex: 1 }]}>I get a regular paycheck</Text>
                <Switch value={pay.on} onValueChange={(v) => setP(pay.key, { on: v })} trackColor={{ true: colors.brand, false: colors.line }} accessibilityLabel="I get a regular paycheck" />
              </View>
              {pay.on ? fields : null}
            </View>
          );
        }
        return (
          <Row key={pay.key} title={`💼 ${pay.name.trim() || 'Another paycheck'}`} onRemove={() => setPays((x) => x.filter((y) => y.key !== pay.key))}>
            {fields}
          </Row>
        );
      })}
      {incomePays.length || pays[0]?.on ? <AddBtn label={incomePays.length || pays.length ? 'Add another paycheck' : 'Add a paycheck'} onPress={() => setPays((p) => [...p, newPay(p.length || incomePays.length ? '' : 'Paycheck')])} /> : null}
      {(() => {
        const listed = pays.filter((p) => p.on && num(p.amount));
        if (listed.length + incomePays.length < 2) return null;
        const total = listed.reduce((a, p) => a + paycheckMonthly(p), 0) + incomePays.reduce((a, r) => a + r.amount * PER_MONTH[r.freq], 0);
        return <Text style={[styles.hint, { fontWeight: '700', color: colors.ink }]}>All paychecks together: about {money(total)} a month. That becomes your monthly income.</Text>;
      })()}

      <H>🧾 Bills & autopays</H>
      <Already lines={existing.map((r) => `${r.desc}: ${money(r.amount, { cents: true })}${r.day ? ` on the ${ord(r.day)}` : ''}`)} />
      <Text style={styles.label}>Tap to add</Text>
      <View style={styles.chips}>
        {BILL_SUGGESTIONS.filter((b) => !haveNames.has(b.name.toLowerCase())).map((b) => (
          <Chip key={b.name} label={`${b.emoji} ${b.name}`} onPress={() => addBill(b.name, b.emoji, b.cat)} color={colors.ink} />
        ))}
      </View>
      {bills.map((b) => (
        <Row key={b.key} title={`${b.emoji} ${b.name || 'New bill'}`} onRemove={() => setBills((x) => x.filter((y) => y.key !== b.key))}>
          <View style={gap}>
            <Field label="Name" value={b.name} onChange={(v) => setB(b.key, { name: v })} placeholder="e.g. Electric" flex={1.3} />
            <Field label="Amount" value={b.amount} onChange={(v) => setB(b.key, { amount: v })} placeholder="0.00" money autoFocus={!!b.name} />
          </View>
          <View style={gap}>
            <DayPick label="Due each month" day={b.day} onChange={(d) => setB(b.key, { day: d })} />
          </View>
          <Tap onPress={() => setOpenCat(openCat === b.key ? null : b.key)} style={{ marginTop: 10 }}>
            <Text style={styles.label}>
              Budget category: <Text style={{ color: colors.brand, fontWeight: '700' }}>{catName(b.categoryId)} ▾</Text>
            </Text>
          </Tap>
          {openCat === b.key ? (
            <View style={styles.chips}>
              {billCats.map((c) => (
                <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={b.categoryId === c.id} onPress={() => (setB(b.key, { categoryId: c.id }), setOpenCat(null))} color={colors.ink} />
              ))}
            </View>
          ) : null}
          {banks.length > 1 ? <Pick label="Paid from" value={b.from} options={banks} onChange={(k2) => setB(b.key, { from: k2 })} /> : null}
          <Pick value={b.auto ? 'a' : 'm'} options={[{ k: 'a', label: '⚡ Autopay' }, { k: 'm', label: '✋ I pay it myself' }]} onChange={(k2) => setB(b.key, { auto: k2 === 'a' })} />
        </Row>
      ))}
      <AddBtn label="Something else" onPress={() => addBill()} />
      {note ? <Text style={[styles.hint, { color: colors.bad }]}>{note}</Text> : null}
    </Frame>
  );
}

// ---------------------------------------------------------------- 4. cards & loans

function DebtsStep({ onNext }: { onNext: (saved: boolean) => void }) {
  const s = useStore();
  const banks = useBankOptions();
  const bank = defaultBank(s);
  const used = useMemo(() => new Set(s.txns.map((t) => t.accountId)), [s.txns]);
  // Cards with a balance already entered are done; blank ones (like the starter "Credit card") are to fill in.
  const doneCards = s.accounts.filter((a) => a.kind === 'credit' && typeof a.balance === 'number');
  const [cards, setCards] = useState<CardDraft[]>(() =>
    s.accounts.filter((a) => a.kind === 'credit' && typeof a.balance !== 'number').map((a) => ({ key: key(), id: a.id, name: a.name, balance: '', apr: '', min: '', dueDay: 15, autopay: 'none', from: bank })),
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const [loans, setLoans] = useState<LoanDraft[]>([]);
  const loansHave = s.worthItems.filter((w) => ['mortgage', 'autoLoan', 'studentLoan', 'personalLoan', 'medical', 'otherDebt'].includes(w.group));
  const setC = (k: string, p: Partial<CardDraft>) => setCards((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const setL = (k: string, p: Partial<LoanDraft>) => setLoans((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));

  function save() {
    // A blank starter card the person didn't fill in: they don't have one, so it goes.
    const blankIds = cards.filter((c) => c.id && num(c.balance) === undefined && !used.has(c.id)).map((c) => c.id!);
    saveDebts(cards, loans, [...removed, ...blankIds]);
    onNext(true);
  }

  return (
    <Frame step="debts" sub="Cards and loans go on your Debts tab and net worth. A loan’s monthly payment is set up in one go: it comes out of your bank, counts in your budget and lowers what you owe." onSave={save} onSkip={() => onNext(false)}>
      <H>💳 Credit cards</H>
      <Already lines={doneCards.map((a) => `${a.name}: ${money(a.balance ?? 0, { cents: true })} owed`)} />
      {cards.map((c) => (
        <Row key={c.key} title={`💳 ${c.name || 'New card'}`} onRemove={() => (setCards((x) => x.filter((y) => y.key !== c.key)), c.id && !used.has(c.id) && setRemoved((x) => [...x, c.id!]))}>
          <View style={gap}>
            <Field label="Card name" value={c.name} onChange={(v) => setC(c.key, { name: v })} placeholder="e.g. Chase Freedom" flex={1.3} />
            <Field label="Owed today" value={c.balance} onChange={(v) => setC(c.key, { balance: v })} placeholder="0.00" money />
          </View>
          <View style={gap}>
            <Field label="APR" value={c.apr} onChange={(v) => setC(c.key, { apr: v })} placeholder="24.99" suffix="%" />
            <Field label="Minimum" value={c.min} onChange={(v) => setC(c.key, { min: v })} placeholder="35" money />
          </View>
          <View style={gap}>
            <DayPick label="Due each month" day={c.dueDay} onChange={(d) => setC(c.key, { dueDay: d })} />
          </View>
          <Pick
            label="Autopay"
            value={c.autopay}
            options={[
              { k: 'none', label: 'None' },
              { k: 'min', label: 'Minimum' },
              { k: 'full', label: 'Full balance' },
            ]}
            onChange={(k2) => setC(c.key, { autopay: k2 })}
          />
          {c.autopay !== 'none' && banks.length > 1 ? <Pick label="Paid from" value={c.from} options={banks} onChange={(k2) => setC(c.key, { from: k2 })} /> : null}
        </Row>
      ))}
      <AddBtn label="Add a credit card" onPress={() => setCards((r) => [...r, { key: key(), name: '', balance: '', apr: '', min: '', dueDay: 15, autopay: 'none', from: bank }])} />
      {cards.some((c) => c.id) ? <Text style={styles.hint}>Leave a card’s balance blank (or tap ✕) if you don’t have it, and it’ll be removed.</Text> : null}

      <H>🏦 Loans</H>
      <Already lines={loansHave.map((w) => `${w.name}: ${money(w.value)} owed`)} />
      {loans.map((l) => (
        <Row key={l.key} title={`${LOAN_KINDS.find((x) => x.g === l.group)?.label ?? ''} ${l.name ? `· ${l.name}` : 'loan'}`} onRemove={() => setLoans((x) => x.filter((y) => y.key !== l.key))}>
          <Pick value={l.group} options={LOAN_KINDS.map((x) => ({ k: x.g, label: x.label }))} onChange={(g) => setL(l.key, { group: g })} />
          <View style={gap}>
            <Field label="Name" value={l.name} onChange={(v) => setL(l.key, { name: v })} placeholder="e.g. Camry loan" flex={1.3} />
            <Field label="Owed today" value={l.balance} onChange={(v) => setL(l.key, { balance: v })} placeholder="0.00" money />
          </View>
          <View style={gap}>
            <Field label="Interest rate" value={l.rate} onChange={(v) => setL(l.key, { rate: v })} placeholder="6.5" suffix="%" />
            <Field label="Monthly payment" value={l.payment} onChange={(v) => setL(l.key, { payment: v })} placeholder="0.00" money />
          </View>
          <View style={gap}>
            <DayPick label="Due each month" day={l.day} onChange={(d) => setL(l.key, { day: d })} />
          </View>
          {num(l.payment) ? (
            <>
              {banks.length > 1 ? <Pick label="Paid from" value={l.from} options={banks} onChange={(k2) => setL(l.key, { from: k2 })} /> : null}
              <Pick value={l.auto ? 'a' : 'm'} options={[{ k: 'a', label: '⚡ Autopay' }, { k: 'm', label: '✋ I pay it myself' }]} onChange={(k2) => setL(l.key, { auto: k2 === 'a' })} />
            </>
          ) : null}
        </Row>
      ))}
      <AddBtn label="Add a loan" onPress={() => setLoans((r) => [...r, { key: key(), name: '', group: 'autoLoan', balance: '', rate: '', payment: '', day: 1, auto: true, from: bank }])} />
    </Frame>
  );
}

// ---------------------------------------------------------------- 5. savings & retirement

function SavingsStep({ onNext }: { onNext: (saved: boolean) => void }) {
  const s = useStore();
  const banks = useBankOptions();
  const bank = defaultBank(s);
  const savingsAccts = s.accounts.filter((a) => a.kind === 'savings');
  const pay = s.recurring.find((r) => r.direction === 'in' && !r.contribTo && !r.paused);
  const per = pay ? 'per paycheck' : 'per month';
  const [goals, setGoals] = useState<GoalDraft[]>([]);
  const [ret, setRet] = useState<RetireDraft[]>([]);
  const setG = (k: string, p: Partial<GoalDraft>) => setGoals((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const setR = (k: string, p: Partial<RetireDraft>) => setRet((r) => r.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const haveGoals = s.goals.filter((g) => !g.archived);
  const haveRet = s.worthItems.filter((w) => w.group === 'retirement');
  const names = new Set([...haveGoals.map((g) => g.name.toLowerCase()), ...goals.map((g) => g.name.toLowerCase())]);

  const addGoal = (name = '', emoji = '🎯') => setGoals((r) => [...r, { key: key(), name, emoji, target: '', keptIn: savingsAccts[0]?.id, monthly: '', from: bank }]);

  return (
    <Frame step="savings" sub="What you’re saving for, and any 401(k), IRA or HSA. Goals show as rings on the Goals tab; retirement goes on your net worth." onSave={() => (saveSavings(goals, ret), onNext(true))} onSkip={() => onNext(false)} saveLabel="Finish setup">
      <H>🎯 Savings goals</H>
      <Already lines={haveGoals.map((g) => `${g.emoji} ${g.name}: ${money(g.target)} goal`)} />
      <View style={styles.chips}>
        {GOAL_SUGGESTIONS.filter((g) => !names.has(g.name.toLowerCase())).map((g) => (
          <Chip key={g.name} label={`${g.emoji} ${g.name}`} onPress={() => addGoal(g.name, g.emoji)} color={colors.ink} />
        ))}
      </View>
      {goals.map((g) => (
        <Row key={g.key} title={`${g.emoji} ${g.name || 'New goal'}`} onRemove={() => setGoals((x) => x.filter((y) => y.key !== g.key))}>
          <View style={gap}>
            <Field label="Name" value={g.name} onChange={(v) => setG(g.key, { name: v })} placeholder="e.g. Vacation" flex={1.3} />
            <Field label="Goal amount" value={g.target} onChange={(v) => setG(g.key, { target: v })} placeholder="0" money autoFocus={!!g.name} />
          </View>
          <Pick
            label="Where’s this money kept?"
            value={g.keptIn ?? '-'}
            options={[...savingsAccts.map((a) => ({ k: a.id, label: `🐷 ${a.name}` })), { k: '-', label: 'Not saved yet' }]}
            onChange={(k2) => setG(g.key, { keptIn: k2 === '-' ? undefined : k2 })}
          />
          <Text style={styles.hint}>{g.keptIn ? 'That account’s balance counts toward the goal.' : 'The goal keeps its own total as you add to it.'}</Text>
          <View style={gap}>
            <Field label="Add each month (optional)" value={g.monthly} onChange={(v) => setG(g.key, { monthly: v })} placeholder="0" money />
          </View>
          {num(g.monthly) && banks.length > 1 ? <Pick label="Moved automatically from" value={g.from} options={banks.filter((b) => b.k !== g.keptIn)} onChange={(k2) => setG(g.key, { from: k2 })} /> : null}
        </Row>
      ))}
      <AddBtn label="Other goal" onPress={() => addGoal()} />

      <H>🌴 Retirement</H>
      <Already lines={haveRet.map((w) => `${w.name}: ${money(w.value)}`)} />
      {ret.map((r) => (
        <Row key={r.key} title={`🌴 ${r.name || 'Retirement account'}`} onRemove={() => setRet((x) => x.filter((y) => y.key !== r.key))}>
          <Pick value={r.kind} options={retirementKinds.map((k2) => ({ k: k2.k, label: k2.label }))} onChange={(k2) => setR(r.key, { kind: k2, name: r.name && !retirementKinds.some((x) => x.label === r.name) ? r.name : (retirementKinds.find((x) => x.k === k2)?.label ?? '') })} />
          <View style={gap}>
            <Field label="Name" value={r.name} onChange={(v) => setR(r.key, { name: v })} placeholder="e.g. Fidelity 401(k)" flex={1.3} />
            <Field label="Balance today" value={r.balance} onChange={(v) => setR(r.key, { balance: v })} placeholder="0.00" money />
          </View>
          <View style={gap}>
            <Field label={`You put in ${per}`} value={r.you} onChange={(v) => setR(r.key, { you: v })} placeholder="0" money />
            <Field label={`Employer adds ${per}`} value={r.match} onChange={(v) => setR(r.key, { match: v })} placeholder="0" money />
          </View>
          {num(r.you) ? <Text style={styles.hint}>Taken out of {pay ? 'each paycheck' : 'your pay monthly'} and counted as retirement savings in your budget. Add a yearly match limit later on the Retirement page.</Text> : null}
        </Row>
      ))}
      <AddBtn label="Add a 401(k), IRA or HSA" onPress={() => setRet((r) => [...r, { key: key(), name: '401(k)', kind: '401k', balance: '', you: '', match: '' }])} />
    </Frame>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  topTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  laterBtn: { minWidth: 40, height: 40, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  dots: { flexDirection: 'row', gap: 6 },
  pdot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.line },
  eyebrow: { fontSize: 13, fontWeight: '800', color: colors.brand, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 6 },
  q: { fontSize: 27, fontWeight: '800', color: colors.ink, letterSpacing: -0.7, marginTop: 6, lineHeight: 33 },
  qs: { fontSize: 15, color: colors.sub, marginTop: 8, lineHeight: 21 },
  h: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 24, marginBottom: 4 },
  card: { backgroundColor: colors.card, borderRadius: 20, padding: 14, marginTop: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  label: { fontSize: 12, fontWeight: '700', color: colors.sub, marginBottom: 5 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 12, height: 46, paddingHorizontal: 12 },
  input: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '600', color: colors.ink, height: 46, outlineStyle: 'none' } as any,
  dollar: { fontSize: 16, fontWeight: '700', color: colors.sub, marginRight: 2 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 12, height: 46, paddingHorizontal: 6 },
  stepBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepArrow: { fontSize: 22, fontWeight: '700', color: colors.brand },
  stepText: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  x: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.track },
  xText: { fontSize: 13, fontWeight: '800', color: colors.sub },
  addBtn: { marginTop: 12, height: 46, borderRadius: 14, borderWidth: 1.5, borderColor: colors.brand, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 15, fontWeight: '700', color: colors.brand },
  hint: { fontSize: 13, color: colors.sub, marginTop: 10, lineHeight: 18 },
  already: { backgroundColor: colors.goodBg, borderRadius: 14, padding: 12, marginTop: 6, marginBottom: 8 },
  alreadyHead: { fontSize: 12, fontWeight: '800', color: colors.good, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
  alreadyLine: { fontSize: 14, color: colors.ink, marginTop: 2 },
  leftBar: { borderRadius: 16, padding: 12, marginTop: 10 },
  leftText: { fontSize: 16, fontWeight: '800' },
  leftSub: { fontSize: 12, color: colors.sub, marginTop: 2 },
  amtRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 6 },
  footer: { paddingHorizontal: 20, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.bg },
  primary: { height: 54, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  skip: { alignItems: 'center', paddingVertical: 12 },
  skipText: { color: colors.sub, fontSize: 15, fontWeight: '700' },
  sumRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  sumState: { fontSize: 14, fontWeight: '800' },
});
