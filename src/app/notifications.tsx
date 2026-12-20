import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Card, Chip, Tap } from '../components/ui';
import { disablePush, enablePush, pushState, PushState, testPush } from '../lib/push';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';
import { withPro } from '../components/ProLock';

const HOURS = [6, 7, 8, 9, 12, 17, 18, 20];
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

const KINDS = [
  { key: 'bills', emoji: '📅', title: 'Bills & loan payments', sub: 'A heads-up before each bill, and a nudge if one still needs your OK' },
  { key: 'budget', emoji: '⚠️', title: 'Budget warnings', sub: 'When a category gets close to or goes over its budget' },
  { key: 'logs', emoji: '💼', title: 'Paycheck & automatic logs', sub: 'When something is logged for you automatically that day' },
  { key: 'goals', emoji: '🎯', title: 'Goals & weekly recap', sub: 'Goal milestones (25%, 50%, 75%, done) and a Sunday recap' },
] as const;

function Notifications() {
  const notify = useStore((s) => s.notify);
  const setNotify = useStore((s) => s.setNotify);
  const [st, setSt] = useState<PushState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void pushState().then(setSt);
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const s = await enablePush();
      setSt(s);
      if (s === 'on') {
        const r = await testPush();
        setMsg({ ok: true, text: r.sent ? '✅ Notifications are on. We just sent you a test one.' : '✅ Notifications are on.' });
      } else if (s === 'blocked') setMsg({ ok: false, text: 'Notifications are blocked for this app. Allow them in your phone or browser settings, then try again.' });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? 'Couldn’t turn notifications on. Please try again.' });
    }
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setSt(await disablePush());
    setMsg({ ok: true, text: 'Notifications are off on this device. Alerts still show under 🔔 on Home.' });
    setBusy(false);
  }

  async function sendTest() {
    setMsg(null);
    try {
      const r = await testPush();
      setMsg(r.sent ? { ok: true, text: '✅ Sent. It should show up in a few seconds.' } : { ok: false, text: 'No device is set up yet. Turn notifications on first.' });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? 'Couldn’t send a test.' });
    }
  }

  const status: Record<PushState | 'loading', string> = {
    loading: 'Checking…',
    on: 'On for this device',
    off: 'Off for this device',
    blocked: 'Blocked in your settings',
    'needs-home-screen': 'Needs the Home Screen app',
    unsupported: 'Not available in this browser',
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Notifications</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontSize: 28 }}>🔔</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Push notifications</Text>
              <Text style={[styles.rowSub, { color: st === 'on' ? colors.good : colors.sub }]}>● {status[st]}</Text>
            </View>
          </View>
          {st === 'needs-home-screen' ? (
            <Text style={[styles.body, { marginTop: 12 }]}>
              On iPhone, notifications only work from the app on your Home Screen. In Safari tap the Share button → “Add to Home Screen”, open Dove Dollar from that icon, then come back here.
            </Text>
          ) : st === 'unsupported' ? (
            <Text style={[styles.body, { marginTop: 12 }]}>This browser can’t show notifications. Alerts still show under 🔔 on Home.</Text>
          ) : st === 'blocked' ? (
            <Text style={[styles.body, { marginTop: 12 }]}>Notifications were blocked for this app. Turn them back on in your phone’s Settings → Notifications (or the browser’s site settings), then tap below.</Text>
          ) : null}
          {st === 'on' ? (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button label="Send a test" kind="ghost" onPress={sendTest} style={{ flex: 1 }} />
              <Button label={busy ? '…' : 'Turn off'} kind="ghost" onPress={busy ? () => {} : turnOff} style={{ flex: 1 }} />
            </View>
          ) : st === 'off' || st === 'blocked' ? (
            <Button label={busy ? 'Turning on…' : 'Turn on notifications'} onPress={busy ? () => {} : turnOn} style={{ marginTop: 14 }} />
          ) : null}
          {msg ? <Text style={[styles.msg, { color: msg.ok ? colors.good : colors.bad }]}>{msg.text}</Text> : null}
        </Card>

        <Text style={styles.h}>What to tell me about</Text>
        <Card style={{ paddingVertical: 4 }}>
          {KINDS.map((k, i) => (
            <View key={k.key} style={[styles.row, i > 0 && styles.divider]}>
              <Text style={{ fontSize: 22, width: 34 }}>{k.emoji}</Text>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.rowTitle}>{k.title}</Text>
                <Text style={styles.rowSub}>{k.sub}</Text>
              </View>
              <Switch value={notify[k.key]} onValueChange={(v) => setNotify({ [k.key]: v })} trackColor={{ true: colors.brand, false: colors.line }} accessibilityLabel={k.title} />
            </View>
          ))}
        </Card>

        <Text style={styles.h}>Daily reminder time</Text>
        <Card>
          <Text style={styles.body}>Bill reminders, automatic logs and the Sunday recap come at this time. Budget and goal alerts come as they happen (8am–9pm only).</Text>
          <View style={styles.chips}>
            {HOURS.map((h) => (
              <Chip key={h} label={hourLabel(h)} active={notify.hour === h} onPress={() => setNotify({ hour: h })} />
            ))}
          </View>
        </Card>

        <Text style={styles.h}>Remind me about bills</Text>
        <Card>
          <View style={styles.chips}>
            {[0, 1, 2, 3].map((d) => (
              <Chip key={d} label={d === 0 ? 'Same day' : d === 1 ? '1 day before' : `${d} days before`} active={notify.days === d} onPress={() => setNotify({ days: d })} />
            ))}
          </View>
        </Card>
        <Text style={styles.foot}>These settings follow your account, so they apply on all your devices. Time zone: {notify.tz.replace(/_/g, ' ')}.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  h: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 22, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  body: { fontSize: 14, color: colors.sub, lineHeight: 20 },
  msg: { fontSize: 14, fontWeight: '600', marginTop: 12, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  rowSub: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  foot: { fontSize: 12, color: colors.faint, marginTop: 14, marginHorizontal: 4, lineHeight: 17 },
});

export default withPro(Notifications, 'notifications', { modal: true });
