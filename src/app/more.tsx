import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { Tap, tap } from '../components/ui';
import { DEFAULT_FAVORITES, DESTINATIONS, MAX_FAVORITES, moveTab, splitBar } from '../lib/nav';
import { ProTag } from '../components/ProLock';
import { useIsPro } from '../lib/plan';
import { useStore } from '../lib/store';
import { colors, tc, textOn } from '../lib/theme';

/** Every tab in one place, and where you pick which ones live in the bottom bar. */
export default function More() {
  const favorites = useStore((s) => s.navFavorites);
  const setFavorites = useStore((s) => s.setNavFavorites);
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [editing, setEditing] = useState(edit === '1');
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const pro = useIsPro();
  const favs = favorites.filter((k) => DESTINATIONS.some((d) => d.key === k && d.tab));
  const pickedIdx = picked ? favs.indexOf(picked) : -1;

  function go(path: string) {
    router.back();
    setTimeout(() => router.navigate(path as any), 0);
  }

  function toggle(key: string) {
    setNote('');
    if (favorites.includes(key)) {
      if (favorites.length === 1) return setNote('Keep at least one tab in your bar.');
      setFavorites(favorites.filter((k) => k !== key));
      if (picked === key) setPicked(null);
    } else {
      if (favorites.length >= MAX_FAVORITES) return setNote(`Your bar holds ${MAX_FAVORITES}. Unstar one first.`);
      // A new tab goes at the end of the bar; move it with the arrows above.
      setFavorites([...favorites, key]);
      setPicked(key);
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
          <>
            {/* Your bar as it'll look: tap a tab, then move or remove it. */}
            <Text style={styles.section}>Your bar</Text>
            <View style={styles.preview}>
              {(() => {
                const { left, right } = splitBar(favs);
                const cell = (k: string) => {
                  const d = DESTINATIONS.find((x) => x.key === k)!;
                  const on = picked === k;
                  return (
                    <Tap key={k} onPress={() => (setPicked(on ? null : k), setNote(''))} style={[styles.pCell, on && styles.pCellOn]} accessibilityLabel={`Select ${d.label}`}>
                      <Icon name={d.icon} size={20} color={on ? colors.brand : colors.sub} strokeWidth={on ? 2.3 : 1.9} />
                      <Text style={[styles.pLabel, on && { color: colors.brand }]} numberOfLines={1}>
                        {d.label}
                      </Text>
                    </Tap>
                  );
                };
                return (
                  <>
                    {left.map(cell)}
                    <View style={styles.pPlus}>
                      <Text style={styles.pPlusText}>+</Text>
                    </View>
                    {right.map(cell)}
                    <View style={styles.pCell}>
                      <Icon name="more" size={20} color={colors.faint} />
                      <Text style={styles.pLabel}>More</Text>
                    </View>
                  </>
                );
              })()}
            </View>
            <View style={styles.controls}>
              <Tap
                onPress={() => pickedIdx > 0 && setFavorites(moveTab(favs, pickedIdx, -1))}
                style={[styles.ctrl, pickedIdx <= 0 && styles.ctrlOff]}
                accessibilityLabel="Move left"
              >
                <Text style={styles.ctrlText}>← Left</Text>
              </Tap>
              <Tap
                onPress={() => pickedIdx >= 0 && pickedIdx < favs.length - 1 && setFavorites(moveTab(favs, pickedIdx, 1))}
                style={[styles.ctrl, (pickedIdx < 0 || pickedIdx >= favs.length - 1) && styles.ctrlOff]}
                accessibilityLabel="Move right"
              >
                <Text style={styles.ctrlText}>Right →</Text>
              </Tap>
              <Tap onPress={() => picked && toggle(picked)} style={[styles.ctrl, (!picked || favs.length <= 1) && styles.ctrlOff]} accessibilityLabel="Remove from bar">
                <Text style={[styles.ctrlText, { color: colors.bad }]}>✕ Remove</Text>
              </Tap>
            </View>
            <Text style={styles.hint}>
              {picked ? 'Use the arrows to move it, or remove it.' : 'Tap a tab above to move or remove it.'} Star up to {MAX_FAVORITES} below. Fewer is fine for a simpler bar.
            </Text>
            <Text style={[styles.section, { marginTop: 22 }]}>All tabs</Text>
          </>
        )}
        <View style={styles.card}>
          {DESTINATIONS.map((d, i) => {
            const fav = favorites.includes(d.key);
            return (
              <Tap key={d.key} onPress={() => (editing && d.tab ? toggle(d.key) : go(d.path))} style={[styles.row, i > 0 && styles.divider]}>
                <Text style={{ fontSize: 22, width: 36 }}>{d.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.name}>{d.title ?? d.label}</Text>
                    {d.pro && !pro ? <ProTag /> : null}
                  </View>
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
  hint: { fontSize: 13, color: colors.sub, marginTop: 10, lineHeight: 18 },
  section: { fontSize: 13, fontWeight: '700', color: colors.sub, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginTop: 4 },
  preview: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 6, marginBottom: 10 },
  pCell: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12, gap: 3 },
  pCellOn: { backgroundColor: tc('#ECEAFE') },
  pLabel: { fontSize: 10, fontWeight: '700', color: colors.sub },
  pPlus: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  pPlusText: { color: textOn(colors.brand), fontSize: 24, fontWeight: '500', marginTop: -2 },
  controls: { flexDirection: 'row', gap: 8 },
  ctrl: { flex: 1, height: 40, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  ctrlOff: { opacity: 0.4 },
  ctrlText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  name: { fontSize: 16, fontWeight: '700', color: colors.ink },
  blurb: { fontSize: 13, color: colors.sub, marginTop: 2 },
  star: { fontSize: 24, color: colors.faint, width: 30, textAlign: 'center' },
  inBar: { fontSize: 12, fontWeight: '700', color: colors.brand, backgroundColor: tc('#ECEAFE'), paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  note: { fontSize: 14, fontWeight: '600', color: colors.warnInk, textAlign: 'center', marginTop: 12 },
  reset: { marginTop: 16, alignItems: 'center', paddingVertical: 10 },
  resetText: { fontSize: 14, fontWeight: '700', color: colors.sub },
});
