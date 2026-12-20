import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { usePayPlaces } from '../components/LoanPayment';
import { Button, Chip, confirmAction, Tap, tap } from '../components/ui';
import { fromISO, money, toISO } from '../lib/format';
import { GOAL_COLORS, GOAL_EMOJI, goalSaved, monthsLeft, perMonth } from '../lib/goals';
import { groupMeta } from '../lib/networth';
import { useStore } from '../lib/store';
import { accountKinds, colors, tc, textOn } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { Freq, MoneyRef } from '../lib/types';
import { withPro } from '../components/ProLock';

const NEW = 'new';
const num = (s: string) => {
  const n = parseFloat(s.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const monthText = (iso: string) => fromISO(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/** Add or edit a savings goal: what it's for, where its money is, and how it grows. */
function GoalEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const s = useStore();
  const existing = id ? s.goals.find((g) => g.id === id) : undefined;
  const auto0 = existing ? s.recurring.find((r) => r.goalId === existing.id) : undefined;
  const paycheck = s.recurring.find((r) => r.direction === 'in' && !r.paused);
  const { places, fallback } = usePayPlaces();

  const [name, setName] = useState(existing?.name ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? '🎯');
  // New goals take the next color, so the grid isn't all one color.
  const [color, setColor] = useState(existing?.color ?? GOAL_COLORS[s.goals.length % GOAL_COLORS.length]);
  const [target, setTarget] = useState(existing ? String(existing.target) : '');
  const [hasDate, setHasDate] = useState(!!existing?.by);
  const [by, setBy] = useState(existing?.by ?? toISO(new Date(new Date().getFullYear(), new Date().getMonth() + 6, 1)));
  const [mode, setMode] = useState<'account' | 'own'>(existing?.mode ?? 'account');
  const [linkKey, setLinkKey] = useState<string | undefined>(existing?.linked ? refKey(existing.linked) : undefined);
  const [share, setShare] = useState(String(existing?.share ?? 100));
  const [inBudget, setInBudget] = useState(existing?.countInBudget ?? true);
  const [catPick, setCatPick] = useState<string | undefined>(existing?.categoryId);
  const [autoOn, setAutoOn] = useState(!!auto0);
  const [autoAmt, setAutoAmt] = useState(auto0 ? String(auto0.amount) : '');
  const [when, setWhen] = useState<'payday' | 'monthly'>(auto0 && paycheck && auto0.freq === paycheck.freq ? 'payday' : paycheck && !auto0 ? 'payday' : 'monthly');
  const [day, setDay] = useState(auto0?.day ?? 1);
  const [fromKey, setFromKey] = useState<string | undefined>(auto0 ? refKey(auto0.to) : fallback);

  // Accounts a goal can follow: banks and savings on the Worth tab.
  const linkable = useMemo(
    () => [
      ...s.accounts
        .filter((a) => a.kind !== 'credit')
        .map((a) => ({ ref: { type: 'account', id: a.id } as MoneyRef, label: `${accountKinds.find((k) => k.k === a.kind)?.emoji ?? '🏦'} ${a.name}` })),
      ...s.worthItems
        .filter((i) => i.group === 'cash' || i.group === 'investments')
        .map((i) => ({ ref: { type: 'item', id: i.id } as MoneyRef, label: `${groupMeta(i.group).emoji} ${i.name}` })),
    ],
    [s.accounts, s.worthItems],
  );
  const linked = linkable.find((l) => refKey(l.ref) === linkKey)?.ref;
  const sharers = linked ? s.goals.filter((g) => g.id !== existing?.id && g.mode === 'account' && g.linked && refKey(g.linked) === linkKey) : [];
  const savingsCats = s.categories.filter((c) => c.type === 'savings' || c.type === 'investment');
  const catId = catPick ?? savingsCats.find((c) => c.name.toLowerCase().includes(name.trim().toLowerCase()) && name.trim())?.id ?? NEW;
  const from = places.find((p) => refKey(p.ref) === fromKey);

  const t = num(target);
  const sh = Math.min(100, Math.max(1, num(share) ?? 100));
  const amt = num(autoAmt);
  const freq: Freq = when === 'payday' && paycheck ? paycheck.freq : 'monthly';
  const monthly = autoOn && amt ? perMonth(amt, freq) : 0;
  const draftSaved = existing ? goalSaved({ ...existing, mode, linked, share: sh }, s) : mode === 'account' && linked ? goalSaved({ id: 'x', mode, linked, share: sh } as any, s) : 0;
  const needPerMonth = hasDate && t ? Math.max(0, (t - draftSaved) / monthsLeft(by)) : 0;
  const autoSameAsLinked = autoOn && mode === 'account' && from && linked && refKey(from.ref) === refKey(linked);

  const ok = name.trim() !== '' && !!t && t > 0 && (mode === 'own' || !!linked) && (!autoOn || (!!amt && amt > 0 && !!from && !autoSameAsLinked));

  function onSave() {
    if (!ok) return;
    let categoryId: string | undefined;
    if (inBudget) {
      categoryId = catId === NEW ? undefined : catId;
      if (!categoryId) {
        // A savings category for this goal, budgeted at what it needs each month.
        categoryId = `goal-${Date.now().toString(36)}`;
        s.saveCategory({ id: categoryId, name: name.trim(), type: 'savings', budget: Math.round(monthly || needPerMonth || 0), emoji });
      }
    }
    const goalId = s.saveGoal({
      id: existing?.id,
      name: name.trim(),
      emoji,
      color,
      target: t!,
      by: hasDate ? by : undefined,
      mode,
      linked: mode === 'account' ? linked : undefined,
      share: mode === 'account' ? sh : undefined,
      countInBudget: inBudget,
      categoryId,
      celebrated: existing?.celebrated,
    });
    // The automatic contribution: on payday (same schedule as your paycheck) or once a month.
    if (autoOn && amt && from) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      s.saveRecurring({
        id: auto0?.id,
        desc: name.trim(),
        categoryId: inBudget ? (categoryId ?? '') : '',
        direction: 'out',
        amount: Math.round(amt * 100) / 100,
        freq,
        day: when === 'payday' && paycheck ? paycheck.day : day,
        day2: when === 'payday' && paycheck ? paycheck.day2 : undefined,
        start: auto0?.start ?? (when === 'payday' && paycheck && (freq === 'weekly' || freq === 'biweekly') ? paycheck.start : toISO(tomorrow)),
        auto: true,
        to: from.ref,
        goalId,
        lastDone: auto0?.lastDone,
      });
      s.runRecurring(toISO(new Date()));
    } else if (auto0) {
      s.deleteRecurring(auto0.id);
    }
    tap('success');
    router.back();
  }

  const [note, setNote] = useState('');
  function onDelete() {
    if (!existing) return;
    const saved = goalSaved(existing, s);
    // A goal with its own total still holding money: that money has to go back to an account first.
    if (existing.mode === 'own' && saved > 0.005) {
      setNote(`${existing.name} still holds ${money(saved, { cents: true })}. Use Withdraw on the goal to put it back in an account, then delete it.`);
      return;
    }
    confirmAction(`Delete ${existing.name}?`, 'Its automatic contribution stops. Money already moved stays in your history.', 'Delete', () => {
      s.deleteGoal(existing.id);
      router.replace('/goals');
    });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{existing ? 'Edit goal' : 'New savings goal'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        {/* What it's for */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={[styles.bigEmoji, { backgroundColor: tc(color) + '22' }]}>
            <Text style={{ fontSize: 30 }}>{emoji}</Text>
          </View>
          <TextInput value={name} onChangeText={setName} placeholder="e.g. Emergency fund" placeholderTextColor={colors.faint} style={[styles.input, { flex: 1 }]} accessibilityLabel="Goal name" />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 }}>
          {GOAL_EMOJI.map((e) => (
            <Tap key={e} onPress={() => setEmoji(e)} style={[styles.emojiPick, emoji === e && { borderColor: tc(color) }]} accessibilityLabel={`Emoji ${e}`}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Tap>
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          {GOAL_COLORS.map((c) => (
            <Tap key={c} onPress={() => setColor(c)} style={[styles.swatch, { backgroundColor: tc(c) }, color === c && styles.swatchOn]} accessibilityLabel={`Color ${c}`} />
          ))}
        </View>

        <Text style={styles.label}>Goal amount</Text>
        <TextInput value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.amount} accessibilityLabel="Goal amount" />

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchText}>Reach it by a date</Text>
            <Text style={styles.help}>{hasDate ? `By ${monthText(by)}` : 'Optional'}</Text>
          </View>
          <Switch value={hasDate} onValueChange={setHasDate} trackColor={{ true: colors.brand, false: colors.line }} accessibilityLabel="Set a target date" />
        </View>
        {hasDate && (
          <View style={styles.dateRow}>
            <Tap
              onPress={() => {
                const d = fromISO(by);
                d.setMonth(d.getMonth() - 1);
                if (toISO(d) > toISO(new Date())) setBy(toISO(d));
              }}
              style={styles.dateBtn}
              accessibilityLabel="A month sooner"
            >
              <Text style={styles.dateArrow}>‹</Text>
            </Tap>
            <Text style={styles.dateText}>{monthText(by)}</Text>
            <Tap
              onPress={() => {
                const d = fromISO(by);
                d.setMonth(d.getMonth() + 1);
                setBy(toISO(d));
              }}
              style={styles.dateBtn}
              accessibilityLabel="A month later"
            >
              <Text style={styles.dateArrow}>›</Text>
            </Tap>
          </View>
        )}

        {/* Where the money is */}
        <Text style={styles.label}>Where the money is</Text>
        <View style={{ gap: 8 }}>
          <Tap onPress={() => setMode('account')} style={[styles.mode, mode === 'account' && styles.modeOn]}>
            <Text style={styles.modeTitle}>🏦 Follows an account</Text>
            <Text style={styles.modeSub}>Progress is that account’s balance, like Ally savings. Paycheck splits and transfers into it count on their own.</Text>
          </Tap>
          <Tap onPress={() => setMode('own')} style={[styles.mode, mode === 'own' && styles.modeOn]}>
            <Text style={styles.modeTitle}>🎯 Its own total</Text>
            <Text style={styles.modeSub}>The goal keeps its own balance. Add money moves it out of your bank into the goal, and it counts in your net worth.</Text>
          </Tap>
        </View>
        {mode === 'account' && (
          <>
            <Text style={styles.subLabel}>Which account?</Text>
            <View style={styles.wrap}>
              {linkable.map((l) => (
                <Chip key={refKey(l.ref)} label={l.label} active={linkKey === refKey(l.ref)} onPress={() => setLinkKey(refKey(l.ref))} color={colors.ink} />
              ))}
            </View>
            {linkable.length === 0 && <Text style={styles.help}>Add a savings account first (Settings or the Worth tab).</Text>}
            {linked && (
              <>
                <Text style={styles.subLabel}>How much of it counts toward this goal?</Text>
                <View style={[styles.wrap, { alignItems: 'center' }]}>
                  {['100', '75', '50', '25'].map((p) => (
                    <Chip key={p} label={`${p}%`} active={String(sh) === p} onPress={() => setShare(p)} color={colors.brand} />
                  ))}
                  <TextInput value={share} onChangeText={setShare} keyboardType="number-pad" style={styles.pctInput} accessibilityLabel="Percent of the account" />
                  <Text style={styles.help}>%</Text>
                </View>
                {sharers.length > 0 && (
                  <Text style={styles.help}>
                    Also using this account: {sharers.map((g) => `${g.emoji} ${g.name} (${g.share ?? 100}%)`).join(', ')}.
                  </Text>
                )}
                <Text style={styles.help}>Counts {money(draftSaved, { cents: true })} right now.</Text>
              </>
            )}
          </>
        )}

        {/* Budget */}
        <View style={[styles.switchRow, { marginTop: 22 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchText}>Count it in my budget</Text>
            <Text style={styles.help}>{inBudget ? 'Money you put in counts as savings, so Left over shows what’s really free to spend.' : 'Just moves money between your accounts.'}</Text>
          </View>
          <Switch value={inBudget} onValueChange={setInBudget} trackColor={{ true: colors.brand, false: colors.line }} accessibilityLabel="Count it in my budget" />
        </View>
        {inBudget && (
          <View style={[styles.wrap, { marginTop: 10 }]}>
            {savingsCats.map((c) => (
              <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={catId === c.id} onPress={() => setCatPick(c.id)} color={colors.brand} />
            ))}
            <Chip label={`＋ New: ${name.trim() || 'this goal'}`} active={catId === NEW} onPress={() => setCatPick(NEW)} color={colors.brand} />
          </View>
        )}

        {/* Automatic contribution */}
        <View style={[styles.switchRow, { marginTop: 22 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchText}>Add money automatically</Text>
            <Text style={styles.help}>Logs itself, like your 401(k)</Text>
          </View>
          <Switch value={autoOn} onValueChange={setAutoOn} trackColor={{ true: colors.brand, false: colors.line }} accessibilityLabel="Add money automatically" />
        </View>
        {autoOn && (
          <>
            <Text style={styles.subLabel}>How much each time</Text>
            <TextInput value={autoAmt} onChangeText={setAutoAmt} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.faint} style={styles.input} accessibilityLabel="Contribution amount" />
            <Text style={styles.subLabel}>When</Text>
            <View style={styles.wrap}>
              {paycheck && <Chip label="Every payday" active={when === 'payday'} onPress={() => setWhen('payday')} color={colors.ink} />}
              <Chip label="Once a month" active={when === 'monthly'} onPress={() => setWhen('monthly')} color={colors.ink} />
            </View>
            {when === 'monthly' && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 }}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <Chip key={d} label={ordinal(d)} active={day === d} onPress={() => setDay(d)} color={colors.ink} />
                ))}
              </ScrollView>
            )}
            <Text style={styles.subLabel}>From</Text>
            <View style={styles.wrap}>
              {places.map((p) => (
                <Chip key={refKey(p.ref)} label={`${p.emoji} ${p.name}`} active={fromKey === refKey(p.ref)} onPress={() => setFromKey(refKey(p.ref))} color={colors.ink} />
              ))}
            </View>
            {autoSameAsLinked && <Text style={[styles.help, { color: colors.warn }]}>Pick the account the money comes from, not the one the goal follows.</Text>}
          </>
        )}

        {/* The plan, in plain words */}
        {!!t && t > 0 && (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              {emoji} {name.trim() || 'This goal'}: {money(t)}
              {hasDate ? ` by ${monthText(by)}` : ''}
            </Text>
            {hasDate && <Text style={styles.summaryNote}>That’s about {money(needPerMonth)} a month from here.</Text>}
            {monthly > 0 && (
              <Text style={styles.summaryNote}>
                Adding {money(amt!, { cents: true })} {when === 'payday' ? 'every payday' : `on the ${ordinal(day)}`} ≈ {money(monthly)} a month
                {hasDate ? (monthly + 0.005 >= needPerMonth ? ', enough to make it.' : `, about ${money(needPerMonth - monthly)} short each month.`) : '.'}
              </Text>
            )}
          </View>
        )}

        <Button label={existing ? 'Save' : 'Create goal'} onPress={onSave} style={[{ marginTop: 22 }, !ok && { opacity: 0.4 }]} />
        {note ? <Text style={[styles.help, { color: colors.warn, textAlign: 'center', marginTop: 12 }]}>{note}</Text> : null}
        {existing && (
          <Tap onPress={onDelete} style={{ alignItems: 'center', paddingVertical: 16 }}>
            <Text style={{ color: colors.bad, fontWeight: '700', fontSize: 15 }}>Delete goal</Text>
          </Tap>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  bigEmoji: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  input: { backgroundColor: colors.card, borderRadius: 14, height: 50, paddingHorizontal: 14, fontSize: 17, color: colors.ink, outlineStyle: 'none' } as any,
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 28, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  emojiPick: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', marginRight: 8, borderWidth: 2, borderColor: 'transparent' },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  swatchOn: { borderWidth: 3, borderColor: colors.ink },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 24, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  subLabel: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 16, marginBottom: 8 },
  help: { fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 18 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, marginTop: 12 },
  switchText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  dateRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 14, marginTop: 8, height: 48 },
  dateBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dateArrow: { fontSize: 22, fontWeight: '700', color: colors.ink },
  dateText: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink },
  mode: { backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  modeOn: { borderColor: colors.brand },
  modeTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  modeSub: { fontSize: 13, color: colors.sub, marginTop: 3, lineHeight: 18 },
  pctInput: { backgroundColor: colors.card, borderRadius: 12, height: 36, width: 56, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink, marginBottom: 8, outlineStyle: 'none' } as any,
  summary: { backgroundColor: colors.track, borderRadius: 16, padding: 14, marginTop: 22 },
  summaryText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  summaryNote: { fontSize: 13, color: colors.sub, marginTop: 6, lineHeight: 18 },
});

export default withPro(GoalEdit, 'goals', { modal: true });
