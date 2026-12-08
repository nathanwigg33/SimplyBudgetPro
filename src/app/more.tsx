import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Tap, tap } from '../components/ui';
import { DEFAULT_FAVORITES, DESTINATIONS, MAX_FAVORITES } from '../lib/nav';
import { useStore } from '../lib/store';
import { colors, tc } from '../lib/theme';

/** Every tab in one place, and where you pick which ones live in the bottom bar. */
export default function More() {
  const favorites = useStore((s) => s.navFavorites);
  const setFavorites = useStore((s) => s.setNavFavorites);
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [editing, setEditing] = useState(edit === '1');
  const [note, setNote] = useState('');

  function go(path: string) {
    router.back();
    setTimeout(() => router.navigate(path as any), 0);
  }

  function toggle(key: string) {
    setNote('');
    if (favorites.includes(key)) {
      if (favorites.length === 1) return setNote('Keep at least one tab in your bar.');
      setFavorites(favorites.filter((k) => k !== key));
    } else {
      if (favorites.length >= MAX_FAVORITES) return setNote(`Your bar holds ${MAX_FAVORITES}. Unstar one first.`);
      // A new tab takes the open spot left of the +; the two right of it stay where they are.
      const next = [...favorites];
      next.splice(Math.max(0, next.length - 2), 0, key);
      setFavorites(next);
    }
    tap();
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={() => router.back()} style={styles.iconBtn}>
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.title}>All tabs</Text>
        <Tap onPress={() => (setEditing(!editing), setNote(''))} style={[styles.editBtn, editing && { backgroundColor: colors.brand }]}>
          <Text style={[styles.editText, editing && { color: '#fff' }]}>{editing ? 'Done' : 'Edit bar'}</Text>
        </Tap>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 50 }}>
        {editing && (
          <Text style={styles.hint}>
            Tap ★ to choose up to {MAX_FAVORITES} tabs for the bottom bar: 3 left of the + and 2 on the right. Everything else stays here.
          </Text>
        )}
        <View style={styles.card}>
          {DESTINATIONS.map((d, i) => {
            const fav = favorites.includes(d.key);
            return (
              <Tap key={d.key} onPress={() => (editing && d.tab ? toggle(d.key) : go(d.path))} style={[styles.row, i > 0 && styles.divider]}>
                <Text style={{ fontSize: 22, width: 36 }}>{d.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{d.title ?? d.label}</Text>
                  <Text style={styles.blurb}>{d.blurb}</Text>
                </View>
                {d.tab ? (
                  editing ? (
                    <Text style={[styles.star, fav && { color: tc('#F5A524') }]}>{fav ? '★' : '☆'}</Text>
                  ) : fav ? (
                    <Text style={styles.inBar}>In bar</Text>
                  ) : (
                    <Icon name="chevron" size={16} color={colors.faint} />
                  )
                ) : editing ? null : (
                  <Icon name="chevron" size={16} color={colors.faint} />
                )}
              </Tap>
            );
          })}
        </View>
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {editing && (
          <Tap onPress={() => (setFavorites(DEFAULT_FAVORITES), setNote(''))} style={styles.reset}>
            <Text style={styles.resetText}>Reset to Home, Budget, Worth, Debt</Text>
          </Tap>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  editBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  editText: { fontSize: 14, fontWeight: '700', color: colors.brand },
  hint: { fontSize: 14, color: colors.sub, marginBottom: 12, lineHeight: 20 },
  card: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  blurb: { fontSize: 13, color: colors.sub, marginTop: 2 },
  star: { fontSize: 24, color: colors.faint, width: 30, textAlign: 'center' },
  inBar: { fontSize: 12, fontWeight: '700', color: colors.brand, backgroundColor: tc('#ECEAFE'), paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  note: { fontSize: 14, fontWeight: '600', color: colors.warn, textAlign: 'center', marginTop: 12 },
  reset: { marginTop: 16, alignItems: 'center', paddingVertical: 10 },
  resetText: { fontSize: 14, fontWeight: '700', color: colors.sub },
});
