import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Chip, confirmAction, Tap, tap } from '../components/ui';
import { fromISO, money, toISO, uid } from '../lib/format';
import { itemValue, retirementKinds } from '../lib/networth';
import { freqLabels, occurrences } from '../lib/recurring';
import { matchThisYear, useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';
import { Freq } from '../lib/types';
import { withPro } from '../components/ProLock';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const PER_MONTH: Record<Freq, number> = { monthly: 1, twiceMonthly: 2, biweekly: 26 / 12, weekly: 52 / 12, yearly: 1 / 12 };

function addDays(iso: string, n: number) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
const pretty = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const num = (s: string) => {
  const n = parseFloat(s.replace(/[$,]/g, ''));
  return isNaN(n) ? undefined : n;
};

/** Automatic contributions into a 401(k)/IRA, straight from your paycheck, plus any employer match. */
function Contributions() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const s = useStore();
  const itemId = key?.replace(/^item:/, '');
  const item = s.worthItems.find((i) => i.id === itemId);
  const existing = s.recurring.find((r) => r.contribTo === key);
  const today = toISO(new Date());
  const incomeCats = s.categories.filter((c) => c.type === 'income');

  const [you, setYou] = useState(existing ? String(existing.amount) : item?.monthlyYou ? String(item.monthlyYou) : '');
  const [match, setMatch] = useState(existing?.match ? String(existing.match) : item?.monthlyEmployer ? String(item.monthlyEmployer) : '');
  const [cap, setCap] = useState(existing?.matchCapYear ? String(existing.matchCapYear) : '');
  const [freq, setFreq] = useState<Freq>(existing?.freq ?? 'monthly');
  const [day, setDay] = useState(existing?.day ?? 1);
  const [day2, setDay2] = useState(existing?.day2 ?? 15);
  const [anchor, setAnchor] = useState(existing && (existing.freq === 'weekly' || existing.freq === 'biweekly') ? existing.start : today);
  const [incomeCat, setIncomeCat] = useState(existing?.incomeCategoryId ?? incomeCats[0]?.id);
  const [auto, setAuto] = useState(existing?.auto ?? true);
  if (!item)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center' }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.ink, textAlign: 'center' }}>This account was deleted</Text>
        <Text style={{ fontSize: 15, color: colors.sub, textAlign: 'center', marginTop: 8, lineHeight: 21 }}>
          The retirement account these contributions went into isn’t on your Net Worth tab anymore.
        </Text>
        {existing && (
          <Button
            label="Remove these contributions"
            kind="danger"
            onPress={() => {
              s.deleteRecurring(existing.id);
              router.back();
            }}
            style={{ marginTop: 24 }}
          />
        )}
        <Tap onPress={() => router.back()} style={{ marginTop: 14, alignItems: 'center', padding: 10 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.brand }}>Go back</Text>
        </Tap>
      </View>
    );

  const y = num(you);
  const m = num(match) ?? 0;
  const ok = !!y && y > 0 && !!incomeCat;
  const kind = retirementKinds.find((k) => k.k === item.retirementKind)?.label ?? 'retirement';
  const start = freq === 'weekly' || freq === 'biweekly' ? anchor : existing && (existing.freq === 'monthly' || existing.freq === 'twiceMonthly') ? existing.start : today;
  const draft = { id: 'x', desc: '', categoryId: '', direction: 'out' as const, amount: y ?? 0, freq, day, day2, start, auto, to: { type: 'item' as const, id: item.id }, lastDone: existing?.lastDone };
  const next = occurrences(draft, existing?.lastDone ?? addDays(today, -1), addDays(today, 400), 3);
  const c = num(cap);
  const monthly = (y ?? 0) * PER_MONTH[freq];
  // Yearly max: how much match is left this year, and roughly which payday uses it up.
  const year = today.slice(0, 4);
  const matchSoFar = existing ? matchThisYear(s.txns, existing, year) : 0;
  const restOfYear = occurrences(draft, existing?.lastDone ?? addDays(today, -1), `${year}-12-31`);
  let capDate: string | undefined;
  if (c && m) {
    let acc = matchSoFar;
    for (const d of restOfYear) {
      acc += m;
      if (acc >= c) {
        capDate = d;
        break;
      }
    }
  }
  // Over a full year the match can't be more than the max.
  const monthlyMatch = c ? Math.min(m * PER_MONTH[freq], c / 12) : m * PER_MONTH[freq];

  function onSave() {
    if (!ok) return;
    // Counts in your budget under a Retirement savings category (made once).
    let cat = s.categories.find((c) => c.type === 'savings' && /retire|401|ira/i.test(c.name));
    if (!cat) {
      cat = { id: uid(), name: 'Retirement', type: 'savings', budget: Math.round(monthly), emoji: '🌴' };
      s.saveCategory(cat);
    }
    s.saveRecurring({
      id: existing?.id,
      desc: `${item!.name} contribution`,
      categoryId: cat.id,
      direction: 'out',
      amount: Math.round(y! * 100) / 100,
      freq,
      day,
      day2,
      start,
      auto,
      to: { type: 'item', id: item!.id },
      contribTo: `item:${item!.id}`,
      match: m > 0 ? Math.round(m * 100) / 100 : undefined,
      matchCapYear: m > 0 && c && c > 0 ? Math.round(c * 100) / 100 : undefined,
      incomeCategoryId: incomeCat,
      lastDone: existing?.lastDone,
    });
    // Keeps the retirement estimate on the Worth tab in step.
    const { id: _id, updated: _u, updatedAt: _ua, ...rest } = item!;
    s.saveWorthItem({ ...rest, id: item!.id, monthlyYou: Math.round(monthly), monthlyEmployer: Math.round(monthlyMatch) || undefined, reanchor: false });
    s.runRecurring(today);
    tap('success');
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Automatic contributions</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.head}>🌴 {item.name}</Text>
        <Text style={styles.sub}>
          {kind} · {money(itemValue(item, s.transfers, s.txns))} today
        </Text>

        <Text style={styles.label}>You put in (from each paycheck)</Text>
        <TextInput value={you} onChangeText={setYou} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.faint} style={styles.amount} />
        <Text style={styles.label}>Employer match (optional)</Text>
        <TextInput value={match} onChangeText={setMatch} keyboardType="decimal-pad" placeholder="$0.00" placeholderTextColor={colors.faint} style={styles.input} />
        <Text style={styles.help}>Your pay stub shows both, usually as “401(k)” and “Employer match” or “ER contribution”.</Text>
        {m > 0 && (
          <>
            <Text style={styles.label}>Employer yearly max (optional)</Text>
            <TextInput value={cap} onChangeText={setCap} keyboardType="decimal-pad" placeholder="e.g. $3,000" placeholderTextColor={colors.faint} style={styles.input} />
            <Text style={styles.help}>
              {c
                ? `The match stops once ${money(c)} is added in a year and starts again January 1.${existing ? ` So far this year: ${money(matchSoFar)}.` : ''}`
                : 'If your employer only matches up to a yearly amount, enter it here.'}
            </Text>
          </>
        )}

        <Text style={styles.label}>How often</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {freqLabels
            .filter((f) => f.f !== 'yearly')
            .map((f) => (
              <Chip key={f.f} label={f.label} active={freq === f.f} onPress={() => setFreq(f.f)} color={colors.brand} />
            ))}
        </View>
        {(freq === 'monthly' || freq === 'twiceMonthly') && (
          <>
            <Text style={styles.sublabel}>{freq === 'monthly' ? 'Payday' : 'First payday'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
              {DAYS.map((d) => (
                <Chip key={d} label={d === 31 ? 'Last' : String(d)} active={day === d} onPress={() => setDay(d)} color={colors.ink} />
              ))}
            </ScrollView>
            {freq === 'twiceMonthly' && (
              <>
                <Text style={styles.sublabel}>Second payday</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
                  {DAYS.map((d) => (
                    <Chip key={d} label={d === 31 ? 'Last' : String(d)} active={day2 === d} onPress={() => setDay2(d)} color={colors.ink} />
                  ))}
                </ScrollView>
              </>
            )}
          </>
        )}
        {(freq === 'weekly' || freq === 'biweekly') && (
          <>
            <Text style={styles.sublabel}>Next payday</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
              {Array.from({ length: freq === 'weekly' ? 7 : 14 }, (_, i) => addDays(today, i)).map((d) => (
                <Chip key={d} label={d === today ? 'Today' : pretty(d)} active={anchor === d} onPress={() => setAnchor(d)} color={colors.ink} />
              ))}
            </ScrollView>
          </>
        )}

        {incomeCats.length > 1 && (
          <>
            <Text style={styles.label}>Counts as part of which pay?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {incomeCats.map((c) => (
                <Chip key={c.id} label={`${c.emoji} ${c.name}`} active={incomeCat === c.id} onPress={() => setIncomeCat(c.id)} color={colors.ink} />
              ))}
            </View>
          </>
        )}

        <Text style={styles.label}>When payday comes</Text>
        <View style={{ gap: 8 }}>
          <Tap onPress={() => setAuto(true)} style={[styles.choice, auto && styles.choiceOn]}>
            <Text style={styles.choiceTitle}>⚡ Add it automatically</Text>
            <Text style={styles.help}>Recommended. It happens every payday without you doing anything.</Text>
          </Tap>
          <Tap onPress={() => setAuto(false)} style={[styles.choice, !auto && styles.choiceOn]}>
            <Text style={styles.choiceTitle}>✋ Ask me to confirm</Text>
            <Text style={styles.help}>Shows under “Needs your OK” on Home.</Text>
          </Tap>
        </View>

        {ok && (
          <View style={styles.summary}>
            <Text style={styles.sumTitle}>
              +{money(y! + m, { cents: true })} into {item.name} each time
            </Text>
            <Text style={styles.sumLine}>
              {money(y!, { cents: true })} from you{m > 0 ? ` + ${money(m, { cents: true })} employer match` : ''} · about {money(monthly + monthlyMatch)}/month
            </Text>
            <Text style={styles.sumLine}>Next: {next.map((d) => (d === today ? 'Today' : pretty(d))).join(', ')}</Text>
            {c && m > 0 ? (
              <Text style={styles.sumLine}>
                {matchSoFar >= c
                  ? `Match max reached for ${year}. It starts again in January.`
                  : capDate
                    ? `Match reaches the ${money(c)} max around ${pretty(capDate)}, then pauses until January.`
                    : `About ${money(Math.min(c, matchSoFar + m * restOfYear.length))} of the ${money(c)} match this year.`}
              </Text>
            ) : null}
            <Text style={styles.sumNote}>
              It comes out before your take-home pay, so no bank account changes. In your budget it shows as {money(y!, { cents: true })} of pay and{' '}
              {money(y!, { cents: true })} saved, so your left-to-spend stays the same. The match only adds to your {kind}.
            </Text>
          </View>
        )}

        <Button label={existing ? 'Save changes' : 'Turn on contributions'} onPress={onSave} style={{ marginTop: 22, opacity: ok ? 1 : 0.4 }} />
        {existing && (
          <Button
            label="Turn off"
            kind="danger"
            style={{ marginTop: 12 }}
            onPress={() =>
              confirmAction('Turn off contributions?', 'Contributions already logged stay. Nothing new will be added.', 'Turn off', () => {
                s.deleteRecurring(existing.id);
                router.back();
              })
            }
          />
        )}
        <Text style={styles.foot}>Investment growth isn’t tracked automatically. Update the balance from your 401(k) statement now and then.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  head: { fontSize: 22, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 4 },
  sub: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 4 },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  sublabel: { fontSize: 13, fontWeight: '600', color: colors.sub, marginTop: 12, marginBottom: 6, marginLeft: 4 },
  strip: { marginHorizontal: -20, paddingHorizontal: 20, flexGrow: 0 },
  amount: { backgroundColor: colors.card, borderRadius: 16, height: 60, paddingHorizontal: 16, fontSize: 26, fontWeight: '800', color: colors.ink, outlineStyle: 'none' } as any,
  input: { backgroundColor: colors.card, borderRadius: 16, height: 52, paddingHorizontal: 16, fontSize: 18, fontWeight: '700', color: colors.ink, outlineStyle: 'none' } as any,
  help: { fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 18 },
  choice: { backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 2, borderColor: 'transparent' },
  choiceOn: { borderColor: colors.brand },
  choiceTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  summary: { backgroundColor: tc('#ECEAFE'), borderRadius: 16, padding: 14, marginTop: 22 },
  sumTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  sumLine: { fontSize: 14, color: colors.ink, marginTop: 4 },
  sumNote: { fontSize: 12, color: colors.sub, marginTop: 8, lineHeight: 17 },
  foot: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 18, lineHeight: 17 },
});

export default withPro(Contributions, 'retirement', { modal: true });
