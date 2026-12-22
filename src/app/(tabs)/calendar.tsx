import { budgetFor } from '../../lib/calc';
import { HScroll } from '../../components/HScroll';
import { GuideButton } from '../../components/GuideButton';
import { useFirstVisitGuide } from '../../lib/tour';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MonthGlance } from '../../components/MonthGlance';
import { MonthSwitcher } from '../../components/MonthSwitcher';
import { TxnRow } from '../../components/TxnRow';
import { Chip, Tap, tap } from '../../components/ui';
import { balanceAccounts, buildMonth, CalDay, CalEvent, CalFilter, dayView, noSpendStreak } from '../../lib/calendar';
import { fromISO, money, monthKey, shiftMonth, toISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { colors, tc } from '../../lib/theme';
import { withPro } from '../../components/ProLock';

/** Sideways swipes belong to the calendar (not the browser's back gesture); up/down still scrolls. */
const SWIPE = Platform.OS === 'web' ? ({ touchAction: 'pan-y', overscrollBehaviorX: 'none' } as any) : null;
const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const GREEN = tc('#16A36A');
const RED = tc('#E5484D');
const BLUE = tc('#0EA5E9');

const FILTERS: { k: CalFilter; label: string }[] = [
  { k: 'all', label: 'All' },
  { k: 'bills', label: '🧾 Bills' },
  { k: 'income', label: '💵 Income' },
  { k: 'spending', label: '🛍 Spending' },
  { k: 'goals', label: '🎯 Goals' },
];

/** $4.5k, $820, $12: short enough for a calendar square. */
function short(n: number) {
  const a = Math.abs(n);
  return a >= 9999.5 ? `${Math.round(a / 1000)}k` : a >= 999.5 ? `${(a / 1000).toFixed(1).replace(/\.0$/, '')}k` : `${Math.round(a)}`;
}
const plus = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
const weekOf = (iso: string) => plus(iso, -fromISO(iso).getDay());
function longDay(iso: string) {
  return fromISO(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}
const shortDay = (iso: string) => fromISO(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const STATUS: Record<CalEvent['status'], { label: string; color: string; bg: string }> = {
  paid: { label: 'Done ✓', color: colors.good, bg: colors.goodBg },
  upcoming: { label: 'Coming up', color: colors.sub, bg: colors.track },
  today: { label: 'Today', color: colors.warnInk, bg: colors.warnBg },
  overdue: { label: 'Waiting', color: colors.bad, bg: colors.badBg },
};

function act(e: CalEvent) {
  if (e.debtKey) return router.push({ pathname: '/transfer', params: { kind: e.debtKind ?? 'loan', to: e.debtKey } });
  if (e.recurringId && e.payable) return router.push({ pathname: '/recurring-confirm', params: { id: e.recurringId, date: e.date } });
  if (e.goalId) return router.push({ pathname: '/goal', params: { id: e.goalId } });
  if (e.recurringId) return router.push({ pathname: '/recurring-edit', params: { id: e.recurringId } });
}

function CalendarTab() {
  useFirstVisitGuide('calendar');
  const insets = useSafeAreaInsets();
  const s = useStore();
  const month = s.month;
  const setMonth = s.setMonth;
  const today = toISO(new Date());
  const accts = useMemo(() => balanceAccounts(s.accounts), [s.accounts]);
  const [acctId, setAcctId] = useState<string | undefined>(() => (accts.find((a) => a.kind === 'checking') ?? accts.find((a) => a.kind === 'debit') ?? accts[0])?.id);
  const [filter, setFilter] = useState<CalFilter>('all');
  const [view, setView] = useState<'month' | 'week'>('month');
  const [sel, setSel] = useState(today);
  const [weekStart, setWeekStart] = useState(weekOf(today));
  const [sheet, setSheet] = useState<string | null>(null);

  const deps = [s.categories, s.accounts, s.worthItems, s.txns, s.transfers, s.recurring, s.goals, today, acctId];
  const cal = useMemo(() => buildMonth(s, month, today, acctId), [...deps, month]);
  // Week view can cross into the next or previous month.
  const weekEnd = plus(weekStart, 6);
  const otherMonth = view === 'week' ? [weekStart.slice(0, 7), weekEnd.slice(0, 7)].find((m) => m !== month) : undefined;
  const cal2 = useMemo(() => (otherMonth ? buildMonth(s, otherMonth, today, acctId) : undefined), [...deps, otherMonth]);
  const dayAt = (iso: string): CalDay | undefined => (iso.startsWith(month) ? cal : cal2)?.days.find((d) => d.date === iso);
  // Everyday spending (the "Spending" categories) and its budget; bills have their own bar.
  const spendBudget = useMemo(() => s.categories.filter((c) => c.type === 'variable').reduce((a, c) => a + (budgetFor(c, month) || 0), 0), [s.categories, month]);
  const streak = useMemo(() => noSpendStreak(s, today), [s.categories, s.txns, today]);

  // Switching months: pick today if it's in view, else the 1st.
  useEffect(() => {
    if (!sel.startsWith(month)) setSel(today.startsWith(month) ? today : `${month}-01`);
  }, [month]);
  const day = cal.days.find((d) => d.date === sel) ?? cal.days[0];
  const dv = dayView(day, filter, s);
  const acct = accts.find((a) => a.id === acctId);

  const [y, m] = month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const cells: (CalDay | null)[] = [...Array(lead).fill(null), ...cal.days];
  while (cells.length % 7) cells.push(null);
  const views = useMemo(() => new Map(cal.days.map((d) => [d.date, dayView(d, filter, s)])), [cal, filter, s.categories, s.recurring]);
  const maxOut = Math.max(1, ...[...views.values()].map((v) => v.outAmt));
  const noSpendDays = cal.days.filter((d) => d.date <= today && d.fun <= 0.005).length;

  function go(dir: 1 | -1) {
    tap('light');
    if (view === 'month') return setMonth(shiftMonth(month, dir));
    const ws = plus(weekStart, dir * 7);
    setWeekStart(ws);
    const mid = plus(ws, 3).slice(0, 7);
    if (mid !== month) setMonth(mid);
  }
  // Swipe left/right on the calendar to move a month (or a week).
  const goRef = useRef(go);
  goRef.current = go;
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (g.dx < -50) goRef.current(1);
        else if (g.dx > 50) goRef.current(-1);
      },
    }),
  ).current;

  function switchView(v: 'month' | 'week') {
    setView(v);
    if (v === 'week') setWeekStart(weekOf(sel));
  }


  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 50 }} showsVerticalScrollIndicator={false}>
      <LinearGradient colors={[colors.heroA, colors.heroB, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={styles.h1}>Calendar</Text>
          <GuideButton id="calendar" light />
        </View>
        <View style={{ marginTop: 12 }}>
          {view === 'month' ? (
            <MonthSwitcher light />
          ) : (
            <View style={styles.weekNav}>
              <Tap onPress={() => go(-1)} style={styles.navBtn} hitSlop={8} accessibilityLabel="Previous week">
                <Text style={styles.navArrow}>‹</Text>
              </Tap>
              <Tap onPress={() => (setWeekStart(weekOf(today)), setMonth(monthKey(new Date())))} style={{ alignItems: 'center' }}>
                <Text style={styles.navLabel}>
                  {shortDay(weekStart)} – {shortDay(weekEnd)}
                </Text>
                {weekStart !== weekOf(today) ? <Text style={styles.navSub}>Tap for this week</Text> : null}
              </Tap>
              <Tap onPress={() => go(1)} style={styles.navBtn} hitSlop={8} accessibilityLabel="Next week">
                <Text style={styles.navArrow}>›</Text>
              </Tap>
            </View>
          )}
        </View>
      </LinearGradient>

      {/* This month at a glance */}
      <View nativeID="g-cal-glance">
      <MonthGlance
        label={month === today.slice(0, 7) ? 'This month at a glance' : month < today ? 'That month at a glance' : 'Coming up that month'}
        billsTotal={cal.billsTotal}
        billsLeft={cal.billsLeft}
        incomeIn={cal.incomeReceived}
        incomeExpected={cal.incomeExpected}
        spent={Math.round(cal.days.reduce((a, d) => a + d.fun, 0) * 100) / 100}
        budget={spendBudget}
        monthPct={month === today.slice(0, 7) ? Number(today.slice(8)) / cal.days.length : undefined}
      />
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        {acct && cal.lowest ? (
          <Tap onPress={() => accts.length > 1 && setAcctId(accts[(accts.findIndex((a) => a.id === acctId) + 1) % accts.length].id)} nativeID="g-cal-balance" style={styles.balLine}>
            <Text style={styles.balText} numberOfLines={2}>
              🏦 {acct.name}: <Text style={{ fontWeight: '800', color: colors.ink }}>{money(cal.days.find((d) => d.date === today)?.balance ?? 0)}</Text> now · lowest{' '}
              <Text style={{ fontWeight: '800', color: cal.lowest.balance < 0 ? colors.bad : colors.ink }}>{money(cal.lowest.balance)}</Text> on {shortDay(cal.lowest.date)}
              {accts.length > 1 ? <Text style={{ color: colors.brand }}> · switch</Text> : null}
            </Text>
          </Tap>
        ) : null}

        {/* No-spend streak */}
        {month <= today.slice(0, 7) ? (
          <View nativeID="g-cal-streak" style={styles.streak}>
            <Text style={{ fontSize: 26 }}>🌱</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.streakTitle}>{month === today.slice(0, 7) ? (streak > 0 ? `${streak}-day no-spend streak` : 'No-spend streak: start one today') : `${noSpendDays} no-spend days`}</Text>
              <Text style={styles.streakSub}>
                {month === today.slice(0, 7) ? `${noSpendDays} no-spend day${noSpendDays === 1 ? '' : 's'} this month · ` : ''}Bills don’t count, only everyday spending
              </Text>
            </View>
          </View>
        ) : null}

        {/* View + filters */}
        <View nativeID="g-cal-toggle" style={styles.toggle}>
          {(['month', 'week'] as const).map((v) => (
            <Tap key={v} onPress={() => switchView(v)} style={[styles.toggleBtn, view === v && styles.toggleOn]}>
              <Text style={[styles.toggleText, view === v && { color: colors.ink }]}>{v === 'month' ? 'Month' : 'Week'}</Text>
            </Tap>
          ))}
        </View>
        <HScroll nativeID="g-cal-filters" contentContainerStyle={{ gap: 8, paddingVertical: 2 }} style={{ marginTop: 10 }}>
          {FILTERS.map((f) => (
            <Chip key={f.k} label={f.label} active={filter === f.k} onPress={() => setFilter(f.k)} />
          ))}
        </HScroll>

        {view === 'month' ? (
          <>
            {/* The month */}
            <View nativeID="g-cal-grid" style={[styles.card, SWIPE]} {...pan.panHandlers}>
              <View style={styles.weekRow}>
                {WEEK.map((w, i) => (
                  <Text key={i} style={styles.weekday}>
                    {w}
                  </Text>
                ))}
              </View>
              {Array.from({ length: cells.length / 7 }, (_, r) => (
                <View key={r} style={styles.weekRow}>
                  {cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                    if (!d) return <View key={i} style={styles.cell} />;
                    const v = views.get(d.date)!;
                    const isSel = d.date === sel;
                    const isToday = d.date === today;
                    const future = d.date > today;
                    const heat = filter !== 'income' && v.outAmt > 0 && !future ? 0.06 + 0.22 * (v.outAmt / maxOut) : 0;
                    const noSpend = d.date <= today && d.fun <= 0.005 && (filter === 'all' || filter === 'spending');
                    const goalDay = v.events.some((e) => e.kind === 'goalDate');
                    const waiting = v.events.some((e) => e.status === 'overdue' || e.status === 'today');
                    return (
                      <Tap
                        key={i}
                        haptic={false}
                        onPress={() => setSel(d.date)}
                        style={[styles.cell, heat > 0 && !isSel && { backgroundColor: `rgba(229,72,77,${heat.toFixed(2)})` }, isToday && styles.today, isSel && { backgroundColor: colors.brand }]}
                        accessibilityLabel={`${longDay(d.date)}${v.inAmt ? `, in ${money(v.inAmt)}` : ''}${v.outAmt ? `, out ${money(v.outAmt)}` : ''}`}
                      >
                        <View style={styles.cellTop}>
                          <Text style={[styles.dayNum, isSel && { color: '#fff' }, isToday && !isSel && { color: colors.brand }]}>{Number(d.date.slice(8))}</Text>
                          {waiting ? <View style={[styles.flag, isSel && { backgroundColor: '#fff' }]} /> : goalDay ? <Text style={{ fontSize: 8 }}>🎯</Text> : noSpend && !v.outAmt ? <Text style={{ fontSize: 8 }}>🌱</Text> : null}
                        </View>
                        {v.inAmt > 0 ? (
                          <Text style={[styles.amt, { color: isSel ? '#fff' : GREEN }, future && !isSel && { opacity: 0.6 }]} numberOfLines={1}>
                            +{short(v.inAmt)}
                          </Text>
                        ) : null}
                        {v.outAmt > 0 ? (
                          <Text style={[styles.amt, { color: isSel ? '#fff' : filter === 'goals' ? BLUE : RED }, future && !isSel && { opacity: 0.6 }]} numberOfLines={1}>
                            −{short(v.outAmt)}
                          </Text>
                        ) : null}
                      </Tap>
                    );
                  })}
                </View>
              ))}
              <View style={styles.legend}>
                <Text style={[styles.legendText, { color: GREEN }]}>+ money in</Text>
                <Text style={[styles.legendText, { color: RED }]}>− money out</Text>
                <Text style={styles.legendText}>faded = coming up</Text>
                <Text style={styles.legendText}>🌱 no-spend</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={styles.flag} />
                  <Text style={styles.legendText}>needs you</Text>
                </View>
              </View>
              <Text style={styles.swipe}>Swipe to change months</Text>
            </View>

            {/* The chosen day */}
            <View nativeID="g-cal-day">
              <DayPanel day={day} dv={dv} today={today} acctName={acct?.name} />
            </View>
          </>
        ) : (
          <View nativeID="g-cal-week" style={SWIPE} {...pan.panHandlers}>
            {(() => {
              const wk = Array.from({ length: 7 }, (_, k) => plus(weekStart, k))
                .map((iso) => dayAt(iso))
                .filter((d): d is CalDay => !!d)
                .map((d) => ({ d, v: dayView(d, filter, s) }));
              const tin = wk.reduce((a, x) => a + x.v.inAmt, 0);
              const tout = wk.reduce((a, x) => a + x.v.outAmt, 0);
              return (
                <View style={[styles.card, { paddingVertical: 4, paddingHorizontal: 10 }]}>
                  <View style={styles.wkSum}>
                    <Text style={styles.wkSumLabel}>This week</Text>
                    {tin > 0 ? <Text style={[styles.wkSumAmt, { color: GREEN }]}>+{money(tin)}</Text> : null}
                    <Text style={[styles.wkSumAmt, { color: filter === 'goals' ? BLUE : RED }]}>−{money(tout)}</Text>
                  </View>
                  {wk.map(({ d, v }) => {
                    const iso = d.date;
                    const isToday = iso === today;
                    const icons = [
                      v.events.some((e) => e.kind === 'bill' || e.kind === 'debt') ? '🧾' : '',
                      v.events.some((e) => e.kind === 'income') ? '💵' : '',
                      v.events.some((e) => e.kind === 'goal' || e.kind === 'goalDate') ? '🎯' : '',
                      iso <= today && d.fun <= 0.005 && (filter === 'all' || filter === 'spending') ? '🌱' : '',
                    ].join('');
                    const waiting = v.events.some((e) => e.status === 'overdue' || e.status === 'today');
                    return (
                      <Tap key={iso} onPress={() => setSheet(iso)} style={[styles.wkRow, styles.divider]} accessibilityLabel={`${longDay(iso)}${v.inAmt ? `, in ${money(v.inAmt)}` : ''}${v.outAmt ? `, out ${money(v.outAmt)}` : ''}`}>
                        <View style={[styles.wkDate, isToday && { backgroundColor: colors.brand }]}>
                          <Text style={[styles.wkDow, isToday && { color: '#fff' }]}>{fromISO(iso).toLocaleDateString('en-US', { weekday: 'short' })}</Text>
                          <Text style={[styles.wkNum, isToday && { color: '#fff' }]}>{Number(iso.slice(8))}</Text>
                        </View>
                        <Text style={styles.wkIcons}>
                          {icons}
                          {waiting ? ' ●' : ''}
                        </Text>
                        <View style={{ alignItems: 'flex-end' }}>
                          {v.inAmt > 0 ? <Text style={[styles.wkAmt, { color: GREEN }, iso > today && { opacity: 0.6 }]}>+{money(v.inAmt)}</Text> : null}
                          {v.outAmt > 0 ? <Text style={[styles.wkAmt, { color: filter === 'goals' ? BLUE : RED }, iso > today && { opacity: 0.6 }]}>−{money(v.outAmt)}</Text> : null}
                          {!v.inAmt && !v.outAmt ? <Text style={styles.wkQuiet}>—</Text> : null}
                        </View>
                        <Text style={styles.chev}>›</Text>
                      </Tap>
                    );
                  })}
                </View>
              );
            })()}
            <Text style={[styles.swipe, { marginTop: 8 }]}>Tap a day for details · swipe to change weeks</Text>
          </View>
        )}
      </View>
      <DaySheet iso={sheet} onClose={() => setSheet(null)} day={sheet ? dayAt(sheet) : undefined} filter={filter} today={today} acctName={acct?.name} />
    </ScrollView>
  );
}

