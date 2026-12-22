import * as Haptics from 'expo-haptics';
import React, { useLayoutEffect, useRef } from 'react';
import { Alert, Platform, Pressable, PressableProps, StyleProp, StyleSheet, Text, TextProps, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import { colors, radius, shadow, tc, textOn } from '../lib/theme';

export function tap(kind: 'light' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {}
}

export function confirmAction(title: string, msg: string, ...rest: [string, () => void] | [() => void]) {
  const action = rest.length === 2 ? rest[0] : 'Delete';
  const ok = rest.length === 2 ? rest[1] : rest[0];
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${msg}`)) ok();
    return;
  }
  Alert.alert(title, msg, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: ok },
  ]);
}

// Buttons that save or delete ignore a second tap right after the first, so nothing is added twice.
let lastOnce = 0; // any of them: the next screen's button can appear right under the finger

/** Pressable that gently shrinks when touched. `once`: a quick double tap counts as one. */
export function Tap({ style, children, haptic = true, once, onPress, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; once?: boolean }) {
  const mine = useRef(0);
  return (
    <Pressable
      {...rest}
      onPress={(e) => {
        if (once && (Date.now() - mine.current < 800 || Date.now() - lastOnce < 300)) return;
        if (haptic) tap();
        onPress?.(e);
        if (once) lastOnce = mine.current = Date.now(); // from when it finished, in case saving took a moment
      }}
      style={({ pressed }) => [style, pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 }]}
    >
      {children as React.ReactNode}
    </Pressable>
  );
}

/**
 * One line of text (a dollar amount) that gets smaller to fit its space. The phone's own
 * "shrink to fit" doesn't exist on the web, so there the text is measured and sized directly.
 */
export function FitText({ style, children, ...rest }: TextProps) {
  const ref = useRef<any>(null);
  const base = (StyleSheet.flatten(style) as TextStyle).fontSize ?? 16;
  const fit = () => {
    const el = ref.current as HTMLElement | null;
    if (Platform.OS !== 'web' || !el?.style) return;
    el.style.fontSize = `${base}px`;
    const { scrollWidth: need, clientWidth: have } = el;
    if (have > 0 && need > have) el.style.fontSize = `${Math.max(base * 0.4, Math.floor(((base * have) / need) * 2) / 2 - 0.5)}px`;
  };
  useLayoutEffect(fit);
  return (
    <Text {...rest} ref={ref} numberOfLines={1} adjustsFontSizeToFit onLayout={fit} style={style}>
      {children}
    </Text>
  );
}

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right, style }: { children: React.ReactNode; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionRow, style]}>
      <Text style={styles.section}>{children}</Text>
      {right}
    </View>
  );
}

export function Bar({ pct, color, height = 8, track = colors.track }: { pct: number; color: string; height?: number; track?: string }) {
  const w = Math.max(0, Math.min(1, pct));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${w * 100}%`, height: '100%', borderRadius: height, backgroundColor: color }} />
    </View>
  );
}

export function Ring({
  pct,
  size = 132,
  stroke = 14,
  track = 'rgba(255,255,255,0.18)',
  from = '#FFFFFF',
  to = tc('#D9CCFF'),
  children,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  track?: string;
  from?: string;
  to?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  // Each color pair gets its own gradient id, so two rings on different screens don't share one.
  const gid = `rg-${(from + to).replace(/[^a-z0-9]/gi, '')}`;
  const p = Math.max(0, Math.min(1, pct));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGrad id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </SvgGrad>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * p} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Pill({ label, color, bg, style }: { label: string; color: string; bg: string; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.pill, { color, backgroundColor: bg }, style]}>{label}</Text>;
}

export function EmojiBadge({ emoji, tint, size = 40 }: { emoji: string; tint: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.34, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.48 }}>{emoji}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress, color = colors.brand }: { label: string; active?: boolean; onPress: () => void; color?: string }) {
  return (
    <Tap onPress={onPress} style={[styles.chip, active && { backgroundColor: color, borderColor: color }]}>
      <Text style={[styles.chipText, active && { color: textOn(color) }]} numberOfLines={1}>
        {label}
      </Text>
    </Tap>
  );
}

export function Button({ label, onPress, kind = 'primary', style }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; style?: StyleProp<ViewStyle> }) {
  const bg = kind === 'primary' ? colors.brand : kind === 'danger' ? colors.badBg : colors.track;
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? colors.bad : colors.ink;
  return (
    <Tap once onPress={onPress} style={[styles.button, { backgroundColor: bg }, style]}>
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 18, ...shadow },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 12, paddingHorizontal: 4 },
  section: { fontSize: 19, fontWeight: '700', color: colors.ink, letterSpacing: -0.3 },
  pill: { fontSize: 12, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  chip: { maxWidth: 272, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, marginRight: 8, marginBottom: 8 },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.ink },
  button: { height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700' },
});
