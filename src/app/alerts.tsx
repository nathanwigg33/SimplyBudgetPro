import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Card, Tap } from '../components/ui';
import { AlertRow, clearAlerts, fetchAlerts, markAlertsRead } from '../lib/push';
import { useBell } from '../lib/bell';
import { colors } from '../lib/theme';
import { withPro } from '../components/ProLock';

const EMOJI = { bills: '📅', budget: '⚠️', logs: '💼', goals: '🎯' } as const;

function when(ms: number) {
  const d = new Date(ms);
  const today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function Alerts() {
  const [rows, setRows] = useState<AlertRow[] | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetchAlerts()
      .then((r) => {
        setRows(r);
        if (r.some((x) => !x.read)) void markAlertsRead().then(() => useBell.setState({ unread: 0 }));
      })
      .catch((e) => {
        setErr(e?.message ?? 'Couldn’t load alerts.');
        setRows([]);
      });
  }, []);

  function clearOne(a: AlertRow) {
    setRows((r) => r?.filter((x) => x.dkey !== a.dkey) ?? r);
    void clearAlerts({ key: a.dkey }).catch(() => setErr('Couldn’t clear that one. Check your connection.'));
  }

  function clearAll() {
    setRows([]);
    void clearAlerts({ all: true }).catch(() => setErr('Couldn’t clear alerts. Check your connection.'));
  }

  function open(a: AlertRow) {
    router.back();
    if (a.url && a.url !== '/') setTimeout(() => router.push(a.url as any), 50);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>Alerts</Text>
        <Tap onPress={() => router.push('/notifications')} style={styles.iconBtn} accessibilityLabel="Notification settings">
          <Text style={{ fontSize: 18 }}>⚙️</Text>
        </Tap>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        {rows === null ? (
          <Text style={styles.empty}>Loading…</Text>
        ) : rows.length === 0 ? (
          <View style={{ alignItems: 'center', marginTop: 40 }}>
            <Text style={{ fontSize: 44 }}>🔔</Text>
            <Text style={styles.emptyTitle}>{err || 'You’re all caught up ✨'}</Text>
            <Text style={styles.empty}>New bill reminders, budget warnings and goal milestones will show up here.</Text>
          </View>
        ) : (
          <>
          <View style={styles.listHead}>
            <Text style={styles.count}>{rows.length === 1 ? '1 alert' : `${rows.length} alerts`}</Text>
            <Tap onPress={clearAll} accessibilityLabel="Clear all alerts">
              <Text style={styles.clearAll}>Clear all</Text>
            </Tap>
          </View>
          <Card style={{ paddingVertical: 4 }}>
            {rows.map((a, i) => (
              <Tap key={a.dkey} onPress={() => open(a)} style={[styles.row, i > 0 && styles.divider]}>
                <Text style={{ fontSize: 22, width: 34 }}>{EMOJI[a.kind] ?? '🔔'}</Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {!a.read ? <View style={styles.dot} /> : null}
                    <Text style={styles.rowTitle} numberOfLines={2}>
                      {a.title}
                    </Text>
                  </View>
                  <Text style={styles.rowSub}>{a.body}</Text>
                  <Text style={styles.when}>{when(a.created_at)}</Text>
                </View>
                <Tap onPress={() => clearOne(a)} style={styles.x} accessibilityLabel={`Clear ${a.title}`}>
                  <Text style={styles.xText}>✕</Text>
                </Tap>
              </Tap>
            ))}
          </Card>
          <Text style={styles.note}>Alerts you’ve seen clear themselves after 3 days.</Text>
          </>
        )}
        <Tap onPress={() => router.push('/notifications')}>
          <Text style={styles.link}>Notification settings</Text>
        </Tap>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  rowSub: { fontSize: 13, color: colors.sub, marginTop: 2, lineHeight: 18 },
  when: { fontSize: 12, color: colors.faint, marginTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 10 },
  empty: { fontSize: 14, color: colors.sub, textAlign: 'center', marginTop: 6, lineHeight: 20, paddingHorizontal: 20 },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4 },
  count: { fontSize: 13, fontWeight: '700', color: colors.sub },
  clearAll: { fontSize: 15, fontWeight: '700', color: colors.brand, paddingVertical: 4 },
  x: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginLeft: 6, backgroundColor: colors.track },
  xText: { fontSize: 13, fontWeight: '800', color: colors.sub },
  note: { fontSize: 12, color: colors.faint, textAlign: 'center', marginTop: 12 },
  link: { fontSize: 15, fontWeight: '600', color: colors.brand, textAlign: 'center', marginTop: 20 },
});

export default withPro(Alerts, 'notifications', { modal: true });
