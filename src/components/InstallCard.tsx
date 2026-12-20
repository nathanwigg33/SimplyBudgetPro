import { router } from 'expo-router';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { APP_NAME } from '../lib/brand';
import { dismissInstallCard, promptInstall, useInstall, useShowInstallCard } from '../lib/install';
import { colors } from '../lib/theme';
import { Tap } from './ui';

/** Home: "Add Dove Dollar to your Home Screen" for phone browser tabs. Gone once installed or ✕'d. */
export function InstallCard() {
  const show = useShowInstallCard();
  const canPrompt = useInstall((s) => s.canPrompt);
  if (!show) return null;
  const go = async () => {
    if (canPrompt) {
      if (await promptInstall()) dismissInstallCard();
    } else router.push('/install');
  };
  return (
    <View style={styles.box}>
      <Image source={require('../../assets/logo.png')} style={styles.logo} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Add {APP_NAME} to your Home Screen</Text>
        <Text style={styles.sub}>Opens full screen like a regular app, with reminders on your phone.</Text>
        <Tap onPress={go}>
          <Text style={styles.link}>{canPrompt ? 'Install now ›' : 'Show me how ›'}</Text>
        </Tap>
      </View>
      <Tap onPress={dismissInstallCard} style={styles.x} accessibilityLabel="Hide">
        <Text style={styles.xText}>✕</Text>
      </Tap>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.card, borderRadius: 18, padding: 14, marginTop: 14, borderWidth: 1.5, borderColor: colors.brand },
  logo: { width: 44, height: 44, borderRadius: 11 },
  title: { fontSize: 15, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.sub, marginTop: 3, lineHeight: 18 },
  link: { fontSize: 14, fontWeight: '800', color: colors.brand, marginTop: 6 },
  x: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: -4, marginRight: -4 },
  xText: { fontSize: 15, color: colors.faint, fontWeight: '700' },
});