/** A day's details in a sheet that slides up over the week (tap outside, ✕ or swipe down to close). */
function DaySheet({ iso, day, onClose, filter, today, acctName }: { iso: string | null; day?: CalDay; onClose: () => void; filter: CalFilter; today: string; acctName?: string }) {
  const s = useStore();
  const insets = useSafeAreaInsets();
  const drag = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 70) onCloseRef.current();
      },
    }),
  ).current;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  return (
    <Modal visible={!!iso && !!day} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
      {day ? (
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View {...drag.panHandlers} style={styles.sheetTop}>
            <View style={{ width: 34 }} />
            <View style={styles.grab} />
            <Tap onPress={onClose} style={styles.sheetX} accessibilityLabel="Close day details">
              <Text style={styles.sheetXText}>✕</Text>
            </Tap>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 10, marginTop: -16 }}>
            <DayPanel day={day} dv={dayView(day, filter, s)} today={today} acctName={acctName} onNavigate={onClose} />
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

function EventRow({ e, compact, onBefore }: { e: CalEvent; compact?: boolean; onBefore?: () => void }) {
  const go = () => (onBefore?.(), act(e));
  const st = STATUS[e.status];
  const btn = e.payable && e.status !== 'paid' ? (e.kind === 'income' ? 'Got it' : e.kind === 'goal' ? 'Add now' : 'Pay') : undefined;
  const sub =
    e.kind === 'goalDate'
      ? `Target ${money(e.amount)}`
      : e.kind === 'debt'
        ? e.status === 'paid'
          ? `Paid ${money(e.amount, { cents: true })}`
          : `Minimum ${money(e.amount, { cents: true })}`
        : `${e.kind === 'income' ? '+' : ''}${money(e.amount, { cents: true })}${e.auto ? ' · ⚡ logs itself' : e.status !== 'paid' && e.recurringId ? ' · ✋ needs your OK' : ''}`;
  return (
    <Tap onPress={go} style={[styles.evRow, compact && { paddingVertical: 8 }]}>
      <Text style={{ fontSize: compact ? 18 : 22, width: compact ? 28 : 34 }}>{e.emoji}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.evTitle} numberOfLines={1}>
          {e.kind === 'goal' ? `Into ${e.title}` : e.title}
        </Text>
        <Text style={styles.evSub}>{sub}</Text>
      </View>
      {btn ? (
        <Tap onPress={go} style={[styles.payBtn, e.kind === 'income' && { backgroundColor: colors.good }]}>
          <Text style={styles.payText}>{btn}</Text>
        </Tap>
      ) : (
        <Text style={[styles.pill, { color: st.color, backgroundColor: st.bg }]}>{e.kind === 'goalDate' ? '🎯 Goal' : st.label}</Text>
      )}
    </Tap>
  );
}

