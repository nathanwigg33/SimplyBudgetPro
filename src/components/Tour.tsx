import { router, usePathname } from 'expo-router';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { APP_NAME } from '../lib/brand';
import { useShowInstallCard } from '../lib/install';
import { useStore } from '../lib/store';
import { endTour, startTour, useTour } from '../lib/tour';
import { colors } from '../lib/theme';
import { Tap } from './ui';

type Step = { targets?: string[]; title: string; body: string };

/** Each step points at the first of its targets that's on screen; steps whose targets aren't there are skipped. */
function steps(name: string): Step[] {
  return [
    { title: `Welcome${name ? `, ${name}` : ''}! 👋`, body: `Here’s a 30-second tour of ${APP_NAME} so you know where everything is.` },
    { targets: ['tour-left'], title: 'Left to spend', body: 'How much of this month’s budget you have left. It goes down as you log spending.' },
    { targets: ['tour-perday'], title: 'Safe to spend per day', body: 'What you can spend each day for the rest of the month and still stay on budget.' },
    { targets: ['tour-add'], title: 'Add money in or out', body: 'Tap + whenever you spend something. Switch to “Money in” to log a paycheck or other income.' },
    { targets: ['tour-tab-budget'], title: 'Budget', body: 'Every category with a progress bar, so you can see what’s spent and what’s left.' },
    { targets: ['tour-tab-activity'], title: 'Activity', body: 'Every transaction by day. Search it, filter it, or tap one to change it.' },
    { targets: ['tour-tab-calendar'], title: 'Calendar', body: 'Your bills and paydays on a calendar, with what’s coming up and what’s been paid.' },
    { targets: ['tour-more'], title: 'More', body: 'Activity and every other tab live here: Net worth, Debt, Savings goals, reviews and more. You can choose which tabs show on the bar.' },
    { targets: ['tour-tab-settings', 'tour-settings'], title: 'Settings', body: 'Change your colors, see your plan, back up your budget, turn on reminders, and add the app to your Home Screen.' },
    { title: 'You’re all set! 🎉', body: 'Try it now: log your next purchase as soon as you make it. A couple of minutes a day is all it takes.' },
  ];
}

type Box = { x: number; y: number; w: number; h: number };

function find(ids?: string[]): Box | null | undefined {
  if (!ids) return undefined; // no target: a centered card
  if (typeof document === 'undefined') return null;
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return { x: r.left, y: r.top, w: r.width, h: r.height };
  }
  return null; // wanted a target, none on screen: skip this step
}

/** Dims the app, spotlights one real button at a time and explains it. Web (where the app runs today). */
export function Tour() {
  const { open, step, pending } = useTour();
  const name = useStore((s) => s.name);
  const pathname = usePathname();
  const install = useShowInstallCard();
  const { width, height } = useWindowDimensions();
  const [box, setBox] = useState<Box | null | undefined>(undefined);
  const list = steps(name);

  // Start the queued tour once Home is showing (after setup).
  useEffect(() => {
    if (!pending || open || pathname !== '/') return;
    const t = setTimeout(startTour, 900);
    return () => clearTimeout(t);
  }, [pending, open, pathname]);

  // Find this step's button; keep following it if the page shifts.
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => setBox(find(list[step]?.targets));
    measure();
    const t = setInterval(measure, 400);
    return () => clearInterval(t);
  }, [open, step, width, height]);

  // A step whose button isn't on this screen (e.g. Activity isn't on the phone bar) is skipped.
  useEffect(() => {
    if (open && box === null && list[step]?.targets) go(1);
  }, [open, box, step]);

  if (Platform.OS !== 'web' || !open) return null;
  const s = list[step];
  if (!s || box === null) return null;
  const last = step === list.length - 1;

  function go(d: number) {
    let n = step + d;
    while (n > 0 && n < list.length - 1 && list[n].targets && !find(list[n].targets)) n += d;
    if (n < 0) n = 0;
    if (n >= list.length) return endTour();
    useTour.setState({ step: n });
  }

  // Bubble below the button if there's room, else above; centered when there's no button.
  const pad = 8;
  const bw = Math.min(340, width - 32);
  let bubble: any;
  if (box) {
    const left = Math.max(16, Math.min(box.x + box.w / 2 - bw / 2, width - bw - 16));
    const below = box.y + box.h + pad + 14;
    bubble = box.y + box.h / 2 < height * 0.55 ? { top: below, left } : { bottom: height - box.y + pad + 14, left };
    // Computer sidebar: put the bubble beside the button instead of over the other tabs.
    if (width >= 900 && box.x + box.w < 320) bubble = { top: Math.max(16, Math.min(box.y - 10, height - 260)), left: box.x + box.w + pad + 18 };
  }

  const card = (
    <View style={[styles.bubble, { width: bw }, box ? bubble : styles.center]}>
      <Text style={styles.count}>{step === 0 || last ? ' ' : `${list.slice(1, step + 1).filter((x) => x.targets && find(x.targets)).length} of ${list.filter((x) => x.targets && find(x.targets)).length}`}</Text>
      <Text style={styles.title}>{s.title}</Text>
      <Text style={styles.body}>{s.body}</Text>
      {last && install ? (
        <Tap onPress={() => (endTour(), router.push('/install'))} style={styles.secondary}>
          <Text style={styles.secondaryText}>📲 Add {APP_NAME} to my Home Screen</Text>
        </Tap>
      ) : null}
      <View style={styles.row}>
        {last ? (
          <Tap onPress={() => (endTour(), router.push('/add'))} style={styles.ghost}>
            <Text style={styles.ghostText}>Add a purchase</Text>
          </Tap>
        ) : (
          <Tap onPress={endTour} style={styles.ghost} accessibilityLabel="Skip the tour">
            <Text style={styles.ghostText}>{step === 0 ? 'Skip' : 'Skip tour'}</Text>
          </Tap>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {step > 0 && !last ? (
            <Tap onPress={() => go(-1)} style={styles.ghost}>
              <Text style={styles.ghostText}>Back</Text>
            </Tap>
          ) : null}
          <Tap onPress={() => (last ? endTour() : go(1))} style={styles.next}>
            <Text style={styles.nextText}>{step === 0 ? 'Show me' : last ? 'Done' : 'Next'}</Text>
          </Tap>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.layer as any} pointerEvents="box-none">
      {box ? (
        <>
          {/* Catches taps so the app underneath can't be used mid-tour. */}
          <View style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={[styles.hole as any, { left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,10,30,0.62)' }]} />
      )}
      {card}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000 } as any,
  hole: { position: 'absolute', borderRadius: 16, boxShadow: '0 0 0 9999px rgba(10,10,30,0.62)', borderWidth: 2, borderColor: '#fff' },
  center: { position: 'absolute', alignSelf: 'center', top: '30%' } as any,
  bubble: { position: 'absolute', backgroundColor: colors.card, borderRadius: 20, padding: 18, boxShadow: '0px 16px 40px rgba(10,10,40,0.35)' } as any,
  count: { fontSize: 12, fontWeight: '700', color: colors.brand, marginBottom: 2 },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  body: { fontSize: 14.5, color: colors.sub, lineHeight: 20, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  ghost: { height: 40, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14.5, fontWeight: '700', color: colors.sub },
  next: { height: 40, paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  secondary: { marginTop: 14, height: 44, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
});
