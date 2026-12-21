import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { GuideId, startGuide } from '../lib/tour';
import { colors } from '../lib/theme';
import { Tap } from './ui';

/** The "?" on each screen: replays that screen's guide. `light` for the purple headers. */
export function GuideButton({ id, light }: { id: GuideId; light?: boolean }) {
  return (
    <Tap onPress={() => startGuide(id)} style={[styles.btn, light ? styles.light : { backgroundColor: colors.card }]} accessibilityLabel="How this screen works">
      <Text style={[styles.q, { color: light ? '#fff' : colors.brand }]}>?</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  light: { backgroundColor: 'rgba(255,255,255,0.18)' },
  q: { fontSize: 17, fontWeight: '800' },
});
