import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { DESTINATIONS, MAX_FAVORITES } from '../../lib/nav';
import { useStore } from '../../lib/store';
import { colors, scheme } from '../../lib/theme';

/** The bar: your favorite tabs around the + button, then More (every tab, and where you edit the bar). */
function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const favorites = useStore((s) => s.navFavorites);
  const routes = state.routes as { key: string; name: string }[];
  const current = routes[state.index]?.name;
  const favs = favorites.filter((k) => DESTINATIONS.some((d) => d.key === k && d.tab)).slice(0, MAX_FAVORITES);
  const item = (k: string) => {
    const d = DESTINATIONS.find((x) => x.key === k)!;
    const r = routes.find((x) => x.name === k);
    const focused = current === k;
    return (
      <Tap key={k} style={styles.item} onPress={() => !focused && r && navigateToTab(r.key)} accessibilityLabel={d.label}>
        <Icon name={d.icon} size={24} color={focused ? colors.brand : colors.faint} strokeWidth={focused ? 2.3 : 1.9} />
        <Text style={[styles.label, focused && { color: colors.brand }]} numberOfLines={1}>
          {d.label}
        </Text>
      </Tap>
    );
  };
  const onMore = !favs.includes(current ?? '');
  // Three spots left of the +, two on the right (plus More). The right side fills first, so an
  // open spot shows up on the left as "Add", keeping the bar balanced.
  const right = favs.slice(Math.max(0, favs.length - 2));
  const left = favs.slice(0, Math.max(0, favs.length - 2));
  const open = Math.max(0, 3 - left.length);
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {left.map(item)}
      {Array.from({ length: open }, (_, i) => (
        <Tap key={`open-${i}`} style={styles.item} onPress={() => router.push({ pathname: '/more', params: { edit: '1' } })} accessibilityLabel="Add a tab to the bar">
          <View style={styles.openSlot}>
            <Text style={styles.openPlus}>＋</Text>
          </View>
          <Text style={styles.label}>Add</Text>
        </Tap>
      ))}
      <Tap onPress={() => router.push('/add')} style={styles.plusWrap} accessibilityLabel="Add transaction">
        <LinearGradient colors={[colors.heroA, colors.heroC]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.plus}>
          <Text style={styles.plusText}>+</Text>
        </LinearGradient>
      </Tap>
      {right.map(item)}
      <Tap style={styles.item} onPress={() => router.push('/more')} accessibilityLabel="All tabs">
        <Icon name="more" size={24} color={onMore ? colors.brand : colors.faint} strokeWidth={onMore ? 2.3 : 1.9} />
        <Text style={[styles.label, onMore && { color: colors.brand }]}>More</Text>
      </Tap>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useStore((s) => s.onboarded);
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } } as any}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="budget" />
      <Tabs.Screen name="activity" />
      <Tabs.Screen name="worth" />
      <Tabs.Screen name="debt" />
      <Tabs.Screen name="retirement" />
      <Tabs.Screen name="review" />
      <Tabs.Screen name="year" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  openSlot: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
  openPlus: { fontSize: 13, lineHeight: 15, color: colors.faint, fontWeight: '700' },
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
});
