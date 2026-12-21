import { router, usePathname } from 'expo-router';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { APP_NAME } from '../lib/brand';
import { GUIDES, Step } from '../lib/guides';
import { useShowInstallCard } from '../lib/install';
import { useStore } from '../lib/store';
import { endTour, startTour, useTour } from '../lib/tour';
import { colors } from '../lib/theme';
import { Tap } from './ui';

type Box = { x: number; y: number; w: number; h: number };

function el(ids?: string[]) {
  if (!ids || typeof document === 'undefined') return null;
  for (const id of ids) {
    const e = document.getElementById(id);
    if (!e) continue;
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return e;
  }
  return null;
}
const present = (s: Step) => !s.targets || !!el(s.targets);

/**
 * Dims the app and walks through one guide (the Home tour or a screen's guide), spotlighting the
 * real parts of the screen one at a time. Steps whose part isn't on screen right now are skipped.
 */
export function Tour() {
  const { open, step, pending } = useTour();
  const name = useStore((s) => s.name);
  const pathname = usePathname();
  const install = useShowInstallCard();
  const { width, height } = useWindowDimensions();
  const [measured, setMeasured] = useState<{ step: number; box: Box | null | undefined }>({ step: -1, box: undefined });
  const box = measured.step === step ? measured.box : undefined;
  const [bh, setBh] = useState(220); // the bubble's real height, measured
  const list: Step[] = open ? GUIDES[open](name) : [];

  // The Home tour starts once Home is showing after the first setup.
  useEffect(() => {
    if (!pending || open || pathname !== '/') return;
    const t = setTimeout(startTour, 900);
    return () => clearTimeout(t);
  }, [pending, open, pathname]);

  // Bring this step's part into view, then keep following it if the page shifts.
  useLayoutEffect(() => {
    if (!open) return;
    const s = list[step];
    const e = el(s?.targets);
    if (e) {
      const r = e.getBoundingClientRect();
      if (r.top < 60 || r.bottom > window.innerHeight - 60) e.scrollIntoView({ block: r.height > window.innerHeight * 0.6 ? 'start' : 'center' });
    }
    const setBox = (b: Box | null | undefined) => setMeasured({ step, box: b });
    const measure = () => {
      if (!s?.targets) return setBox(undefined);
      const x = el(s.targets);
      if (!x) return setBox(null);
      const r = x.getBoundingClientRect();
      // Only the part that's on screen.
      const top = Math.max(r.top, 8);
      const bottom = Math.min(r.bottom, window.innerHeight - 8);
      setBox({ x: r.left, y: top, w: r.width, h: Math.max(0, bottom - top) });
    };
    measure();
    const t = setInterval(measure, 350);
    return () => clearInterval(t);
  }, [open, step, width, height]);

  useEffect(() => {
    // Only skip once this step itself was measured and its part isn't there.
    if (open && measured.step === step && measured.box === null && list[step]?.targets) go(1);
  }, [open, measured, step]);

  function go(d: number) {
    let n = step + d;
    while (n >= 0 && n < list.length && !present(list[n])) n += d;
    if (n < 0) n = 0;
    if (n >= list.length) return endTour();
    useTour.setState({ step: n });
  }

  if (Platform.OS !== 'web' || !open) return null;
  const s = list[step];
  if (!s || box === null || (s.targets && measured.step !== step)) return null;
  const last = list.slice(step + 1).every((x) => !present(x));
  const shown = list.filter((x) => x.targets && present(x));
  const pos = shown.indexOf(s);

  // Bubble below the part if there's room, else above, else over its bottom edge; beside the sidebar on a computer.
  const pad = 8;
  const bw = Math.min(360, width - 32);
  let bubble: any = styles.center;
  if (box) {
    const left = Math.max(16, Math.min(box.x + box.w / 2 - bw / 2, width - bw - 16));
    const gap = pad + 14;
    if (box.y + box.h + gap + bh < height - 8) bubble = { top: box.y + box.h + gap, left };
    else if (box.y - gap - bh > 8) bubble = { top: box.y - gap - bh, left };
    else bubble = { top: Math.max(8, height - bh - 16), left }; // no room either side: keep it on screen
    if (width >= 900 && box.x + box.w < 320) bubble = { top: Math.max(16, Math.min(box.y - 10, height - bh - 16)), left: box.x + box.w + pad + 18 };
  }

  const homeEnd = open === 'home' && last;
  return (
    <View style={styles.layer as any} pointerEvents="box-none">
      {box ? (
        <>
          {/* Catches taps so the app underneath can't be used mid-guide. */}
          <View style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[styles.hole as any, { left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,10,30,0.62)' }]} />
      )}
      <View style={[styles.bubble, { width: bw }, bubble]} onLayout={(e) => setBh(Math.round(e.nativeEvent.layout.height))}>
        {pos >= 0 ? <Text style={styles.count}>{`${pos + 1} of ${shown.length}`}</Text> : null}
        <Text style={styles.title}>{s.title}</Text>
        <Text style={styles.body}>{s.body}</Text>
        {s.input ? (
          <View style={styles.input}>
            <Text style={styles.inputLabel}>✏️ What to enter</Text>
            <Text style={styles.inputText}>{s.input}</Text>
          </View>
        ) : null}
        {homeEnd && install ? (
          <Tap onPress={() => (endTour(), router.push('/install'))} style={styles.secondary}>
            <Text style={styles.secondaryText}>📲 Add {APP_NAME} to my Home Screen</Text>
          </Tap>
        ) : null}
        <View style={styles.row}>
          {homeEnd ? (
            <Tap onPress={() => (endTour(), router.push('/add'))} style={styles.ghost}>
              <Text style={styles.ghostText}>Add a purchase</Text>
            </Tap>
          ) : last ? (
            <View />
          ) : (
            <Tap onPress={endTour} style={styles.ghost} accessibilityLabel="Skip the guide">
              <Text style={styles.ghostText}>Skip</Text>
            </Tap>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {list.slice(0, step).some(present) ? (
              <Tap onPress={() => go(-1)} style={styles.ghost}>
                <Text style={styles.ghostText}>Back</Text>
              </Tap>
            ) : null}
            <Tap onPress={() => (last ? endTour() : go(1))} style={styles.next}>
              <Text style={styles.nextText}>{step === 0 && !s.targets && !last ? 'Show me' : last ? 'Done' : 'Next'}</Text>
            </Tap>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000 } as any,
  hole: { position: 'absolute', borderRadius: 16, boxShadow: '0 0 0 9999px rgba(10,10,30,0.62)', borderWidth: 2, borderColor: '#fff' },
  center: { position: 'absolute', alignSelf: 'center', top: '28%' } as any,
  bubble: { position: 'absolute', backgroundColor: colors.card, borderRadius: 20, padding: 18, boxShadow: '0px 16px 40px rgba(10,10,40,0.35)' } as any,
  count: { fontSize: 12, fontWeight: '700', color: colors.brand, marginBottom: 2 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14.5, color: colors.sub, lineHeight: 20, marginTop: 6 },
  input: { backgroundColor: colors.bg, borderRadius: 12, padding: 10, marginTop: 10 },
  inputLabel: { fontSize: 12, fontWeight: '800', color: colors.brand },
  inputText: { fontSize: 13.5, color: colors.ink, lineHeight: 19, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  ghost: { height: 40, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14.5, fontWeight: '700', color: colors.sub },
  next: { height: 40, paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  secondary: { marginTop: 14, height: 44, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
});
