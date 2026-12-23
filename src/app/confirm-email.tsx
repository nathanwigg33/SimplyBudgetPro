import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Button, Card, Tap } from '../components/ui';
import { api } from '../lib/api';
import { refreshPlan } from '../lib/plan';
import { useAuth } from '../lib/sync';
import { colors } from '../lib/theme';

/** "Confirm your email": send the link again, or fix a mistyped address. */
export default function ConfirmEmail() {
  const email = useAuth((s) => s.email);
  const token = useAuth((s) => s.token);
  const [next, setNext] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(fn: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message ?? 'Something went wrong. Please try again.' });
    }
    setBusy(false);
  }
  const resend = () =>
    run(async () => {
      const r = await api<{ emailOk: boolean }>('/api/email/resend', { method: 'POST', token, body: {} });
      if (r.emailOk) void refreshPlan(true);
      return r.emailOk ? '✅ Your email is already confirmed.' : `📬 Sent to ${email}. If you don’t see it, check your spam folder.`;
    });
  const change = () =>
    run(async () => {
      if (!next.trim() || !pw) throw new Error('Enter the right email and your password.');
      const r = await api<{ email: string }>('/api/email/change', { method: 'POST', token, body: { email: next, password: pw } });
      useAuth.setState({ email: r.email });
      setNext('');
      setPw('');
      return `✅ Fixed. We sent a link to ${r.email}. Use this email to sign in from now on.`;
    });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Confirm your email</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Text style={styles.body}>We sent a link to</Text>
          <Text style={styles.email}>{email}</Text>
          <Text style={styles.body}>Open it to confirm this is your email. It’s how we get you back in if you forget your password.</Text>
          <Button label={busy ? 'One moment…' : 'Send it again'} onPress={resend} style={{ marginTop: 14 }} />
        </Card>
        {msg ? <Text style={[styles.msg, { color: msg.ok ? colors.good : colors.bad }]}>{msg.text}</Text> : null}
        <Text style={styles.h}>Wrong email?</Text>
        <Card>
          <TextInput value={next} onChangeText={setNext} placeholder="The right email" placeholderTextColor={colors.hint} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" style={styles.input} />
          <TextInput value={pw} onChangeText={setPw} placeholder="Your password" placeholderTextColor={colors.hint} secureTextEntry autoCapitalize="none" autoComplete="current-password" style={[styles.input, { marginTop: 10 }]} />
          <Button label="Fix my email" kind="ghost" onPress={change} style={{ marginTop: 14 }} />
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  body: { fontSize: 15, color: colors.sub, lineHeight: 21 },
  email: { fontSize: 17, fontWeight: '800', color: colors.ink, marginVertical: 4 },
  h: { fontSize: 13, fontWeight: '700', color: colors.sub, marginTop: 24, marginBottom: 8, marginLeft: 4, textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { backgroundColor: colors.bg, borderRadius: 14, height: 50, paddingHorizontal: 14, fontSize: 16, color: colors.ink, outlineStyle: 'none' } as any,
  msg: { fontSize: 14, fontWeight: '700', marginTop: 14, lineHeight: 20, textAlign: 'center' },
});
