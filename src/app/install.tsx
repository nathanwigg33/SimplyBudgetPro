import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { InstallGuide } from '../components/InstallGuide';
import { Tap } from '../components/ui';
import { APP_NAME } from '../lib/brand';
import { dismissInstallCard, isInstalled } from '../lib/install';
import { colors } from '../lib/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** Full "Add to Home Screen" guide (from the Home card or Settings). */
export default function Install() {
  const done = isInstalled();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.top}>
        <Tap onPress={close} style={styles.iconBtn} accessibilityLabel="Close">
          <Icon name="close" size={20} color={colors.ink} />
        </Tap>
        <Text style={styles.topTitle}>Add to Home Screen</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60 }}>
        {done ? (
          <View style={styles.done}>
            <Text style={styles.doneTitle}>✅ You’re all set</Text>
            <Text style={styles.sub}>{APP_NAME} is already open from your Home Screen. Want it on another phone? The steps are below.</Text>
          </View>
        ) : (
          <Text style={styles.intro}>
            Put {APP_NAME} on your Home Screen and it opens full screen like a regular app, with its own icon and reminders on your phone. It takes about 20 seconds.
          </Text>
        )}
        <InstallGuide onInstalled={() => (dismissInstallCard(), close())} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 14, paddingBottom: 6 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  intro: { fontSize: 15, color: colors.sub, lineHeight: 21, marginBottom: 16 },
  done: { backgroundColor: colors.goodBg, borderRadius: 18, padding: 14, marginBottom: 16 },
  doneTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13.5, color: colors.sub, marginTop: 4, lineHeight: 19 },
});
