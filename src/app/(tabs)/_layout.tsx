import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
import React from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { DESTINATIONS, MAX_FAVORITES, splitBar } from '../../lib/nav';
import { useIsPro, useReadOnly } from '../../lib/plan';
import { SIDEBAR, useWide } from '../../lib/layout';
import { APP_NAME } from '../../lib/brand';
import { Tour } from '../../components/Tour';
import { ProTag } from '../../components/ProLock';
import { useStore } from '../../lib/store';
import { colors, scheme } from '../../lib/theme';

/** The bar: your favorite tabs around the + button, then More (every tab, and where you edit the bar). */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const favorites = useStore((s) => s.navFavorites);
  const routes = state.routes as { key: string; name: string }[];
  const current = routes[state.index]?.name;
  const pro = useIsPro();
  const readOnly = useReadOnly();
  // Pro tabs stay off the bar for Basic (they're in All tabs with a PRO tag).
  const favs = favorites.filter((k) => DESTINATIONS.some((d) => d.key === k && d.tab && (pro || !d.pro))).slice(0, MAX_FAVORITES);
  const item = (k: string) => {
    const d = DESTINATIONS.find((x) => x.key === k)!;
    const r = routes.find((x) => x.name === k);
    const focused = current === k;
    return (
      <Tap key={k} nativeID={`tour-tab-${k}`} style={styles.item} onPress={() => !focused && r && navigateToTab(r.key)} accessibilityLabel={d.label}>
        <Icon name={d.icon} size={24} color={focused ? colors.brand : colors.faint} strokeWidth={focused ? 2.3 : 1.9} />
        <Text style={[styles.label, focused && { color: colors.brand }]} numberOfLines={1}>
          {d.label}
        </Text>
      </Tap>
    );
  };
  const onMore = !favs.includes(current ?? '');
  // Spread evenly around the + (More counts on the right). Fewer tabs just means a simpler bar.
  const { left, right } = splitBar(favs);
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {left.map(item)}
      <Tap nativeID="tour-add" onPress={() => router.push(readOnly ? '/plans' : '/add')} style={styles.plusWrap} accessibilityLabel="Add transaction">
        <LinearGradient colors={[colors.heroA, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.plus}>
          <Text style={styles.plusText}>+</Text>
        </LinearGradient>
      </Tap>
      {right.map(item)}
      <Tap nativeID="tour-more" style={styles.item} onPress={() => router.push('/more')} accessibilityLabel="All tabs">
        <Icon name="more" size={24} color={onMore ? colors.brand : colors.faint} strokeWidth={onMore ? 2.3 : 1.9} />
        <Text style={[styles.label, onMore && { color: colors.brand }]}>More</Text>
      </Tap>
    </View>
  );
}

/** Computer: every tab down the left, with Add transaction on top and Settings at the bottom. */
function Sidebar({ state, navigateToTab }: BottomTabBarProps) {
  const routes = state.routes as { key: string; name: string }[];
  const current = routes[state.index]?.name;
  const pro = useIsPro();
  const readOnly = useReadOnly();
  const go = (d: (typeof DESTINATIONS)[number]) => {
    const r = routes.find((x) => x.name === d.key);
    if (d.tab && r) {
      if (current !== d.key) navigateToTab(r.key);
    } else router.push(d.path as any);
  };
  const row = (d: (typeof DESTINATIONS)[number]) => {
    const on = current === d.key;
    return (
      <Tap key={d.key} nativeID={`tour-tab-${d.key}`} onPress={() => go(d)} style={[styles.sideRow, on && styles.sideOn]} accessibilityLabel={d.title ?? d.label}>
        <Icon name={d.icon} size={20} color={on ? colors.brand : colors.sub} strokeWidth={on ? 2.3 : 1.9} />
        <Text style={[styles.sideText, on && { color: colors.brand }]} numberOfLines={1}>
          {d.title ?? d.label}
        </Text>
        {d.pro && !pro ? <ProTag /> : null}
      </Tap>
    );
  };
  const main = DESTINATIONS.filter((d) => d.key !== 'settings');
  const settings = DESTINATIONS.find((d) => d.key === 'settings')!;
  return (
    <View style={styles.side}>
      <View style={styles.brandRow}>
        <Image source={require('../../../assets/logo.png')} style={styles.brandLogo} />
        <Text style={styles.brandName}>{APP_NAME}</Text>
      </View>
      <Tap nativeID="tour-add" onPress={() => router.push(readOnly ? '/plans' : '/add')} accessibilityLabel="Add transaction">
        <LinearGradient colors={[colors.heroA, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sideAdd}>
          <Text style={styles.sideAddText}>＋ Add transaction</Text>
        </LinearGradient>
      </Tap>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8 }} showsVerticalScrollIndicator={false}>
        {main.map(row)}
      </ScrollView>
      <View style={styles.sideFoot}>{row(settings)}</View>
    </View>
  );
}

/** Screens built for wide windows use up to 1180px; the rest stay at a comfortable reading width. */
const WIDE_READY = new Set(['index', 'activity', 'budget']);

export default function TabsLayout() {
  const onboarded = useStore((s) => s.onboarded);
  const wide = useWide();
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <View style={{ flex: 1 }}>
    <Tabs
      tabBar={(p) => (wide ? <Sidebar {...p} /> : <TabBar {...p} />)}
      screenLayout={
        wide
          ? ({ children, route }: { children: React.ReactNode; route: { name: string } }) => (
              <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center' }}>
                <View style={{ flex: 1, width: '100%', maxWidth: WIDE_READY.has(route.name) ? 1180 : 760 }}>{children}</View>
              </View>
            )
          : undefined
      }
      screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: colors.bg } } as any}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="budget" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="worth" />
      <Tabs.Screen name="debt" />
      <Tabs.Screen name="retirement" />
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="review" />
      <Tabs.Screen name="year" />
      <Tabs.Screen name="settings" />
    </Tabs>
    <Tour />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingTop: 10,
    paddingHorizontal: 8,
    borderTopWidth: Platform.OS === 'web' ? 1 : StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  label: { fontSize: 10.5, fontWeight: '700', color: colors.faint, marginTop: 2 },
  plusWrap: { marginHorizontal: 4, marginTop: -26 },
  plus: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: scheme === 'mono' ? '0px 8px 18px rgba(0, 0, 0, 0.3)' : scheme === 'dark' ? '0px 8px 18px rgba(0, 0, 0, 0.45)' : '0px 8px 18px rgba(91, 76, 240, 0.38)',
  },
  plusText: { color: '#fff', fontSize: 34, fontWeight: '400', marginTop: -3 },
  side: { width: SIDEBAR, backgroundColor: colors.card, borderRightWidth: 1, borderRightColor: colors.line, paddingHorizontal: 14, paddingTop: 22, paddingBottom: 14 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: 18 },
  brandLogo: { width: 38, height: 38, borderRadius: 10 },
  brandName: { fontSize: 19, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 },
  sideAdd: { height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  sideAddText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  sideRow: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 42, paddingHorizontal: 12, borderRadius: 12, marginVertical: 1 },
  sideOn: { backgroundColor: colors.track },
  sideText: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.sub },
  sideFoot: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 8 },
});
