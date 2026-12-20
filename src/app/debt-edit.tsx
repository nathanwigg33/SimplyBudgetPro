import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Chip, Tap, tap } from '../components/ui';
import { estimateMin, getDebts } from '../lib/debt';
import { money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { withPro } from '../components/ProLock';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

function num(s: string) {
  const n = parseFloat(s.replace(/[$,%]/g, ''));
  return isNaN(n) ? undefined : n;
}

/** APR, minimum payment and due date for one debt. */
function DebtEdit() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const accounts = useStore((s) => s.accounts);
  const items = useStore((s) => s.worthItems);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const setDetails = useStore((s) => s.setDebtDetails);
  const setBalance = useStore((s) => s.setDebtBalance);
  const debt = useMemo(() => getDebts(accounts, items, txns, transfers).find((d) => d.key === key), [accounts, items, txns, transfers, key]);
  const [owed, setOwed] = useState<string | null>(null); // null until you type, so it shows the live balance
  const [apr, setApr] = useState(debt && !debt.aprEstimated ? String(debt.apr) : '');
  const [min, setMin] = useState(debt && !debt.minEstimated ? String(debt.min) : '');
  const [due, setDue] = useState<number | undefined>(debt?.dueDay);
  const [orig, setOrig] = useState(debt?.origAmount !== undefined ? String(debt.origAmount) : '');
  const [oYear, setOYear] = useState<number | undefined>(debt?.origDate ? Number(debt.origDate.slice(0, 4)) : undefined);
  const [oMonth, setOMonth] = useState<number | undefined>(debt?.origDate ? Number(debt.origDate.slice(5, 7)) - 1 : undefined);
  if (!debt) return null;
  const card = debt.kind === 'Credit card';
  const a = num(apr);
  const owedVal = owed === null ? undefined : num(owed);
  const owedChanged = owedVal !== undefined && owedVal >= 0 && Math.abs(owedVal - debt.balance) >= 0.005;
  const m = num(min);
  const o = num(orig);
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 31 }, (_, i) => thisYear - i);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nowBal = owedChanged ? owedVal! : debt.balance;
  const origPaid = o !== undefined && o > 0 ? Math.max(0, o - nowBal) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title} numberOfLines={1}>
          {debt.emoji} {debt.name}
        </Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.hint}>Find these on your {card ? 'card statement or in your card’s app' : 'loan statement or lender’s website'}.</Text>

        <Text style={styles.label}>How much you owe</Text>
        <TextInput
          value={owed ?? String(debt.balance)}
          onChangeText={setOwed}
          keyboardType="decimal-pad"
          placeholder="$0.00"
          placeholderTextColor={colors.faint}
          style={[styles.input, styles.owedInput]}
        />
        <Text style={styles.help}>
          {owedChanged
            ? `Changes ${money(debt.balance, { cents: true })} → ${money(owedVal!, { cents: true })}. Payments you log after this keep lowering it.`
            : 'Update this whenever your statement shows a different amount.'}
        </Text>

        <Text style={styles.label}>{card ? 'Starting balance' : 'Original loan amount'}</Text>
        <TextInput
          value={orig}
          onChangeText={setOrig}
          keyboardType="decimal-pad"
          placeholder={card ? 'e.g. the balance when you started paying it down' : 'e.g. $24,000'}
          placeholderTextColor={colors.faint}
          style={styles.input}
        />
        <Text style={styles.sublabel}>When did it start?</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
          {MONTHS.map((mo, i) => (
            <Chip key={mo} label={mo} active={oMonth === i} onPress={() => setOMonth(oMonth === i ? undefined : i)} color={colors.ink} />
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.strip, { marginTop: 6 }]}>
          {years.map((y) => (
            <Chip key={y} label={String(y)} active={oYear === y} onPress={() => setOYear(oYear === y ? undefined : y)} color={colors.ink} />
          ))}
        </ScrollView>
        {origPaid !== undefined && (
          <Text style={[styles.help, { color: colors.good, fontWeight: '700' }]}>
            You’ve paid off {money(origPaid)} of {money(o!)} ({Math.round((origPaid / o!) * 100)}%){oYear ? ` since ${oMonth !== undefined ? `${MONTHS[oMonth]} ` : ''}${oYear}` : ''}. Nice work!
          </Text>
        )}

        <Text style={styles.label}>Interest rate (APR)</Text>
        <TextInput value={apr} onChangeText={setApr} keyboardType="decimal-pad" placeholder={card ? 'e.g. 24.99%' : 'e.g. 6.5%'} placeholderTextColor={colors.faint} style={styles.input} />
        {a !== undefined && a > 0 && (
          <Text style={styles.help}>That’s about {money(((owedChanged ? owedVal! : debt.balance) * a) / 1200, { cents: true })} in interest this month.</Text>
        )}

        <Text style={styles.label}>{card ? 'Minimum payment' : 'Monthly payment'}</Text>
        <TextInput
          value={min}
          onChangeText={setMin}
          keyboardType="decimal-pad"
          placeholder={`e.g. ${money(estimateMin(debt.balance, a ?? debt.apr))}`}
          placeholderTextColor={colors.faint}
          style={styles.input}
        />
        {a !== undefined && m !== undefined && m > 0 && m <= ((owedChanged ? owedVal! : debt.balance) * a) / 1200 && (
          <Text style={[styles.help, { color: colors.bad }]}>This payment doesn’t cover the monthly interest, so the balance would keep growing.</Text>
        )}

        <Text style={styles.label}>Due date (day of the month)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 }}>
          {DAYS.map((d) => (
            <Chip key={d} label={d === 31 ? 'Last' : String(d)} active={due === d} onPress={() => setDue(due === d ? undefined : d)} color={colors.ink} />
          ))}
        </ScrollView>
        <Text style={styles.help}>We’ll remind you on Home a few days before it’s due.</Text>

        <Button
          label="Save"
          style={{ marginTop: 26 }}
          onPress={() => {
            setDetails(debt.ref, {
              apr: a,
              min: m,
              dueDay: due,
              origAmount: o !== undefined && o > 0 ? o : undefined,
              origDate: oYear ? `${oYear}-${String((oMonth ?? 0) + 1).padStart(2, '0')}` : undefined,
            });
            if (owedChanged) setBalance(debt.ref, Math.round(owedVal! * 100) / 100);
            tap('success');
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
  title: { fontSize: 17, fontWeight: '700', color: colors.ink, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  owed: { fontSize: 24, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 6, letterSpacing: -0.5 },
  hint: { fontSize: 13, color: colors.sub, textAlign: 'center', marginTop: 4 },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  sublabel: { fontSize: 13, fontWeight: '600', color: colors.sub, marginTop: 12, marginBottom: 6, marginLeft: 4 },
  strip: { marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 },
  owedInput: { height: 60, fontSize: 26, fontWeight: '800' },
  input: { backgroundColor: colors.card, borderRadius: 16, height: 54, paddingHorizontal: 16, fontSize: 18, fontWeight: '700', color: colors.ink, outlineStyle: 'none' } as any,
  help: { fontSize: 13, color: colors.sub, marginTop: 6, marginHorizontal: 4, lineHeight: 18 },
});

export default withPro(DebtEdit, 'debt', { modal: true });
