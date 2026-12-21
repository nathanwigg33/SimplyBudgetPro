import { HScroll } from '../components/HScroll';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Chip, confirmAction, Tap, tap } from '../components/ui';
import { fromISO, money, toISO } from '../lib/format';
import { catDebtKeys } from '../lib/debt';
import { groupMeta } from '../lib/networth';
import { freqLabels, occurrences, splitAmount, splitProblem } from '../lib/recurring';
import { useStore } from '../lib/store';
import { accountKinds, colors, tc } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { Freq, MoneyRef, SplitPart } from '../lib/types';
import { withPro } from '../components/ProLock';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function num(s: string) {
  const n = parseFloat(s.replace(/[$,%]/g, ''));
  return isNaN(n) ? undefined : n;
}
function addDays(iso: string, n: number) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
const dayChip = (d: number) => (d === 31 ? 'Last' : String(d));
const pretty = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

function RecurringEditor() {
  const { id, dir } = useLocalSearchParams<{ id?: string; dir?: 'in' | 'out' }>();
  const list = useStore((s) => s.recurring);
  const cats = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const save = useStore((s) => s.saveRecurring);
  const del = useStore((s) => s.deleteRecurring);
  const existing = id ? list.find((r) => r.id === id) : undefined;
  const today = toISO(new Date());

  const [direction, setDirection] = useState<'in' | 'out'>(existing?.direction ?? dir ?? 'out');
  const [desc, setDesc] = useState(existing?.desc ?? '');
  const [amt, setAmt] = useState(existing ? String(existing.amount) : '');
  const [catId, setCatId] = useState(existing?.categoryId);
  const [freq, setFreq] = useState<Freq>(existing?.freq ?? (direction === 'in' ? 'biweekly' : 'monthly'));
  const [day, setDay] = useState(existing?.day ?? 1);
  const [day2, setDay2] = useState(existing?.day2 ?? 15);
  // weekly / every 2 weeks / yearly: the next date it happens, which anchors the rest
  const nextFri = (() => {
    const d = new Date();
    d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
    return toISO(d);
  })();
  const [anchor, setAnchor] = useState(existing && existing.freq !== 'monthly' && existing.freq !== 'twiceMonthly' ? existing.start : nextFri);
  const [yMonth, setYMonth] = useState(existing?.freq === 'yearly' ? fromISO(existing.start).getMonth() : new Date().getMonth());
  const [yDay, setYDay] = useState(existing?.freq === 'yearly' ? fromISO(existing.start).getDate() : new Date().getDate());
  const [auto, setAuto] = useState(existing?.auto ?? direction === 'out');
  const [toKey, setToKey] = useState<string | undefined>(existing ? refKey(existing.to) : undefined);
  const [splitOn, setSplitOn] = useState(!!existing?.split?.length);
  const [parts, setParts] = useState<SplitPart[]>(existing?.split ?? []);

  // Accounts it can come out of or go into: every budget account, plus savings/investments on the Worth tab.
  const places = useMemo(() => {
    const fromAccounts = accounts
      .filter((a) => direction === 'out' || a.kind !== 'credit')
      .map((a) => ({ ref: { type: 'account', id: a.id } as MoneyRef, name: a.name, emoji: accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦' }));
    const fromItems = items
      .filter((i) => i.group === 'cash' || (direction === 'in' && i.group === 'investments'))
      .map((i) => ({ ref: { type: 'item', id: i.id } as MoneyRef, name: i.name, emoji: groupMeta(i.group).emoji }));
    return [...fromAccounts, ...fromItems];
  }, [accounts, items, direction]);
  const toRef = places.find((p) => refKey(p.ref) === toKey)?.ref;
  // Only one account it could be: pick it for them.
  useEffect(() => {
    if (!toRef && places.length === 1) setToKey(refKey(places[0].ref));
  }, [places, toRef]);

  const catChoices = cats.filter((c) => (direction === 'in' ? c.type === 'income' : c.type !== 'income'));
  const amount = num(amt);

  // Monthly schedules start today; the others start on the chosen next date.
  const start =
    freq === 'monthly' || freq === 'twiceMonthly'
      ? existing && (existing.freq === 'monthly' || existing.freq === 'twiceMonthly')
        ? existing.start
        : today
      : freq === 'yearly'
        ? (() => {
            const y = new Date().getFullYear();
            const pad = (n: number) => String(n).padStart(2, '0');
            const thisYear = `${y}-${pad(yMonth + 1)}-${pad(Math.min(yDay, new Date(y, yMonth + 1, 0).getDate()))}`;
            return thisYear >= today ? thisYear : `${y + 1}-${pad(yMonth + 1)}-${pad(Math.min(yDay, new Date(y + 1, yMonth + 1, 0).getDate()))}`;
          })()
        : anchor;

  const draft = {
    id: existing?.id ?? 'draft',
    desc: desc.trim(),
    categoryId: catId ?? '',
    direction,
    amount: amount ?? 0,
    freq,
    day,
    day2,
    start,
    auto,
    to: toRef ?? parts[0]?.ref ?? { type: 'account' as const, id: '' },
    split: direction === 'in' && splitOn ? parts : undefined,
    lastDone: existing?.lastDone,
  };
  const upcoming = occurrences(draft, existing?.lastDone ?? addDays(today, -1), addDays(today, 400), 3);
  const splitErr = draft.split && amount ? splitProblem(amount, draft.split) : undefined;
  const splitting = direction === 'in' && splitOn;
  // With a split, the split itself says where the money goes.
  // A budget that belongs to a loan (Car Payment, Student Loan…): its payments are set up on the
  // loan itself, so one setup covers the budget, bank, debt and net worth, and there's never a second copy.
  const loanKeys = direction === 'out' && !existing?.payDebt ? catDebtKeys(cats.find((c) => c.id === catId)) : [];
  const loanName = (k: string) => {
    const [type, id] = k.split(':');
    return type === 'account' ? accounts.find((a) => a.id === id)?.name : items.find((i) => i.id === id)?.name;
  };
  const loans = loanKeys.filter((k) => loanName(k)).map((k) => ({ key: k, name: loanName(k)!, has: list.some((r) => r.payDebt === k) }));
  const ok = loans.length === 0 && !!desc.trim() && !!amount && amount > 0 && !!catId && (splitting ? parts.length > 0 && !splitErr : !!toRef);
  // What's still missing, so a greyed-out button explains itself.
  const missing = !desc.trim()
    ? 'a name'
    : !amount || amount <= 0
      ? 'an amount'
      : !catId
        ? 'a budget category'
        : splitting
          ? parts.length === 0 || splitErr
            ? 'how it’s split'
            : null
          : !toRef
            ? direction === 'out'
              ? 'which account pays it'
              : 'which account it goes into'
            : null;

  function setDir(d: 'in' | 'out') {
    setDirection(d);
    setCatId(undefined);
    setAuto(d === 'out');
    setFreq(d === 'in' ? 'biweekly' : 'monthly');
    if (d === 'out') setSplitOn(false);
  }

  function toggleSplit(v: boolean) {
    setSplitOn(v);
    if (v && !parts.length) {
      const first = toRef ?? places[0]?.ref;
      const second = places.find((p) => refKey(p.ref) !== (first && refKey(first)))?.ref;
      setParts(
        [first && { ref: first, mode: 'percent' as const, value: 70 }, second && { ref: second, mode: 'rest' as const, value: 0 }].filter(Boolean) as SplitPart[],
      );
    }
  }
  const setPart = (i: number, p: Partial<SplitPart>) =>
    setParts((ps) =>
      ps.map((x, j) => {
        if (j === i) return { ...x, ...p };
        // Only one account can take "the rest".
        if (p.mode === 'rest' && x.mode === 'rest') return { ...x, mode: 'percent', value: 0 };
        return x;
      }),
    );

  function onSave() {
    if (!ok) return;
    save({ ...draft, id: existing?.id, to: draft.split?.length ? draft.split[0].ref : toRef! });
    useStore.getState().runRecurring(today); // an automatic item due today logs right away
    tap('success');
    router.back();
  }

  const pieces = draft.split && amount && !splitErr ? splitAmount(amount, draft.split) : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{existing ? 'Edit recurring' : 'New recurring'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <View style={styles.seg}>
          <Tap onPress={() => setDir('out')} style={[styles.segBtn, direction === 'out' && styles.segOn]}>
            <Text style={[styles.segText, direction === 'out' && { color: colors.bad }]}>Bill / money out</Text>
          </Tap>
          <Tap onPress={() => setDir('in')} style={[styles.segBtn, direction === 'in' && styles.segOn]}>
            <Text style={[styles.segText, direction === 'in' && { color: colors.good }]}>Paycheck / money in</Text>
          </Tap>
        </View>

        <Text style={styles.label}>Name</Text>
        <TextInput value={desc} onChangeText={setDesc} placeholder={direction === 'in' ? 'e.g. Paycheck' : 'e.g. Rent'} placeholderTextColor={colors.faint} style={styles.input} />
        {!desc && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
            {(direction === 'in' ? ['Paycheck', 'Side income'] : ['Rent', 'Phone bill', 'Internet', 'Car insurance', 'Netflix', 'Gym']).map((n) => (
              <Chip key={n} label={n} active={false} onPress={() => setDesc(n)} color={colors.ink} />
            ))}
          </View>
        )}

        <Text style={styles.label}>{direction === 'in' ? 'Amount (usual take-home)' : 'Amount'}</Text>
        <TextInput value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.faint} style={styles.amount} />

        <Text style={styles.label}>Budget category</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {catChoices.map((c) => (
            <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={catId === c.id} onPress={() => setCatId(c.id)} color={colors.ink} />
          ))}
        </View>

        {loans.length > 0 && (
          <View style={styles.loanNote}>
            <Text style={styles.loanTitle}>This budget pays {loans.length === 1 ? loans[0].name : 'your loans'}</Text>
            <Text style={styles.loanText}>
              Loan payments are set up on the loan, so one setup covers your budget, bank, debt and net worth, and nothing gets counted twice.
            </Text>
            {loans.map((l) => (
              <Tap key={l.key} onPress={() => router.replace({ pathname: '/debt-autopay', params: { key: l.key } })} style={styles.loanBtn}>
                <Text style={styles.loanBtnText}>{l.has ? `Open ${l.name}’s payment` : `Set up ${l.name}’s payment`}</Text>
                <Icon name="chevron" size={16} color={colors.brand} />
              </Tap>
            ))}
          </View>
        )}

        <Text style={styles.label}>How often</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {freqLabels.map((f) => (
            <Chip key={f.f} label={f.label} active={freq === f.f} onPress={() => setFreq(f.f)} color={colors.brand} />
          ))}
        </View>

        {(freq === 'monthly' || freq === 'twiceMonthly') && (
          <>
            <Text style={styles.sublabel}>{freq === 'monthly' ? 'Day of the month' : 'First date'}</Text>
            <HScroll style={styles.dayScroll}>
              {DAYS.map((d) => (
                <Chip key={d} label={dayChip(d)} active={day === d} onPress={() => setDay(d)} color={colors.ink} />
              ))}
            </HScroll>
            {freq === 'twiceMonthly' && (
              <>
                <Text style={styles.sublabel}>Second date</Text>
                <HScroll style={styles.dayScroll}>
                  {DAYS.map((d) => (
                    <Chip key={d} label={dayChip(d)} active={day2 === d} onPress={() => setDay2(d)} color={colors.ink} />
                  ))}
                </HScroll>
              </>
            )}
          </>
        )}
        {(freq === 'weekly' || freq === 'biweekly') && (
          <>
            <Text style={styles.sublabel}>When’s the next one?</Text>
            <HScroll style={styles.dayScroll}>
              {Array.from({ length: freq === 'weekly' ? 7 : 14 }, (_, i) => addDays(today, i)).map((d) => (
                <Chip key={d} label={d === today ? 'Today' : pretty(d)} active={anchor === d} onPress={() => setAnchor(d)} color={colors.ink} />
              ))}
            </HScroll>
          </>
        )}
        {freq === 'yearly' && (
          <>
            <Text style={styles.sublabel}>Month</Text>
            <HScroll style={styles.dayScroll}>
              {MONTHS.map((m, i) => (
                <Chip key={m} label={m} active={yMonth === i} onPress={() => setYMonth(i)} color={colors.ink} />
              ))}
            </HScroll>
            <Text style={styles.sublabel}>Day</Text>
            <HScroll style={styles.dayScroll}>
              {DAYS.map((d) => (
                <Chip key={d} label={String(d)} active={yDay === d} onPress={() => setYDay(d)} color={colors.ink} />
              ))}
            </HScroll>
          </>
        )}

        <Text style={styles.label}>{direction === 'in' ? 'Deposit into' : 'Paid from'}</Text>
        {direction === 'in' && (
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchText}>Split between accounts</Text>
              <Text style={styles.help}>e.g. 70% to savings, the rest to checking</Text>
            </View>
            <Switch value={splitOn} onValueChange={toggleSplit} trackColor={{ true: colors.brand, false: colors.line }} />
          </View>
        )}
        {!(direction === 'in' && splitOn) ? (
          places.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: direction === 'in' ? 10 : 0 }}>
              {places.map((p) => (
                <Chip key={refKey(p.ref)} label={`${p.emoji} ${p.name}`} active={toKey === refKey(p.ref)} onPress={() => setToKey(refKey(p.ref))} color={colors.ink} />
              ))}
            </View>
          ) : (
            <Text style={styles.help}>Add an account under You → Accounts first.</Text>
          )
        ) : (
          <View style={styles.splitBox}>
            {parts.map((p, i) => (
              <View key={i} style={[styles.part, i > 0 && styles.divider]}>
                <HScroll>
                  {places.map((pl) => (
                    <Chip
                      key={refKey(pl.ref)}
                      label={`${pl.emoji} ${pl.name}`}
                      active={refKey(p.ref) === refKey(pl.ref)}
                      onPress={() => setPart(i, { ref: pl.ref })}
                      color={colors.ink}
                    />
                  ))}
                </HScroll>
                <View style={styles.partRow}>
                  <View style={styles.modeSeg}>
                    {(['percent', 'fixed', 'rest'] as const).map((m) => (
                      <Tap key={m} onPress={() => setPart(i, { mode: m })} style={[styles.modeBtn, p.mode === m && styles.modeOn]}>
                        <Text style={[styles.modeText, p.mode === m && { color: colors.brand }]}>{m === 'percent' ? '%' : m === 'fixed' ? '$' : 'The rest'}</Text>
                      </Tap>
                    ))}
                  </View>
                  {p.mode !== 'rest' && (
                    <TextInput
                      value={p.value ? String(p.value) : ''}
                      onChangeText={(t) => setPart(i, { value: num(t) ?? 0 })}
                      keyboardType="decimal-pad"
                      placeholder={p.mode === 'percent' ? '0%' : '$0'}
                      placeholderTextColor={colors.faint}
                      style={styles.partInput}
                    />
                  )}
                  <Text style={styles.partAmt}>{pieces[i] ? money(pieces[i].amount, { cents: true }) : ''}</Text>
                  {parts.length > 1 && (
                    <Tap onPress={() => setParts((ps) => ps.filter((_, j) => j !== i))} style={styles.removeBtn}>
                      <Icon name="close" size={14} color={colors.sub} />
                    </Tap>
                  )}
                </View>
              </View>
            ))}
            <Tap
              onPress={() => setParts((ps) => [...ps, { ref: places[0].ref, mode: ps.some((x) => x.mode === 'rest') ? 'percent' : 'rest', value: 0 }])}
              style={styles.addPart}
            >
              <Text style={styles.addPartText}>＋ Add another account</Text>
            </Tap>
            {splitErr ? <Text style={styles.err}>{splitErr}</Text> : null}
          </View>
        )}

        <Text style={styles.label}>When the day comes</Text>
        <View style={styles.choice}>
          <Tap onPress={() => setAuto(true)} style={[styles.choiceRow, auto && styles.choiceOn]}>
            <Text style={styles.choiceTitle}>⚡ Add it automatically</Text>
            <Text style={styles.help}>Best when the amount is always the same, like rent.</Text>
          </Tap>
          <Tap onPress={() => setAuto(false)} style={[styles.choiceRow, !auto && styles.choiceOn]}>
            <Text style={styles.choiceTitle}>✋ Ask me to confirm the amount</Text>
            <Text style={styles.help}>Best when it changes, like a paycheck or a utility bill.</Text>
          </Tap>
        </View>

        {upcoming.length > 0 && ok && (
          <View style={styles.preview}>
            <Text style={styles.previewTitle}>Next up</Text>
            {upcoming.map((d) => (
              <Text key={d} style={styles.previewLine}>
                {d === today ? 'Today' : pretty(d)} · {direction === 'in' ? '+' : '-'}
                {money(amount!, { cents: true })}
              </Text>
            ))}
          </View>
        )}

        <Button label={existing ? 'Save' : 'Add recurring'} onPress={onSave} style={{ marginTop: 24, opacity: ok ? 1 : 0.4 }} />
        {!ok && missing && loans.length === 0 ? <Text style={styles.missing}>Still needed: {missing}.</Text> : null}
        {existing && (
          <>
            <Button
              label={existing.paused ? 'Resume' : 'Pause'}
              kind="ghost"
              style={{ marginTop: 12 }}
              onPress={() => {
                // Resuming skips dates that passed while paused.
                save({ ...existing, paused: !existing.paused, lastDone: existing.paused ? addDays(today, -1) : existing.lastDone });
                router.back();
              }}
            />
            <Button
              label="Delete"
              kind="danger"
              style={{ marginTop: 12 }}
              onPress={() =>
                confirmAction(`Delete ${existing.desc}?`, 'It stops repeating. Anything already logged stays in your Activity.', 'Delete', () => {
                  del(existing.id);
                  router.back();
                })
              }
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  missing: { textAlign: 'center', color: colors.sub, fontSize: 13.5, marginTop: 10 },
  loanNote: { backgroundColor: colors.track, borderRadius: 16, padding: 14, marginTop: 14, gap: 8 },
  loanTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  loanText: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  loanBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 46 },
  loanBtnText: { fontSize: 15, fontWeight: '700', color: colors.brand },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  seg: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 16, padding: 4 },
  segBtn: { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.card, boxShadow: '0px 2px 8px rgba(26,24,80,0.08)' } as any,
  segText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  sublabel: { fontSize: 13, fontWeight: '600', color: colors.sub, marginTop: 12, marginBottom: 6, marginLeft: 4 },
  input: { backgroundColor: colors.card, borderRadius: 16, height: 52, paddingHorizontal: 16, fontSize: 17, color: colors.ink, outlineStyle: 'none' } as any,
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 26, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  dayScroll: { marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 },
  help: { fontSize: 13, color: colors.sub, marginTop: 3, lineHeight: 18 },
  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  switchText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  splitBox: { backgroundColor: colors.card, borderRadius: 18, padding: 12, marginTop: 10 },
  part: { paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  partRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  modeSeg: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 12, padding: 3 },
  modeBtn: { paddingHorizontal: 9, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  modeOn: { backgroundColor: colors.card },
  modeText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  partInput: { width: 64, height: 40, borderRadius: 12, backgroundColor: colors.bg, paddingHorizontal: 10, fontSize: 16, fontWeight: '700', color: colors.ink, outlineStyle: 'none' } as any,
  partAmt: { flex: 1, textAlign: 'right', fontSize: 15, fontWeight: '700', color: colors.good },
  removeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  addPart: { paddingVertical: 10, alignItems: 'center' },
  addPartText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  err: { fontSize: 13, color: colors.bad, fontWeight: '600', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  choice: { gap: 8 },
  choiceRow: { backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: colors.brand },
  choiceTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  preview: { backgroundColor: tc('#ECEAFE'), borderRadius: 16, padding: 14, marginTop: 22 },
  previewTitle: { fontSize: 13, fontWeight: '800', color: colors.brand, marginBottom: 4 },
  previewLine: { fontSize: 14, color: colors.ink, marginTop: 3 },
});

export default withPro(RecurringEditor, 'recurring', { modal: true });
