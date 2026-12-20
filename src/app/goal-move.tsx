import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { usePayPlaces } from '../components/LoanPayment';
import { Button, Chip, Tap, tap } from '../components/ui';
import { fromISO, money, shortDate, toISO } from '../lib/format';
import { goalSaved, refBalance } from '../lib/goals';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { refKey } from '../lib/transfers';
import { withPro } from '../components/ProLock';

const num = (s: string) => {
  const n = parseFloat(s.replace(/[$,\s]/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

/** Put money into a goal, or take some back out. */
function GoalMove() {
  const { id, dir } = useLocalSearchParams<{ id: string; dir?: string }>();
  const s = useStore();
  const g = s.goals.find((x) => x.id === id);
  const move: 'in' | 'out' = dir === 'out' ? 'out' : 'in';
  const { places, fallback } = usePayPlaces();
  // Not the account the goal follows: money has to come from (or go to) somewhere else.
  const choices = places.filter((p) => !(g?.mode === 'account' && g.linked && refKey(p.ref) === refKey(g.linked)));
  const [key, setKey] = useState<string | undefined>(choices.some((p) => refKey(p.ref) === fallback) ? fallback : choices[0] && refKey(choices[0].ref));
  const [amt, setAmt] = useState('');
  const [date, setDate] = useState(toISO(new Date()));
  if (!g) return null;

  const other = choices.find((p) => refKey(p.ref) === key);
  const a = num(amt);
  const saved = goalSaved(g, s);
  const linkedName = g.mode === 'account' && g.linked ? (g.linked.type === 'account' ? s.accounts.find((x) => x.id === g.linked!.id)?.name : s.worthItems.find((x) => x.id === g.linked!.id)?.name) : undefined;
  const available = move === 'out' ? (g.mode === 'account' ? refBalance(g.linked, s) : saved) : undefined;
  const tooMuch = move === 'out' && a !== undefined && available !== undefined && a > available + 0.005;
  const ok = !!other && !!a && a > 0 && !tooMuch;
  const shift = (n: number) => {
    const d = fromISO(date);
    d.setDate(d.getDate() + n);
    setDate(toISO(d));
  };

  function onSave() {
    if (!ok) return;
    s.moveGoalMoney(g!.id, move, other!.ref, a!, date);
    tap('success');
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{move === 'in' ? `Add to ${g.name}` : `Withdraw from ${g.name}`}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>How much?</Text>
        <TextInput value={amt} onChangeText={setAmt} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.faint} style={styles.amount} autoFocus accessibilityLabel="Amount" />
        {move === 'in' && g.target > saved && (
          <View style={styles.wrap}>
            <Chip label={`The rest · ${money(g.target - saved, { cents: true })}`} active={false} onPress={() => setAmt((Math.round((g.target - saved) * 100) / 100).toFixed(2))} color={colors.ink} />
          </View>
        )}
        {move === 'out' && available !== undefined && (
          <View style={styles.wrap}>
            <Chip label={`All of it · ${money(available, { cents: true })}`} active={false} onPress={() => setAmt(available.toFixed(2))} color={colors.ink} />
          </View>
        )}
        {tooMuch && <Text style={[styles.help, { color: colors.bad }]}>That’s more than {g.mode === 'account' ? linkedName : g.name} has ({money(available!, { cents: true })}).</Text>}

        <Text style={styles.label}>{move === 'in' ? 'From' : 'Back to'}</Text>
        <View style={styles.wrap}>
          {choices.map((p) => (
            <Chip key={refKey(p.ref)} label={`${p.emoji} ${p.name}`} active={key === refKey(p.ref)} onPress={() => setKey(refKey(p.ref))} color={colors.ink} />
          ))}
        </View>

        <Text style={styles.label}>When</Text>
        <View style={styles.dateRow}>
          <Tap onPress={() => shift(-1)} style={styles.dateBtn} accessibilityLabel="Day before">
            <Text style={styles.dateArrow}>‹</Text>
          </Tap>
          <Text style={styles.dateText}>{date === toISO(new Date()) ? 'Today' : shortDate(date)}</Text>
          <Tap onPress={() => shift(1)} style={styles.dateBtn} accessibilityLabel="Day after">
            <Text style={styles.dateArrow}>›</Text>
          </Tap>
        </View>

        {other && a && a > 0 && !tooMuch ? (
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              {move === 'in'
                ? `${money(a, { cents: true })} from ${other.name} ${g.mode === 'account' ? `into ${linkedName}` : 'into the goal'}`
                : `${money(a, { cents: true })} ${g.mode === 'account' ? `from ${linkedName}` : 'out of the goal'} back to ${other.name}`}
            </Text>
            <Text style={styles.summaryNote}>
              {move === 'in'
                ? g.countInBudget
                  ? 'Counts as savings in your budget.'
                  : 'Doesn’t change your budget; it just moves money.'
                : 'Doesn’t change your budget. If you spend it, log the purchase as usual.'}
            </Text>
          </View>
        ) : null}

        <Button label={move === 'in' ? 'Add money' : 'Withdraw'} onPress={onSave} style={[{ marginTop: 22 }, !ok && { opacity: 0.4 }]} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink, flexShrink: 1, textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 28, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  wrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  help: { fontSize: 13, color: colors.sub, marginTop: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 14, height: 48 },
  dateBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  dateArrow: { fontSize: 22, fontWeight: '700', color: colors.ink },
  dateText: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.ink },
  summary: { backgroundColor: colors.track, borderRadius: 16, padding: 14, marginTop: 22 },
  summaryText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  summaryNote: { fontSize: 13, color: colors.sub, marginTop: 6 },
});

export default withPro(GoalMove, 'goals', { modal: true });
