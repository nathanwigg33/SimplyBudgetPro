import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { whenText } from '../components/RecurringBits';
import { Button, Tap, tap } from '../components/ui';
import { money } from '../lib/format';
import { splitAmount, splitProblem } from '../lib/recurring';
import { autopayAmount, useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { refName } from '../lib/transfers';
import { withPro } from '../components/ProLock';

/** Confirm (or adjust) the amount for one date of a recurring item. */
function RecurringConfirm() {
  const { id, date } = useLocalSearchParams<{ id: string; date: string }>();
  const r = useStore((s) => s.recurring.find((x) => x.id === id));
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const log = useStore((s) => s.logRecurring);
  const skip = useStore((s) => s.skipRecurring);
  const ledger = useStore();
  const [amt, setAmt] = useState(r ? String(autopayAmount(ledger, r)) : '');
  if (!r || !date) return null;

  const amount = parseFloat(amt.replace(/[$,]/g, ''));
  const valid = !isNaN(amount) && amount > 0;
  const split = r.direction === 'in' && r.split?.length ? r.split : undefined;
  const err = split && valid ? splitProblem(amount, split) : undefined;
  const pieces = valid && !err ? (split ? splitAmount(amount, split) : [{ ref: r.to, amount }]) : [];
  const ok = valid && !err;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{r.desc}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.when}>{whenText(date)}</Text>
        <Text style={styles.label}>{r.direction === 'in' ? 'How much came in?' : 'How much was it?'}</Text>
        <TextInput value={amt} onChangeText={setAmt} keyboardType="decimal-pad" autoFocus style={styles.amount} />
        {pieces.length > 0 && (
          <View style={styles.card}>
            {pieces.map((p, i) => (
              <View key={i} style={[styles.line, i > 0 && styles.divider]}>
                <Text style={styles.lineName}>
                  {r.direction === 'in' ? 'Into' : 'From'} {refName(p.ref, accounts, items)}
                </Text>
                <Text style={[styles.lineAmt, r.direction === 'in' && { color: colors.good }]}>{money(p.amount, { cents: true })}</Text>
              </View>
            ))}
          </View>
        )}
        {err ? <Text style={styles.err}>{err}</Text> : null}
        <Button
          label={r.direction === 'in' ? 'Log paycheck' : 'Log payment'}
          style={{ marginTop: 22, opacity: ok ? 1 : 0.4 }}
          onPress={() => {
            if (!ok) return;
            log(r.id, date, amount);
            tap('success');
            router.back();
          }}
        />
        <Button
          label="Skip this one"
          kind="ghost"
          style={{ marginTop: 12 }}
          onPress={() => {
            skip(r.id, date);
            router.back();
          }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  when: { fontSize: 15, color: colors.sub, textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 18, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 64, paddingHorizontal: 16, fontSize: 30, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  card: { backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 14, marginTop: 14 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  lineName: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  lineAmt: { fontSize: 15, fontWeight: '800', color: colors.ink },
  err: { fontSize: 13, color: colors.bad, fontWeight: '600', textAlign: 'center', marginTop: 10 },
});

export default withPro(RecurringConfirm, 'recurring', { modal: true });
