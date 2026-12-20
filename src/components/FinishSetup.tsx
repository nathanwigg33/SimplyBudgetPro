import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { confirmAction, Tap } from './ui';
import { STEP_INFO } from '../lib/setupSteps';
import { useIsPro } from '../lib/plan';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';

/** Home card listing the setup steps that were skipped, until they're done (or hidden). */
export function FinishSetup() {
  const all = useStore((s) => s.setupTodo);
  const pro = useIsPro();
  // Bills, cards & loans, and savings are Pro steps.
  const todo = pro ? all : all.filter((st) => st === 'accounts' || st === 'amounts');
  const setTodo = useStore((s) => s.setSetupTodo);
  if (!todo?.length) return null;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={styles.title}>✨ Finish setting up</Text>
        <Text style={styles.count}>{todo.length} left</Text>
      </View>
      <Text style={styles.sub}>A few minutes now makes every tab accurate.</Text>
      {todo.map((st, i) => (
        <Tap key={st} onPress={() => router.push({ pathname: '/setup', params: { mode: 'one', step: st } })} style={[styles.row, i > 0 && styles.divider]}>
          <Text style={{ fontSize: 22, width: 34 }}>{STEP_INFO[st].emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{STEP_INFO[st].title}</Text>
            <Text style={styles.rowSub}>{STEP_INFO[st].short}</Text>
          </View>
          <Text style={styles.go}>Start ›</Text>
        </Tap>
      ))}
      <Tap
        onPress={() => confirmAction('Hide this list?', 'You can always run setup again from Settings.', 'Hide', () => setTodo(all.filter((st) => !todo.includes(st))))}
        style={{ alignSelf: 'center', paddingTop: 10 }}
      >
        <Text style={styles.hide}>Hide this</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 16, marginTop: 16, borderWidth: 1.5, borderColor: colors.brand },
  title: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.ink },
  count: { fontSize: 13, fontWeight: '800', color: colors.brand },
  sub: { fontSize: 13, color: colors.sub, marginTop: 3, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowSub: { fontSize: 12, color: colors.sub, marginTop: 1 },
  go: { fontSize: 14, fontWeight: '800', color: colors.brand },
  hide: { fontSize: 13, fontWeight: '700', color: colors.faint },
});
