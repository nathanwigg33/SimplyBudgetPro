import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Tap } from '../../components/ui';
import { DESTINATIONS, MAX_FAVORITES, splitBar } from '../../lib/nav';
import { useIsPro, useReadOnly } from '../../lib/plan';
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
      <Tap key={k} style={styles.item} onPress={() => !focused && r && navigateToTab(r.key)} accessibilityLabel={d.label}>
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
      <Tap onPress={() => router.push(readOnly ? '/plans' : '/add')} style={styles.plusWrap} accessibilityLabel="Add transaction">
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
      <Tabs.Screen name="goals" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="review" />
      <Tabs.Screen name="year" />
      <Tabs.Screen name="settings" />
    </Tabs>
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
});
