// Masked Group starting guide for phone apps (React Native / Expo). Shown once per account on the phone,
// right after sign-in; showStartingGuide() opens it again. © Masked Group 2026. All rights reserved.
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Modal, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type GuideStep = { title: string; body: string };
type Props = { id: string | null | undefined; steps: GuideStep[]; accent: string; onAccent?: string };

const KEY = (id: string) => `masked-guide:${id}`;
let reopen: (() => void) | null = null;
/** Opens the guide again, e.g. from a "Starting guide" row in settings. */
export const showStartingGuide = () => reopen?.();

export function StartingGuide({ id, steps, accent, onAccent = '#fff' }: Props) {
  const [open, setOpen] = useState(false), [i, setI] = useState(0);
  const dark = useColorScheme() === 'dark';
  useEffect(() => {
    if (!id) return;
    let live = true;
    AsyncStorage.getItem(KEY(id)).then((v) => { if (live && v !== '1') { setI(0); setOpen(true); } }, () => { if (live) setOpen(true); });
    reopen = () => { setI(0); setOpen(true); };
    return () => { live = false; reopen = null; };
  }, [id]);
  useEffect(() => { if (open) AccessibilityInfo.announceForAccessibility?.(`${steps[i]?.title}. Step ${i + 1} of ${steps.length}.`); }, [open, i]);
  if (!id || !steps.length) return null;
  const close = () => { setOpen(false); AsyncStorage.setItem(KEY(id), '1').catch(() => {}); };
  const last = i === steps.length - 1, step = steps[i];
  const c = dark ? { card: '#1e1b24', text: '#f2eff6', body: '#c9c2d3', dot: '#4a4453', line: '#4a4453' } : { card: '#fff', text: '#1b1722', body: '#4a4453', dot: '#d9d4df', line: '#d9d4df' };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={s.shade}>
        <View style={[s.card, { backgroundColor: c.card }]} accessibilityViewIsModal>
          <View style={s.top}>
            <Text style={[s.count, { color: c.body }]}>Step {i + 1} of {steps.length}</Text>
            <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Skip the guide" hitSlop={12} style={s.skip}><Text style={[s.skipText, { color: c.body }]}>Skip</Text></Pressable>
          </View>
          <Text style={[s.title, { color: c.text }]} accessibilityRole="header">{step.title}</Text>
          <Text style={[s.body, { color: c.body }]}>{step.body}</Text>
          <View style={s.foot}>
            <View style={s.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {steps.map((_, k) => <View key={k} style={[s.dot, { backgroundColor: k === i ? accent : c.dot }, k === i && s.dotOn]} />)}
            </View>
            {i > 0 && <Pressable onPress={() => setI(i - 1)} accessibilityRole="button" style={[s.btn, s.back, { borderColor: c.line }]}><Text style={[s.btnText, { color: c.text }]}>Back</Text></Pressable>}
            <Pressable onPress={() => (last ? close() : setI(i + 1))} accessibilityRole="button" style={[s.btn, { backgroundColor: accent }]}>
              <Text style={[s.btnText, { color: onAccent }]}>{last ? 'Get started' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  shade: { flex: 1, justifyContent: 'flex-end', padding: 16, paddingBottom: 28, backgroundColor: 'rgba(10,8,16,0.45)' },
  card: { borderRadius: 20, padding: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  count: { fontSize: 13 }, skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }, skipText: { fontSize: 15, fontWeight: '500' },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 6 },
  body: { fontSize: 15, lineHeight: 22, marginBottom: 16 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dots: { flex: 1, flexDirection: 'row', gap: 5 }, dot: { width: 7, height: 7, borderRadius: 4 }, dotOn: { width: 18 },
  btn: { minHeight: 44, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  back: { borderWidth: 1.5, backgroundColor: 'transparent' }, btnText: { fontSize: 15, fontWeight: '600' },
});
