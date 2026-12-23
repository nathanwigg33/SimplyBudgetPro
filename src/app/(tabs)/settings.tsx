import { ProTag } from '../../components/ProLock';
import { trialDaysLeft, useEffectivePlan, usePlan } from '../../lib/plan';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Card, confirmAction, SectionTitle, Tap } from '../../components/ui';
import { copyBackup, parseBackup, pickBackupFile, readClipboard, saveBackupFile } from '../../lib/backup';
import { APP_NAME, emailSupport, LEGAL, openLink, SUPPORT_EMAIL } from '../../lib/brand';
import { isInstalled } from '../../lib/install';
import { startTour } from '../../lib/tour';
import { money } from '../../lib/format';
import { accountBalance, accountIsDebt, itemValue, retirementKinds } from '../../lib/networth';
import { useStore } from '../../lib/store';
import { signOut, useAuth, useSync } from '../../lib/sync';
import { applyScheme } from '../../lib/scheme';
import { accountKinds, colors, Scheme, schemePref, SchemePref, schemePreview } from '../../lib/theme';

export default function Settings() {
  const plan = useEffectivePlan();
  const planRaw = usePlan();
  const planText = plan.preview
    ? `Previewing ${planRaw.preview === 'none' ? 'trial ended' : planRaw.preview}`
    : plan.level === 'none'
      ? `${planRaw.ended ? 'Plan' : 'Free trial'} ended · view only`
      : plan.trial
        ? `Pro free trial · ${trialDaysLeft(plan.trialEndsAt)} days left`
        : planRaw.reason === 'paid'
          ? `${plan.level === 'pro' ? 'Pro' : 'Basic'}${planRaw.billing ? (planRaw.billing.issue ? ' · payment problem' : planRaw.billing.canceled ? ' · canceled' : planRaw.billing.every === 'year' ? ' · yearly' : ' · monthly') : ''} · manage or cancel`
          : planRaw.reason === 'comp' ? 'Pro · free' : planRaw.reason === 'owner' ? 'Pro · owner' : 'Pro · free during early access';
  const insets = useSafeAreaInsets();
  const name = useStore((s) => s.name);
  const setName = useStore((s) => s.setName);
  const accounts = useStore((s) => s.accounts);
  const cats = useStore((s) => s.categories);
  const txns = useStore((s) => s.txns);
  const month = useStore((s) => s.month);
  const clearSamples = useStore((s) => s.clearSamples);
  const resetAll = useStore((s) => s.resetAll);
  const sampleCount = txns.filter((t) => t.sample).length;
  const restore = useStore((s) => s.restore);
  const [note, setNote] = useState('');
  const email = useAuth((s) => s.email);
  const recurringCount = useStore((s) => s.recurring.length);
  const recurring = useStore((s) => s.recurring);
  const worthItems = useStore((s) => s.worthItems);
  const retirement = worthItems.filter((i) => i.group === 'retirement');
  const transfers = useStore((s) => s.transfers);
  const allTxns = useStore((s) => s.txns);
  const sync = useSync();
  const syncText =
    sync.status === 'syncing'
      ? 'Saving…'
      : sync.status === 'offline'
        ? 'Offline. Changes will save when you’re back online'
        : sync.status === 'error'
          ? `Couldn’t save: ${sync.error ?? 'unknown error'}. Retrying…`
          : sync.lastSynced
            ? `All changes saved · ${new Date(sync.lastSynced).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
            : 'All changes saved';
  const syncColor = sync.status === 'error' ? colors.bad : sync.status === 'offline' ? colors.warnInk : colors.good;

  async function doRestore(read: () => Promise<string>) {
    setNote('');
    try {
      const d = parseBackup(await read());
      const when = d.savedAt ? new Date(d.savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'earlier';
      confirmAction(
        'Restore this backup?',
        `Backup from ${when} with ${d.txns.length} transactions and ${d.categories.length} categories. It replaces everything currently in this app.`,
        'Restore',
        () => {
          restore(d);
          setNote(`✅ Restored ${d.txns.length} transactions.`);
        },
      );
    } catch (e: any) {
      setNote(`⚠️ ${e?.message ?? 'Something went wrong.'}`);
    }
  }

  const spendByAcct = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of txns) {
      if (!t.date.startsWith(month)) continue;
      const v = t.direction === 'out' ? t.amount : -t.amount;
      const c = cats.find((x) => x.id === t.categoryId);
      if (c?.type === 'income') continue;
      m.set(t.accountId, (m.get(t.accountId) ?? 0) + v);
    }
    return m;
  }, [txns, cats, month]);


  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 50 }} keyboardShouldPersistTaps="handled">
      <Tap onPress={() => router.navigate('/')} style={styles.backRow} accessibilityLabel="Back to Home">
        <Icon name="back" size={18} color={colors.brand} />
        <Text style={styles.backText}>Home</Text>
      </Tap>
      <Text style={styles.h1}>Settings</Text>

      <Card style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center' }}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(name || '?').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.small}>Your name</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.hint} style={styles.nameInput} />
        </View>
      </Card>

      <SectionTitle>Color scheme</SectionTitle>
      <View style={styles.schemes}>
        {SCHEMES.map(({ key, label, sub }) => {
          const on = schemePref === key;
          return (
            <Tap
              key={key}
              onPress={() => !on && applyScheme(key)}
              style={[styles.scheme, on && { borderColor: colors.brand }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${label} color scheme`}
            >
              {/* A tiny preview of the app in this scheme (Automatic shows light and dark side by side) */}
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {(key === 'auto' ? (['colorful', 'dark'] as Scheme[]) : [key]).map((k) => (
                  <View key={k} style={[styles.preview, { flex: 1, backgroundColor: MINI[k].bg }]}>
                    <View style={[styles.previewHead, { backgroundColor: MINI[k].head }]}>
                      <View style={[styles.previewBar, { backgroundColor: MINI[k].bar, width: '55%' }]} />
                    </View>
                    <View style={styles.previewDots}>
                      {schemePreview[k].slice(0, key === 'auto' ? 3 : 5).map((c) => (
                        <View key={c} style={[styles.previewDot, { backgroundColor: c }]} />
                      ))}
                    </View>
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.schemeLabel}>{label}</Text>
                  <Text style={styles.schemeSub}>{sub}</Text>
                </View>
                <View style={[styles.radio, on && { borderColor: colors.brand }]}>{on && <View style={styles.radioDot} />}</View>
              </View>
            </Tap>
          );
        })}
      </View>

      <SectionTitle
        right={
          <Tap onPress={() => router.push('/account')}>
            <Text style={styles.link}>＋ Add</Text>
          </Tap>
        }
      >
        Cards & accounts
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {accounts.map((a, i) => {
          const k = accountKinds.find((x) => x.k === a.kind);
          const spent = spendByAcct.get(a.id) ?? 0;
          // The number on the right is the balance (what a card owes), like everywhere else; spending goes underneath.
          const hasBal = typeof a.balance === 'number';
          const bal = hasBal ? accountBalance(a, allTxns, transfers) : 0;
          return (
            <Tap key={a.id} onPress={() => router.push({ pathname: '/account', params: { id: a.id } })} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={{ fontSize: 22, width: 34 }}>{k?.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{a.name}</Text>
                <Text style={styles.rowSub}>
                  {k?.label}
                  {spent ? ` · ${money(spent)} spent this month` : ''}
                  {a.limit ? ` (${Math.round((spent / a.limit) * 100)}% of ${money(a.limit)} limit)` : ''}
                </Text>
              </View>
              <Text style={[styles.rowAmt, !hasBal && { color: colors.faint }]}>{hasBal ? (accountIsDebt(a) ? `${money(bal)} owed` : money(bal)) : 'Add balance'}</Text>
              <Icon name="chevron" size={16} color={colors.faint} />
            </Tap>
          );
        })}
      </Card>

      <SectionTitle
        right={
          <Tap onPress={() => router.push({ pathname: '/asset', params: { group: 'retirement' } })}>
            <Text style={styles.link}>＋ Add</Text>
          </Tap>
        }
      >
        Retirement accounts
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {retirement.length ? (
          retirement.map((r, i) => {
            const contrib = recurring.find((x) => x.contribTo === `item:${r.id}` && !x.paused);
            return (
              <Tap key={r.id} onPress={() => router.push({ pathname: '/asset', params: { id: r.id } })} style={[styles.row, i > 0 && styles.divider]}>
                <Text style={{ fontSize: 22, width: 34 }}>🌴</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.name}</Text>
                  <Text style={styles.rowSub}>
                    {retirementKinds.find((k) => k.k === r.retirementKind)?.label ?? 'Retirement'}
                    {contrib ? ` · 🔁 ${money(contrib.amount)}${contrib.match ? ` + ${money(contrib.match)} match` : ''} each payday` : ''}
                  </Text>
                </View>
                <Text style={styles.rowAmt}>{money(itemValue(r, transfers, allTxns))}</Text>
                <Icon name="chevron" size={16} color={colors.faint} />
              </Tap>
            );
          })
        ) : (
          <Tap onPress={() => router.push({ pathname: '/asset', params: { group: 'retirement' } })} style={styles.row}>
            <Text style={{ fontSize: 22, width: 34 }}>🌴</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Add a 401(k) or IRA</Text>
              <Text style={styles.rowSub}>Counts toward net worth; contributions can add themselves every payday</Text>
            </View>
            <Icon name="chevron" size={16} color={colors.faint} />
          </Tap>
        )}
      </Card>

      <SectionTitle>Recurring</SectionTitle>
      <Tap onPress={() => router.push('/recurring')}>
        <Card style={styles.row}>
          <Text style={{ fontSize: 22, width: 34 }}>🔁</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Bills & paychecks</Text>
            <Text style={styles.rowSub}>
              {recurringCount ? `${recurringCount} set up · rent, paychecks, subscriptions` : 'Set up rent, paychecks and subscriptions to log themselves'}
            </Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Card>
      </Tap>

      <SectionTitle>Categories</SectionTitle>
      <Tap onPress={() => router.navigate('/budget')}>
        <Card style={styles.row}>
          <Text style={{ fontSize: 22, width: 34 }}>🏷</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{cats.length} categories</Text>
            <Text style={styles.rowSub}>Edit names, icons & budgets on the Budget tab</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Card>
      </Tap>

      <SectionTitle>Backup & restore</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Tap
          style={styles.row}
          onPress={async () => {
            const ok = await copyBackup();
            setNote(ok ? `✅ Backup copied (${txns.length} transactions). Open the other app and tap “Paste backup”.` : '⚠️ Couldn’t copy. Try “Save backup file” instead.');
          }}
        >
          <Text style={{ fontSize: 22, width: 34 }}>📋</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Copy backup</Text>
            <Text style={styles.rowSub}>Quickest way to move your data to another copy of the app</Text>
          </View>
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => saveBackupFile().catch(() => setNote('⚠️ Couldn’t save the file.'))}>
          <Text style={{ fontSize: 22, width: 34 }}>💾</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Save backup file</Text>
            <Text style={styles.rowSub}>Keep a copy in Files, iCloud Drive or email</Text>
          </View>
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => doRestore(readClipboard)}>
          <Text style={{ fontSize: 22, width: 34 }}>📥</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Paste backup</Text>
            <Text style={styles.rowSub}>Restore from a backup you copied</Text>
          </View>
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => doRestore(pickBackupFile)}>
          <Text style={{ fontSize: 22, width: 34 }}>📂</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Restore from a file</Text>
            <Text style={styles.rowSub}>Pick a saved backup file</Text>
          </View>
        </Tap>
      </Card>
      {note ? <Text style={styles.note}>{note}</Text> : null}

      <SectionTitle>Account</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <View style={styles.row}>
          <Text style={{ fontSize: 22, width: 34 }}>👤</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {email}
            </Text>
            <Text style={[styles.rowSub, { color: syncColor }]}>● {syncText}</Text>
          </View>
        </View>
        <Tap style={[styles.row, styles.divider]} onPress={() => router.push('/plans')}>
          <Text style={{ fontSize: 22, width: 34 }}>⭐</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Your plan</Text>
            <Text style={[styles.rowSub, plan.level === 'none' && { color: colors.bad, fontWeight: '700' }]}>{planText}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => router.push({ pathname: '/setup', params: { mode: 'again' } })}>
          <Text style={{ fontSize: 22, width: 34 }}>🧭</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Run setup again</Text>
            <Text style={styles.rowSub}>Walk through accounts, budget, bills, debts and savings. Adds to what you have</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => router.push('/notifications')}>
          <Text style={{ fontSize: 22, width: 34 }}>🔔</Text>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.rowTitle}>Notifications</Text>
              {plan.level !== 'pro' ? <ProTag /> : null}
            </View>
            <Text style={styles.rowSub}>Bill reminders, budget warnings and goal alerts</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => (router.navigate('/'), setTimeout(startTour, 600))}>
          <Text style={{ fontSize: 22, width: 34 }}>🧭</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Show me around again</Text>
            <Text style={styles.rowSub}>Replay the quick tour of the app</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        {Platform.OS === 'web' && !isInstalled() ? (
          <Tap style={[styles.row, styles.divider]} onPress={() => router.push('/install')}>
            <Text style={{ fontSize: 22, width: 34 }}>📲</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Add to Home Screen</Text>
              <Text style={styles.rowSub}>Open {APP_NAME} like a regular app on your phone</Text>
            </View>
            <Icon name="chevron" size={16} color={colors.faint} />
          </Tap>
        ) : null}
        <Tap style={[styles.row, styles.divider]} onPress={() => router.push('/security')}>
          <Text style={{ fontSize: 22, width: 34 }}>🔐</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Password & account</Text>
            <Text style={styles.rowSub}>Change your password or delete your account</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap
          style={[styles.row, styles.divider]}
          onPress={() =>
            confirmAction('Sign out?', 'Your budget stays safe in your account. Sign back in on any device to see it.', 'Sign out', () => {
              void signOut().then((done) => {
                if (done) return;
                confirmAction(
                  'Some changes aren’t saved yet',
                  'Your latest changes couldn’t be sent to your account, probably because there’s no internet. Stay signed in and they’ll save by themselves once you’re back online. If you sign out now, they’ll be lost.',
                  'Sign out anyway',
                  () => void signOut({ force: true }),
                );
              });
            })
          }
        >
          <Text style={{ fontSize: 22, width: 34 }}>🚪</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Sign out</Text>
            <Text style={styles.rowSub}>Removes your budget from this device until you sign in again</Text>
          </View>
        </Tap>
      </Card>

      <SectionTitle>Data</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {sampleCount > 0 && (
          <Tap
            style={styles.row}
            onPress={() => confirmAction('Clear imported transactions?', `Removes the ${sampleCount} transactions copied from your sheet. Your categories, budgets and accounts stay.`, 'Clear', clearSamples)}
          >
            <Text style={{ fontSize: 22, width: 34 }}>🧹</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Start fresh</Text>
              <Text style={styles.rowSub}>Clear the {sampleCount} transactions imported from your sheet</Text>
            </View>
          </Tap>
        )}
        <Tap
          style={[styles.row, sampleCount > 0 && styles.divider]}
          onPress={() => confirmAction('Erase everything?', 'Deletes all your transactions, categories and accounts from your account on every device, and starts setup again. Save a backup first if you might want them back.', 'Erase', () => { resetAll(); router.replace('/welcome'); })}
        >
          <Text style={{ fontSize: 22, width: 34 }}>↺</Text>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: colors.bad }]}>Erase & start over</Text>
            <Text style={styles.rowSub}>Clears your budget everywhere and runs setup again</Text>
          </View>
        </Tap>
      </Card>

      <SectionTitle>Help</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Tap style={styles.row} onPress={emailSupport}>
          <Text style={{ fontSize: 22, width: 34 }}>💬</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Contact support</Text>
            <Text style={styles.rowSub}>Questions or problems? Email {SUPPORT_EMAIL}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
      </Card>

      <SectionTitle>Legal</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <Tap style={[styles.row]} onPress={() => openLink(LEGAL.privacy)}>
          <Text style={{ fontSize: 22, width: 34 }}>🔒</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Privacy Policy</Text>
            <Text style={styles.rowSub}>{'What we collect and how we protect it'}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => openLink(LEGAL.terms)}>
          <Text style={{ fontSize: 22, width: 34 }}>📄</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Terms of Service</Text>
            <Text style={styles.rowSub}>{`The rules for using ${APP_NAME}`}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
        <Tap style={[styles.row, styles.divider]} onPress={() => openLink(LEGAL.refunds)}>
          <Text style={{ fontSize: 22, width: 34 }}>💳</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Refund Policy</Text>
            <Text style={styles.rowSub}>{'Canceling and refunds for app plans'}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.faint} />
        </Tap>
      </Card>

      <Text style={styles.foot}>{APP_NAME} · version 2.0{'\n'}Your budget is saved to your account and syncs across your devices.</Text>
    </ScrollView>
  );
}

