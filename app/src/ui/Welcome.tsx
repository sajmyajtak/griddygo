import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useLang } from '@/i18n';
import { useGame } from '@/state/game';
import { useSettings } from '@/state/settings';
import { Button, T } from './components';
import { CoinIcon, CrateIcon, GridIcon, Logo } from './icons';
import { ColorPicker } from './sheets/ProfileSheet';
import { colors, font, PLAYER_COLORS, radius } from './theme';

/** První spuštění: pravidla v kostce, přezdívka a barva území. */
export function Welcome() {
  useLang();
  const insets = useSafeAreaInsets();
  const me = useGame((s) => s.me);
  const ready = useGame((s) => s.ready);
  const mode = useGame((s) => s.api.mode);
  const setProfile = useGame((s) => s.setProfile);
  const settings = useSettings();
  const [nick, setNick] = useState('');
  const [color, setColor] = useState(() => PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)]);
  const [busy, setBusy] = useState(false);

  const start = async (simulate: boolean) => {
    setBusy(true);
    const name = nick.trim() || me?.nickname || 'Hráč';
    const ok = await setProfile(name, color);
    setBusy(false);
    if (ok) settings.set({ onboarded: true, simulate });
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['rgba(7,11,24,0.82)', 'rgba(7,11,24,0.97)']} style={StyleSheet.absoluteFill} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[styles.wrap, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: 'center' }}>
            <Logo size={88} />
            <Text style={styles.title}>{t('welcome.title')}</Text>
            <Text style={styles.tagline}>{t('welcome.tagline')}</Text>
          </View>

          <View style={styles.rules}>
            <Rule icon={<GridIcon size={26} color={color} />} text={t('welcome.rule1')} />
            <Rule icon={<CoinIcon size={26} />} text={t('welcome.rule2')} />
            <Rule icon={<CrateIcon size={26} />} text={t('welcome.rule3')} />
          </View>

          <View style={styles.form}>
            <TextInput
              value={nick}
              onChangeText={setNick}
              placeholder={me?.nickname ?? t('welcome.nickname')}
              placeholderTextColor={colors.textMute}
              maxLength={16}
              autoCorrect={false}
              style={[styles.input, { borderColor: color }]}
            />
            <ColorPicker value={color} onChange={setColor} />
          </View>

          <Button label={t('welcome.start')} disabled={!ready} busy={busy} onPress={() => start(false)} style={{ marginTop: 20 }} />
          {mode === 'offline' ? (
            <Pressable onPress={() => start(true)} disabled={!ready || busy} style={{ padding: 14 }}>
              <Text style={styles.link}>{t('status.trySimulation')} →</Text>
            </Pressable>
          ) : null}
          <T mute size={12} style={{ textAlign: 'center', marginTop: 8, lineHeight: 17 }}>
            {t('welcome.safety')}
          </T>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Rule({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <View style={styles.rule}>
      <View style={styles.ruleIcon}>{icon}</View>
      <Text style={styles.ruleText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 22, maxWidth: 520, width: '100%', alignSelf: 'center', flexGrow: 1, justifyContent: 'center' },
  title: {
    color: colors.text,
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -1,
    marginTop: 14,
    fontFamily: font.family,
  },
  tagline: { color: colors.textDim, fontSize: 17, marginTop: 4, fontFamily: font.family },
  rules: { marginTop: 28, gap: 12 },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    padding: 14,
  },
  ruleIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.panelHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20, fontFamily: font.family },
  form: { marginTop: 24, gap: 14, alignItems: 'center' },
  input: {
    width: '100%',
    backgroundColor: colors.panelHighlight,
    borderWidth: 2,
    borderRadius: radius.lg,
    color: colors.text,
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
    paddingVertical: 14,
    fontFamily: font.family,
  },
  link: { color: colors.accent, fontWeight: '800', textAlign: 'center', fontSize: 15, fontFamily: font.family },
});
