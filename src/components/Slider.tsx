import React, { useRef, useState } from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';
import { colors } from '../lib/theme';
import { tap } from './ui';

/** A simple horizontal slider that works the same on phone and web. */
export function Slider({ value, min = 0, max, step = 1, onChange }: { value: number; min?: number; max: number; step?: number; onChange: (v: number) => void }) {
  const [w, setW] = useState(0);
  const last = useRef(value);
  const pct = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));

  function at(e: GestureResponderEvent) {
    if (!w) return;
    const x = e.nativeEvent.locationX;
    const raw = min + Math.max(0, Math.min(1, x / w)) * (max - min);
    const v = Math.round(raw / step) * step;
    if (v !== last.current) {
      last.current = v;
      tap();
      onChange(v);
    }
  }

  return (
    <View
      style={styles.hit}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={at}
      onResponderMove={at}
    >
      <View pointerEvents="none" style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: pct * w - 14 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 44, justifyContent: 'center' },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.good },
  thumb: { position: 'absolute', width: 28, height: 28, borderRadius: 14, backgroundColor: '#fff', borderWidth: 3, borderColor: colors.good, boxShadow: '0px 3px 8px rgba(20,21,43,0.18)' } as any,
});
