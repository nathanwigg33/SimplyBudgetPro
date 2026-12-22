import { router, useLocalSearchParams } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { TransferList } from '../components/TransferList';
import { Button, Chip, confirmAction, Tap } from '../components/ui';
import { usesPlace } from '../lib/cleanup';
import { money, toISO } from '../lib/format';
import { accountBalance } from '../lib/networth';
import { useStore } from '../lib/store';
import { accountKinds, colors, tc } from '../lib/theme';
import { AccountKind } from '../lib/types';

export default function AccountEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const accts = useStore((s) => s.accounts);
  const save = useStore((s) => s.saveAccount);
  const del = useStore((s) => s.deleteAccount);
  const txns = useStore((s) => s.txns);
  const transfers = useStore((s) => s.transfers);
  const existing = id ? accts.find((a) => a.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(existing?.kind ?? 'credit');
  const [limit, setLimit] = useState(existing?.limit ? String(existing.limit) : '');
  const startBal = existing && typeof existing.balance === 'number' ? accountBalance(existing, txns, transfers) : undefined;
  // The field follows the live balance (it changes when you record a payment from here) until you type in it.
  const [typedBal, setTypedBal] = useState<string | null>(null);
  const bal = typedBal ?? (startBal !== undefined ? String(startBal) : '');
  const recurring = useStore((s) => s.recurring);
  const paying = existing ? recurring.filter((r) => usesPlace(r, { type: 'account', id: existing.id })) : [];
  const [deleting, setDeleting] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [moveTo, setMoveTo] = useState<string | undefined>();
  const others = accts.filter((a) => a.id !== existing?.id && (a.kind !== 'credit' || paying.every((r) => r.direction === 'out' && !r.payDebt)));
  const [inWorth, setInWorth] = useState(!existing?.hideFromNetWorth);

  function onSave() {
    if (!name.trim()) return;
    const l = parseFloat(limit.replace(/[$,]/g, ''));
    const b = parseFloat(bal.replace(/[$,]/g, ''));
    const hasBal = bal.trim() !== '' && !isNaN(b);
    // Only re-anchor the balance when it was changed, so logged transactions keep moving it.
    const balFields = !hasBal
      ? { balance: undefined, balanceAsOf: undefined, balanceSeen: undefined, balanceSetAt: undefined }
      : typedBal === null || (startBal !== undefined && Math.abs(b - startBal) < 0.005)
        ? {}
        : {
            balance: b,
            balanceAsOf: toISO(new Date()),
            balanceSeen: existing ? txns.filter((t) => t.accountId === existing.id).map((t) => t.id) : [],
            balanceSetAt: Date.now(),
          };
    save({ id: existing?.id, name: name.trim(), kind, limit: kind === 'credit' && l > 0 ? l : undefined, hideFromNetWorth: !inWorth, ...balFields });
    router.back();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>{existing ? 'Edit account' : 'New account'}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Name</Text>
        <TextInput value={name} onChangeText={setName} placeholder="e.g. Chase Sapphire" placeholderTextColor={colors.hint} style={styles.input} />
        <Text style={styles.label}>Type</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {accountKinds.map((x) => (
            <Chip key={x.k} label={`${x.emoji} ${x.label}`} active={kind === x.k} onPress={() => setKind(x.k)} color={colors.ink} />
          ))}
        </View>
        {kind === 'credit' && (
          <>
            <Text style={styles.label}>Credit limit (optional)</Text>
            <TextInput value={limit} onChangeText={setLimit} keyboardType="decimal-pad" placeholder="$0" placeholderTextColor={colors.hint} style={styles.input} />
          </>
        )}
        <Text style={styles.label}>{kind === 'credit' ? 'Amount you owe right now' : 'Current balance'}</Text>
        <TextInput value={bal} onChangeText={setTypedBal} keyboardType="decimal-pad" placeholder="Leave blank to skip" placeholderTextColor={colors.hint} style={styles.input} />
        <Text style={styles.help}>
          {kind === 'credit'
            ? 'Enter it once. Spending you log on this card raises it; refunds and payments lower it.'
            : 'Enter it once. Money you log in or out of this account, and payments you make from it, move it automatically.'}
          {startBal !== undefined ? ` Right now it’s ${money(startBal, { cents: true })}.` : ''}
        </Text>
        <View style={styles.switchRow}>
          <Text style={styles.switchText}>Count toward net worth</Text>
          <Switch value={inWorth} onValueChange={setInWorth} trackColor={{ true: colors.brand, false: colors.line }} />
        </View>
        {existing && startBal !== undefined && (
          <>
            <Tap
              style={styles.payBtn}
              onPress={() =>
                router.push({
                  pathname: '/transfer',
                  params: existing.kind === 'credit' ? { kind: 'card', to: `account:${existing.id}` } : { kind: 'move', from: `account:${existing.id}` },
                })
              }
            >
              <Text style={styles.payText}>{existing.kind === 'credit' ? '💳  Pay this card' : '↔️  Move money from this account'}</Text>
            </Tap>
            <Text style={styles.label}>Payments & transfers</Text>
            <TransferList only={{ type: 'account', id: existing.id }} />
            {!transfers.some((t) => t.to.id === existing.id || t.from.id === existing.id) && <Text style={styles.help}>None yet.</Text>}
          </>
        )}
        <Button label={existing ? 'Save' : 'Add account'} onPress={onSave} style={{ marginTop: 26, opacity: name.trim() ? 1 : 0.4 }} />
        {existing && !deleting && (
          <Button
            label="Delete account"
            kind="danger"
            style={{ marginTop: 12 }}
            onPress={() => {
              if (paying.length) return setDeleting(true);
              confirmAction('Delete account?', 'Past transactions stay, without an account name.', () => {
                del(existing.id);
                router.back();
              });
            }}
          />
        )}
        {existing && deleting && (
          <View style={styles.delBox} onLayout={(e) => scroll.current?.scrollTo({ y: e.nativeEvent.layout.y - 12, animated: true })}>
            <Text style={styles.delTitle}>{paying.length === 1 ? `${paying[0].desc} uses this account` : `${paying.length} bills and paychecks use this account`}</Text>
            <Text style={styles.delText}>
              {paying.length > 1 ? `${paying.map((r) => r.desc).join(', ')}. ` : ''}Pick the account to use instead, or pause {paying.length === 1 ? 'it' : 'them'} until you choose one. Past transactions stay, without an account name.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 }}>
              {others.map((a) => (
                <Chip key={a.id} label={a.name} active={moveTo === a.id} onPress={() => setMoveTo(a.id)} />
              ))}
              <Chip label={`⏸ Pause ${paying.length === 1 ? 'it' : 'them'}`} active={!moveTo} onPress={() => setMoveTo(undefined)} />
            </View>
            <Button
              label="Delete account"
              kind="danger"
              style={{ marginTop: 8 }}
              onPress={() => {
                del(existing.id, moveTo ? { type: 'account', id: moveTo } : undefined);
                router.back();
              }}
            />
            <Button label="Keep account" kind="ghost" style={{ marginTop: 10 }} onPress={() => setDeleting(false)} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  delBox: { backgroundColor: colors.card, borderRadius: 20, padding: 16, marginTop: 14 },
  delTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  delText: { fontSize: 14, color: colors.sub, lineHeight: 20, marginTop: 4 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  label: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 18, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  help: { fontSize: 13, color: colors.sub, marginTop: 8, marginHorizontal: 4, lineHeight: 18 },
  payBtn: { backgroundColor: tc('#ECEAFE'), borderRadius: 16, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  payText: { fontSize: 16, fontWeight: '700', color: colors.brand },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.card, borderRadius: 16, paddingHorizontal: 16, height: 52, marginTop: 18 },
  switchText: { fontSize: 16, fontWeight: '600', color: colors.ink },
  input: { backgroundColor: colors.card, borderRadius: 16, height: 52, paddingHorizontal: 16, fontSize: 17, color: colors.ink, outlineStyle: 'none' } as any,
});