function DayPanel({ day, dv, today, acctName, onNavigate }: { day: CalDay; dv: ReturnType<typeof dayView>; today: string; acctName?: string; onNavigate?: () => void }) {
  const s = useStore();
  return (
    <>
      <View style={styles.dayHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dayTitle}>{day.date === today ? `Today · ${longDay(day.date).split(', ')[1]}` : longDay(day.date)}</Text>
          <Text style={styles.daySub}>
            {[dv.inAmt ? `In ${money(dv.inAmt, { cents: true })}` : '', dv.outAmt ? `Out ${money(dv.outAmt, { cents: true })}` : '', day.balance !== undefined && acctName ? `${acctName} ${money(day.balance)}` : '']
              .filter(Boolean)
              .join(' · ') || (day.date <= today ? '🌱 No spending' : 'Nothing planned')}
          </Text>
        </View>
        <Tap onPress={() => (onNavigate?.(), router.push({ pathname: '/add', params: { date: day.date } }))} style={styles.addBtn} accessibilityLabel="Add a transaction on this day">
          <Text style={styles.addText}>＋ Add</Text>
        </Tap>
      </View>
      {dv.events.length > 0 ? (
        <View style={[styles.card, { paddingVertical: 4 }]}>
          {dv.events.map((e, i) => (
            <View key={e.key} style={i > 0 ? styles.divider : undefined}>
              <EventRow e={e} onBefore={onNavigate} />
            </View>
          ))}
        </View>
      ) : null}
      {dv.txns.length > 0 ? (
        <>
          <Text style={styles.section}>Transactions</Text>
          <View style={[styles.card, { paddingVertical: 2 }]}>
            {dv.txns.map((t) => (
              <TxnRow key={t.id} t={t} cat={s.categories.find((c) => c.id === t.categoryId)} acct={s.accounts.find((a) => a.id === t.accountId)} />
            ))}
          </View>
        </>
      ) : dv.events.length === 0 ? (
        <View style={[styles.card, { alignItems: 'center', paddingVertical: 22 }]}>
          <Text style={{ fontSize: 30 }}>🗓️</Text>
          <Text style={styles.empty}>Nothing here on this day.</Text>
          <Text style={styles.emptySub}>Tap ＋ Add to log something for {longDay(day.date)}.</Text>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 46, borderBottomLeftRadius: 30, borderBottomRightRadius: 30 },
  h1: { fontSize: 32, fontWeight: '800', color: '#fff', letterSpacing: -1 },
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  navArrow: { fontSize: 22, fontWeight: '600', color: '#fff', marginTop: -2 },
  navLabel: { fontSize: 15, fontWeight: '700', color: '#fff' },
  navSub: { fontSize: 11, fontWeight: '600', color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  tiles: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginTop: -30 },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: 18, padding: 12, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  tileLabel: { fontSize: 12, fontWeight: '700', color: colors.sub },
  tileBig: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: 4, letterSpacing: -0.4 },
  tileSub: { fontSize: 11, color: colors.sub, marginTop: 2 },
  balLine: { marginTop: 12, paddingHorizontal: 6 },
  balText: { fontSize: 13, color: colors.sub, lineHeight: 18 },
  balRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 },
  balLabel: { fontSize: 13, fontWeight: '700', color: colors.sub, marginRight: 2 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.goodBg, borderRadius: 18, padding: 12, marginTop: 14 },
  streakTitle: { fontSize: 15, fontWeight: '800', color: colors.good },
  streakSub: { fontSize: 12, color: colors.sub, marginTop: 2 },
  toggle: { flexDirection: 'row', backgroundColor: colors.track, borderRadius: 14, padding: 3, marginTop: 16 },
  toggleBtn: { flex: 1, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  toggleOn: { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  toggleText: { fontSize: 14, fontWeight: '700', color: colors.sub },
  card: { backgroundColor: colors.card, borderRadius: 22, padding: 8, marginTop: 12 },
  weekRow: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.faint, paddingVertical: 6 },
  cell: { flex: 1, height: 64, margin: 1.5, borderRadius: 11, paddingTop: 5, paddingHorizontal: 3, alignItems: 'center' },
  cellTop: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 17 },
  today: { borderWidth: 2, borderColor: colors.brand },
  dayNum: { fontSize: 13, fontWeight: '700', color: colors.ink },
  flag: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warn },
  amt: { fontSize: 10.5, fontWeight: '800', marginTop: 2, letterSpacing: -0.3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 10, paddingBottom: 2 },
  legendText: { fontSize: 11, color: colors.sub, fontWeight: '600' },
  swipe: { fontSize: 11, color: colors.faint, textAlign: 'center', paddingVertical: 4 },
  dayHead: { flexDirection: 'row', alignItems: 'center', marginTop: 22, gap: 10 },
  dayTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  daySub: { fontSize: 13, color: colors.sub, marginTop: 3 },
  addBtn: { paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  addText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  evRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  evTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  evSub: { fontSize: 13, color: colors.sub, marginTop: 2 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: 'hidden' },
  payBtn: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  payText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  section: { fontSize: 17, fontWeight: '700', color: colors.ink, marginTop: 20, marginLeft: 4 },
  empty: { fontSize: 15, fontWeight: '700', color: colors.ink, marginTop: 6 },
  emptySub: { fontSize: 13, color: colors.sub, marginTop: 4, textAlign: 'center' },
  wkDate: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
  wkDow: { fontSize: 11, fontWeight: '700', color: colors.sub },
  wkNum: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: -1 },
  wkAmt: { fontSize: 15, fontWeight: '800' },
  wkQuiet: { fontSize: 14, color: colors.sub, fontWeight: '600' },
  wkBal: { fontSize: 12, color: colors.sub, marginTop: 2 },
  wkAdd: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center' },
  wkAddText: { fontSize: 18, fontWeight: '700', color: colors.brand },
  wkSum: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 4 },
  wkSumLabel: { flex: 1, fontSize: 14, fontWeight: '800', color: colors.ink },
  wkSumAmt: { fontSize: 14, fontWeight: '800' },
  wkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, paddingHorizontal: 2 },
  wkIcons: { flex: 1, fontSize: 15, color: colors.warnInk },
  chev: { fontSize: 22, color: colors.faint, fontWeight: '600', marginLeft: -4 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '82%', backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  grab: { width: 40, alignSelf: 'flex-start', marginTop: 2, height: 5, borderRadius: 3, backgroundColor: colors.line },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 10 },
  sheetX: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  sheetXText: { fontSize: 14, fontWeight: '800', color: colors.sub },
  more: { fontSize: 13, fontWeight: '700', color: colors.brand, paddingTop: 6, paddingLeft: 4 },
});

export default withPro(CalendarTab, 'calendar');
