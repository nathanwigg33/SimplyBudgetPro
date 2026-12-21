import { GuideButton } from '../components/GuideButton';
import { useFirstVisitGuide } from '../lib/tour';
import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { DueList, RecurringRow } from '../components/RecurringBits';
import { Tap } from '../components/ui';
import { money } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { Recurring } from '../lib/types';
import { withPro } from '../components/ProLock';

/** Roughly what it adds up to in a month, for the summary at the top. */
function perMonth(r: Recurring) {
  const k = { monthly: 1, twiceMonthly: 2, biweekly: 26 / 12, weekly: 52 / 12, yearly: 1 / 12 }[r.freq];
  return r.amount * k;
}

function RecurringList() {
  useFirstVisitGuide('recurring');
  const list = useStore((s) => s.recurring);
  const ins = list.filter((r) => r.direction === 'in');
  const outs = list.filter((r) => r.direction === 'out' && !r.contribTo);
  const saves = list.filter((r) => r.contribTo);
  const active = (rs: Recurring[]) => rs.filter((r) => !r.paused).reduce((a, r) => a + perMonth(r), 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Bills & paychecks</Text>
        <GuideButton id="recurring" />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <View nativeID="g-rec-due">
          <DueList />
        </View>

        {list.length > 0 && (
          <View nativeID="g-rec-sum" style={styles.sumRow}>
            <View style={styles.sum}>
              <Text style={styles.sumLabel}>Coming in / month</Text>
              <Text style={[styles.sumVal, { color: colors.good }]}>{money(active(ins))}</Text>
            </View>
            <View style={styles.sum}>
              <Text style={styles.sumLabel}>Going out / month</Text>
              <Text style={[styles.sumVal, { color: colors.bad }]}>{money(active(outs))}</Text>
            </View>
          </View>
        )}

        <Text style={styles.label}>Paychecks & money in</Text>
        {ins.length ? (
          <View nativeID="g-rec-ins" style={styles.card}>
            {ins.map((r, i) => (
              <RecurringRow key={r.id} r={r} first={i === 0} />
            ))}
          </View>
        ) : (
          <Text style={styles.none}>None yet.</Text>
        )}
        <Tap nativeID="g-rec-addin" onPress={() => router.push({ pathname: '/recurring-edit', params: { dir: 'in' } })} style={styles.add}>
          <Text style={styles.addText}>＋ Add a paycheck</Text>
        </Tap>

        <Text style={styles.label}>Bills & money out</Text>
        {outs.length ? (
          <View nativeID="g-rec-outs" style={styles.card}>
            {outs.map((r, i) => (
              <RecurringRow key={r.id} r={r} first={i === 0} />
            ))}
          </View>
        ) : (
          <Text style={styles.none}>None yet.</Text>
        )}
        <Tap nativeID="g-rec-addout" onPress={() => router.push({ pathname: '/recurring-edit', params: { dir: 'out' } })} style={styles.add}>
          <Text style={styles.addText}>＋ Add a bill</Text>
        </Tap>

        {saves.length > 0 && (
          <>
            <Text style={styles.label}>Retirement savings</Text>
            <View style={styles.card}>
              {saves.map((r, i) => (
                <RecurringRow key={r.id} r={r} first={i === 0} />
              ))}
            </View>
          </>
        )}

        <Text nativeID="g-rec-foot" style={styles.foot}>
          ⚡ Auto items log themselves on their date. ✋ Confirm items wait for you to check the amount. Either way they show up on Home and in Activity with 🔁.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  sumRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  sum: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 14 },
  sumLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  sumVal: { fontSize: 22, fontWeight: '800', marginTop: 2, letterSpacing: -0.4 },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 24, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  card: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 2 },
  none: { fontSize: 14, color: colors.faint, marginLeft: 4 },
  add: { marginTop: 10, height: 46, borderRadius: 14, backgroundColor: tc('#ECEAFE'), alignItems: 'center', justifyContent: 'center' },
  addText: { fontSize: 15, fontWeight: '700', color: colors.brand },
  foot: { fontSize: 12, color: colors.faint, marginTop: 24, lineHeight: 17, textAlign: 'center' },
});

export default withPro(RecurringList, 'recurring', { modal: true });
