import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { APP_NAME } from '../lib/brand';
import { Device, detectDevice, promptInstall, useInstall } from '../lib/install';
import { colors } from '../lib/theme';
import { Chip, Tap } from './ui';

type Pic = 'dots' | 'share' | 'add' | 'toggle' | 'kebab' | 'install' | 'app' | 'safari';
type Step = { pic: Pic; title: string; sub?: string };
type Tab = 'ios-safari' | 'ios-chrome' | 'android';

const STEPS: Record<Tab, Step[]> = {
  'ios-safari': [
    { pic: 'dots', title: 'Tap the ••• button', sub: 'It’s next to the address bar at the bottom of Safari. On older iPhones, skip to step 2: the Share button is right on the bottom bar.' },
    { pic: 'share', title: 'Tap Share' },
    { pic: 'add', title: 'Scroll down and tap “Add to Home Screen”', sub: 'Don’t see it? Scroll to the very bottom, tap Edit Actions, then add it.' },
    { pic: 'toggle', title: 'Keep “Open as Web App” on, then tap Add' },
    { pic: 'app', title: `Open ${APP_NAME} from your Home Screen`, sub: 'It opens full screen like any other app. Sign in once and you’re all set.' },
  ],
  'ios-chrome': [
    { pic: 'share', title: 'Tap the Share button', sub: 'It’s in the address bar at the top right of Chrome.' },
    { pic: 'add', title: 'Scroll down and tap “Add to Home Screen”', sub: 'Don’t see it? Scroll to the very bottom, tap Edit Actions, then add it.' },
    { pic: 'toggle', title: 'Tap Add' },
    { pic: 'app', title: `Open ${APP_NAME} from your Home Screen`, sub: 'It opens full screen like any other app. Sign in once and you’re all set.' },
  ],
  android: [
    { pic: 'kebab', title: 'Tap ⋮ in the top right corner of Chrome' },
    { pic: 'install', title: 'Tap “Add to Home screen”', sub: 'Some phones call it “Install app.”' },
    { pic: 'toggle', title: 'Tap Install' },
    { pic: 'app', title: `Open ${APP_NAME} from your Home Screen`, sub: 'It opens full screen like any other app. Sign in once and you’re all set.' },
  ],
};

const LABEL: Record<Tab, string> = { 'ios-safari': 'iPhone · Safari', 'ios-chrome': 'iPhone · Chrome', android: 'Android' };

function startTab(d: Device): Tab {
  if (d === 'ios-chrome') return 'ios-chrome';
  if (d === 'android') return 'android';
  return 'ios-safari';
}

