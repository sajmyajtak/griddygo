import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LANGS, t, useLang } from '@/i18n';
import { useGame } from '@/state/game';
import { useSettings } from '@/state/settings';
import { Button, Divider, T } from '../components';
import { Sheet } from '../Sheet';
import { colors, font, PLAYER_COLORS, radius } from '../theme';

export function ProfileSheet() {
  useLang();
  const open = useGame((s) => s.sheet === 'profile');
  const openSheet = useGame((s) => s.openSheet);
  const color = useGame((s) => s.me?.color);
  const meId = useGame((s) => s.me?.id);
  return (
    <Sheet visible={open} onClose={() => openSheet(null)} accent={color}>
      {open ? <ProfileContent key={meId ?? 'none'} /> : null}
    </Sheet>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <View style={styles.colors}>
      {PLAYER_COLORS.map((c) => (
        <Pressable
          key={c}
          accessibilityRole="button"
          accessibilityLabel={c}
          onPress={() => onChange(c)}
          style={[styles.color, { backgroundColor: c }, value === c && styles.colorOn]}
        />
      ))}
    </View>
  );
}

function ProfileContent() {
  const me = useGame((s) => s.me);
  const mode = useGame((s) => s.api.mode);
  const { setProfile, deleteAccount, toast } = useGame.getState();
  const settings = useSettings();
  const [nick, setNick] = useState(me?.nickname ?? '');
  const [color, setColor] = useState(me?.color ?? PLAYER_COLORS[0]);
  const [busy, setBusy] = useState(false);

  const dirty = me && (nick.trim() !== me.nickname || color !== me.color);

  const confirmDelete = () => {
    const go = () => deleteAccount();
    if (Platform.OS === 'web') {
      if (window.confirm(t('profile.deleteConfirm'))) go();
    } else {
      Alert.alert(t('profile.deleteAccount'), t('profile.deleteConfirm'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('profile.deleteAccount'), style: 'destructive', onPress: go },
      ]);
    }
  };

  // spuštění GPS / simulace řeší herní obrazovka podle nastavení
  const toggleSim = (on: boolean) => settings.set({ simulate: on });

  return (
    <View>
      <T size={24} weight="900" style={{ marginBottom: 16 }}>
        {t('profile.title')}
      </T>

      <Label>{t('profile.nickname')}</Label>
      <TextInput
        value={nick}
        onChangeText={setNick}
        maxLength={16}
        autoCorrect={false}
        style={styles.input}
        placeholderTextColor={colors.textMute}
      />
      <Label>{t('profile.color')}</Label>
      <ColorPicker value={color} onChange={setColor} />
      {dirty ? (
        <Button
          label={t('common.save')}
          busy={busy}
          style={{ marginTop: 14 }}
          onPress={async () => {
            setBusy(true);
            const ok = await setProfile(nick.trim(), color);
            setBusy(false);
            if (ok) toast(t('profile.saved'), 'success');
          }}
        />
      ) : null}

      <Divider />

      <Label>{t('profile.language')}</Label>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {LANGS.map((l) => (
          <Pressable
            key={l.id}
            onPress={() => settings.set({ lang: l.id })}
            style={[styles.chip, settings.lang === l.id && styles.chipOn]}
          >
            <Text style={[styles.chipText, settings.lang === l.id && { color: colors.bg }]}>{l.label}</Text>
          </Pressable>
        ))}
      </View>

      <Toggle
        label={t('profile.lowPower')}
        hint={t('profile.lowPowerHint')}
        value={settings.lowPower}
        onChange={(v) => settings.set({ lowPower: v })}
      />
      {mode === 'offline' || __DEV__ ? (
        <Toggle label={t('profile.simulation')} hint={t('profile.simulationHint')} value={settings.simulate} onChange={toggleSim} />
      ) : null}

      <Divider />
      <View style={styles.infoRow}>
        <T dim size={13}>
          {t('profile.server')}
        </T>
        <T size={13} weight="700" style={{ color: mode === 'online' ? colors.success : '#c4b5fd' }}>
          {mode === 'online' ? t('profile.online') : t('profile.offline')}
        </T>
      </View>
      <View style={styles.infoRow}>
        <T dim size={13}>
          {t('profile.version', { v: Constants.expoConfig?.version ?? '?' })}
        </T>
        <Pressable onPress={() => router.push('/privacy')}>
          <T size={13} weight="700" style={{ color: colors.accent }}>
            {t('profile.privacy')}
          </T>
        </Pressable>
      </View>
      <Button variant="ghost" label={t('profile.deleteAccount')} onPress={confirmDelete} style={{ marginTop: 16 }} small />
    </View>
  );
}

function Label({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <T weight="700">{label}</T>
        <T dim size={12} style={{ marginTop: 2, lineHeight: 17 }}>
          {hint}
        </T>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: 'rgba(255,255,255,0.12)', true: colors.accent }}
        thumbColor="#fff"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginTop: 6,
    fontFamily: font.family,
  },
  input: {
    backgroundColor: colors.panelHighlight,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    fontFamily: font.family,
  },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  color: { width: 36, height: 36, borderRadius: 12, borderWidth: 3, borderColor: 'transparent' },
  colorOn: { borderColor: '#ffffff', transform: [{ scale: 1.08 }] },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.panelBorder,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '700', fontFamily: font.family },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
});