const SCHEMES: { key: SchemePref; label: string; sub: string }[] = [
  { key: 'colorful', label: 'Colorful', sub: 'Bright and playful' },
  { key: 'mono', label: 'Black & white', sub: 'Just the basics' },
  { key: 'dark', label: 'Dark', sub: 'Easy on the eyes at night' },
  { key: 'auto', label: 'Automatic', sub: 'Dark from 7pm to 7am' },
];
/** Preview colors for each scheme, always shown as they really look. */
const MINI: Record<Scheme, { bg: string; head: string; bar: string }> = {
  colorful: { bg: '#F4F5FA', head: '#3B2FD9', bar: '#B067F0' },
  mono: { bg: '#F5F5F5', head: '#111111', bar: '#5C5C5C' },
  dark: { bg: '#111416', head: '#0E2A2E', bar: '#2DD4BF' },
};

const styles = StyleSheet.create({
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 6, marginBottom: 4 },
  backText: { fontSize: 16, fontWeight: '700', color: colors.brand },
  h1: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -0.8 },
  avatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  small: { fontSize: 12, color: colors.sub, fontWeight: '600' },
  nameInput: { fontSize: 20, fontWeight: '700', color: colors.ink, paddingVertical: 2, outlineStyle: 'none' } as any,
  planTitle: { fontSize: 13, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 18, marginBottom: 8, marginLeft: 4 },
  planCard: { flex: 1, paddingVertical: 14, paddingHorizontal: 12 },
  stat: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 4 },
  link: { color: colors.brand, fontWeight: '700', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  schemes: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  scheme: { width: '48%', flexGrow: 1, backgroundColor: colors.card, borderRadius: 18, padding: 10, borderWidth: 2, borderColor: 'transparent' },
  preview: { borderRadius: 10, overflow: 'hidden', height: 64 },
  previewHead: { height: 26, justifyContent: 'center', paddingHorizontal: 8 },
  previewBar: { height: 7, borderRadius: 4, opacity: 0.9 },
  previewDots: { flexDirection: 'row', gap: 4, padding: 8 },
  previewDot: { width: 11, height: 11, borderRadius: 6 },
  schemeLabel: { fontSize: 14, fontWeight: '800', color: colors.ink },
  schemeSub: { fontSize: 11, color: colors.sub, marginTop: 1 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.brand },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowSub: { fontSize: 12, color: colors.sub, marginTop: 2 },
  rowAmt: { fontSize: 14, fontWeight: '700', color: colors.ink, marginRight: 6 },
  note: { fontSize: 13, color: colors.sub, marginTop: 10, marginHorizontal: 6, lineHeight: 18 },
  foot: { textAlign: 'center', color: colors.faint, fontSize: 12, marginTop: 30, lineHeight: 18 },
});
