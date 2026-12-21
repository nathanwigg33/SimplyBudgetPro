import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { fromISO, toISO } from '../lib/format';
import { colors } from '../lib/theme';
import { Tap } from './ui';

const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
const pretty = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * A field that opens a pop-up to pick a day of the month (1–30 or "Last day", stored as 31).
 * `max` 28 for things that must happen every month on a real date; `optional` adds "Not set".
 */
export function DayField({
  label,
  day,
  onChange,
  max = 31,
  optional,
  hint,
}: {
  label: string;
  day: number | undefined;
  onChange: (d: number | undefined) => void;
  max?: 28 | 31;
  optional?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = day === undefined ? (optional ? 'Not set' : 'Pick a day') : day === 31 && max === 31 ? 'Last day' : `The ${ord(day)}`;
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.label}>{label}</Text>
      <Tap onPress={() => setOpen(true)} style={styles.field} accessibilityLabel={`${label}: ${shown}`}>
        <Text style={[styles.fieldText, day === undefined && { color: colors.faint }]}>{shown}</Text>
        <CalIcon />
      </Tap>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <Text style={styles.sub}>{hint ?? 'Which day of the month?'}</Text>
        <View style={styles.grid}>
          {Array.from({ length: max === 28 ? 28 : 30 }, (_, i) => i + 1).map((d) => (
            <Tap key={d} onPress={() => (onChange(d), setOpen(false))} style={styles.cell}>
              <View style={[styles.dot, d === day && styles.dotOn]}>
                <Text style={[styles.num, d === day && styles.numOn]}>{d}</Text>
              </View>
            </Tap>
          ))}
        </View>
        {max === 31 ? (
          <Tap onPress={() => (onChange(31), setOpen(false))} style={[styles.last, day === 31 && { backgroundColor: colors.brand }]}>
            <Text style={[styles.lastText, day === 31 && { color: '#fff' }]}>Last day of the month</Text>
          </Tap>
        ) : null}
        {optional && day !== undefined ? (
          <Tap onPress={() => (onChange(undefined), setOpen(false))} style={styles.last}>
            <Text style={[styles.lastText, { color: colors.sub }]}>Clear</Text>
          </Tap>
        ) : null}
      </Sheet>
    </View>
  );
}

/** A field that opens a month calendar to pick a date, from `min` on. */
export function DateField({ label, value, onChange, min }: { label: string; value: string; onChange: (iso: string) => void; min?: string }) {
  const [open, setOpen] = useState(false);
  const today = toISO(new Date());
  const [month, setMonth] = useState(() => value.slice(0, 7));
  const first = fromISO(`${month}-01`);
  const lead = first.getDay();
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const shift = (n: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + n, 1);
    setMonth(toISO(d).slice(0, 7));
  };
  const canBack = !min || month > min.slice(0, 7);
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.label}>{label}</Text>
      <Tap onPress={() => (setMonth(value.slice(0, 7)), setOpen(true))} style={styles.field} accessibilityLabel={`${label}: ${pretty(value)}`}>
        <Text style={styles.fieldText}>{value === today ? 'Today' : pretty(value)}</Text>
        <CalIcon />
      </Tap>
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={styles.monthRow}>
          <Tap onPress={() => canBack && shift(-1)} style={[styles.navBtn, !canBack && { opacity: 0.3 }]} accessibilityLabel="Previous month">
            <Text style={styles.nav}>‹</Text>
          </Tap>
          <Text style={styles.monthText}>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
          <Tap onPress={() => shift(1)} style={styles.navBtn} accessibilityLabel="Next month">
            <Text style={styles.nav}>›</Text>
          </Tap>
        </View>
        <View style={styles.grid}>
          {WEEK.map((w, i) => (
            <View key={i} style={styles.cell}>
              <Text style={styles.week}>{w}</Text>
            </View>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <View key={`b${i}`} style={styles.cell} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
            const off = !!min && iso < min;
            const on = iso === value;
            return (
              <Tap key={iso} onPress={() => !off && (onChange(iso), setOpen(false))} style={styles.cell} disabled={off}>
                <View style={[styles.dot, on && styles.dotOn, iso === today && !on && styles.dotToday]}>
                  <Text style={[styles.num, on && styles.numOn, off && { color: colors.faint, opacity: 0.5 }]}>{i + 1}</Text>
                </View>
              </Tap>
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={styles.card} onPress={() => {}}>
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Tap onPress={onClose} style={styles.x} accessibilityLabel="Close">
              <Text style={styles.xText}>✕</Text>
            </Tap>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function CalIcon() {
  return <Text style={{ fontSize: 16 }}>📅</Text>;
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', color: colors.sub, marginBottom: 5 },
  field: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.bg, borderRadius: 12, height: 46, paddingHorizontal: 14 },
  fieldText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,10,30,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 360, backgroundColor: colors.card, borderRadius: 24, padding: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontSize: 17, fontWeight: '800', color: colors.ink },
  x: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  xText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  sub: { fontSize: 13.5, color: colors.sub, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dotOn: { backgroundColor: colors.brand },
  dotToday: { borderWidth: 1.5, borderColor: colors.brand },
  num: { fontSize: 15, fontWeight: '600', color: colors.ink },
  numOn: { color: '#fff', fontWeight: '800' },
  week: { fontSize: 12, fontWeight: '700', color: colors.faint },
  last: { marginTop: 8, height: 44, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  lastText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 6 },
  monthText: { fontSize: 16, fontWeight: '800', color: colors.ink },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  nav: { fontSize: 22, fontWeight: '700', color: colors.brand, marginTop: -2 },
});