/** Step-by-step "Add to Home Screen" for the phone they're on, with tabs for the others. */
export function InstallGuide({ device = detectDevice(), onInstalled }: { device?: Device; onInstalled?: () => void }) {
  const [tab, setTab] = useState<Tab>(startTab(device));
  const canPrompt = useInstall((s) => s.canPrompt);
  const origin = typeof window !== 'undefined' ? window.location.host : '';

  const install = async () => {
    if (await promptInstall()) onInstalled?.();
  };

  return (
    <View>
      {device === 'desktop' ? (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>💻 You’re on a computer</Text>
          <Text style={styles.noteSub}>
            Open <Text style={{ fontWeight: '800', color: colors.ink }}>{origin}</Text> in your phone’s browser, sign in, then follow these steps.
          </Text>
        </View>
      ) : null}
      {device === 'ios-other' ? (
        <View style={styles.note}>
          <Text style={styles.noteTitle}>🧭 Open this in Safari first</Text>
          <Text style={styles.noteSub}>This browser can’t add apps to your Home Screen. Copy the link, open it in Safari, then follow these steps.</Text>
        </View>
      ) : null}

      {canPrompt ? (
        <View style={styles.oneTap}>
          <Text style={styles.oneTapTitle}>{device === 'desktop' ? 'Install on this computer' : 'Add it in one tap'}</Text>
          <Text style={styles.noteSub}>
            {device === 'desktop' ? `Get a ${APP_NAME} icon on your computer that opens in its own window.` : `Your phone can add ${APP_NAME} to your Home Screen for you.`}
          </Text>
          <Tap onPress={install} style={styles.installBtn}>
            <Text style={styles.installText}>Install {APP_NAME}</Text>
          </Tap>
          {device === 'android' ? <Text style={styles.or}>Or do it yourself:</Text> : null}
        </View>
      ) : null}

      <View style={styles.tabs}>
        {(Object.keys(STEPS) as Tab[]).map((t) => (
          <Chip key={t} label={LABEL[t]} active={tab === t} onPress={() => setTab(t)} />
        ))}
      </View>

      {STEPS[tab].map((s, i) => (
        <View key={tab + i} style={styles.step}>
          <View style={styles.num}>
            <Text style={styles.numText}>{i + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>{s.title}</Text>
            {s.sub ? <Text style={styles.stepSub}>{s.sub}</Text> : null}
          </View>
          <View style={styles.pic}>
            <StepPic pic={s.pic} />
          </View>
        </View>
      ))}

      {tab === 'android' ? <Text style={styles.foot}>Using Samsung Internet? Tap ☰ at the bottom, then “Add page to,” then “Home screen.”</Text> : null}
      {tab !== 'android' ? <Text style={styles.foot}>Needs iOS 16.4 or newer. Using another browser on iPhone? Open the link in Safari instead.</Text> : null}
    </View>
  );
}

/** Little drawings of the buttons people need to look for. */
function StepPic({ pic }: { pic: Pic }) {
  const ink = '#1F2937';
  const blue = '#0A84FF';
  const p = { stroke: blue, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (pic === 'app') return <Image source={require('../../assets/logo.png')} style={{ width: 40, height: 40, borderRadius: 10 }} />;
  return (
    <Svg width={44} height={44} viewBox="0 0 44 44">
      {pic === 'dots' && (
        <>
          <Circle cx="22" cy="22" r="17" fill="#EEF0F4" />
          <Circle cx="14.5" cy="22" r="2.3" fill={ink} />
          <Circle cx="22" cy="22" r="2.3" fill={ink} />
          <Circle cx="29.5" cy="22" r="2.3" fill={ink} />
        </>
      )}
      {pic === 'share' && (
        <>
          <Path d="M16 18h-2.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h17a2 2 0 0 0 2-2V20a2 2 0 0 0-2-2H28" {...p} />
          <Path d="M22 26V7M16.5 12.5 22 7l5.5 5.5" {...p} />
        </>
      )}
      {pic === 'add' && (
        <>
          <Rect x="9" y="9" width="26" height="26" rx="6" {...p} stroke={ink} />
          <Path d="M22 16v12M16 22h12" {...p} stroke={ink} />
        </>
      )}
      {pic === 'toggle' && (
        <>
          <Rect x="5" y="13" width="34" height="18" rx="9" fill="#34C759" />
          <Circle cx="30" cy="22" r="7.5" fill="#fff" />
        </>
      )}
      {pic === 'kebab' && (
        <>
          <Circle cx="22" cy="22" r="17" fill="#EEF0F4" />
          <Circle cx="22" cy="14.5" r="2.3" fill={ink} />
          <Circle cx="22" cy="22" r="2.3" fill={ink} />
          <Circle cx="22" cy="29.5" r="2.3" fill={ink} />
        </>
      )}
      {pic === 'install' && (
        <>
          <Rect x="13" y="5" width="18" height="34" rx="4" {...p} stroke={ink} />
          <Path d="M22 14v12M17.5 21.5 22 26l4.5-4.5" {...p} />
          <Path d="M19.5 34h5" {...p} stroke={ink} />
        </>
      )}
    </Svg>
  );
}

const styles = StyleSheet.create({
  note: { backgroundColor: colors.card, borderRadius: 18, padding: 14, marginBottom: 14 },
  noteTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  noteSub: { fontSize: 13.5, color: colors.sub, marginTop: 4, lineHeight: 19 },
  oneTap: { backgroundColor: colors.card, borderRadius: 18, padding: 16, marginBottom: 14, borderWidth: 1.5, borderColor: colors.brand },
  oneTapTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  installBtn: { backgroundColor: colors.brand, borderRadius: 14, height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  installText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  or: { fontSize: 13, color: colors.sub, marginTop: 12, textAlign: 'center' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 18, padding: 14, marginTop: 10 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  stepTitle: { fontSize: 15, fontWeight: '700', color: colors.ink, lineHeight: 20 },
  stepSub: { fontSize: 13, color: colors.sub, marginTop: 3, lineHeight: 18 },
  pic: { width: 46, alignItems: 'center' },
  foot: { fontSize: 12.5, color: colors.faint, marginTop: 14, lineHeight: 18, textAlign: 'center' },
});
