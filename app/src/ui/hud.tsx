import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cellAt, cellId } from '@/core';
import { formatDuration, formatNumber, t, useLang } from '@/i18n';
import { pendingNow, useGame, type Toast } from '@/state/game';
import { useLocation } from '@/state/location';
import { useSettings } from '@/state/settings';
import { Button, IconButton } from './components';
import { useCaptureProgress } from './PlayerAvatar';
import { ChestIcon, CoinIcon, GridIcon, LocateIcon, SoldierIcon, SwordIcon, TrophyIcon, WalkIcon } from './icons';
import { colors, font, radius, shadow, withAlpha } from './theme';
import { useNow } from './useNow';

// ---------------------------------------------------------------- top bar

export function TopBar() {
  useLang();
  const insets = useSafeAreaInsets();
  const me = useGame((s) => s.me);
  const mode = useGame((s) => s.api.mode);
  const openSheet = useGame((s) => s.openSheet);
  const color = me?.color ?? colors.accent;

  return (
    <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
      <View style={{ gap: 8 }} pointerEvents="box-none">
        <View style={[styles.resBar, shadow]}>
          <Res icon={<CoinIcon size={18} />} value={formatNumber(me?.coins ?? 0)} />
          <View style={styles.sep} />
          <Res icon={<SoldierIcon size={18} />} value={formatNumber(me?.soldiers ?? 0)} />
          <View style={styles.sep} />
          <Res icon={<GridIcon size={17} color={color} />} value={formatNumber(me?.cellsCount ?? 0)} />
        </View>
        <Treasury />
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.title')}
          onPress={() => openSheet('profile')}
          style={({ pressed }) => [styles.profileBtn, shadow, { borderColor: color }, pressed && { opacity: 0.8 }]}
        >
          <LinearGradient colors={[color, withAlpha(color, 0.35)]} style={styles.profileGrad}>
            <Text style={styles.profileInitial}>{(me?.nickname ?? '?').slice(0, 1).toUpperCase()}</Text>
          </LinearGradient>
        </Pressable>
        {mode === 'offline' ? (
          <View style={styles.demoBadge}>
            <Text style={styles.demoText}>{t('hud.demo')}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Res({ icon, value }: { icon: React.ReactNode; value: string }) {
  return (
    <View style={styles.res}>
      {icon}
      <Text style={styles.resValue}>{value}</Text>
    </View>
  );
}

function Treasury() {
  const me = useGame((s) => s.me);
  const meAt = useGame((s) => s.meAt);
  const collect = useGame((s) => s.collect);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  if (!me || me.incomePerHour <= 0) return null;
  const pending = pendingNow(me, meAt, now);
  const full = me.pendingCap > 0 && pending >= me.pendingCap - 0.01;
  const canCollect = pending >= 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('hud.collect')}
      disabled={!canCollect || busy}
      onPress={async () => {
        setBusy(true);
        await collect();
        setBusy(false);
      }}
      style={({ pressed }) => [styles.treasury, shadow, full && styles.treasuryFull, pressed && { opacity: 0.85 }]}
    >
      <ChestIcon size={20} />
      <View>
        <Text style={styles.treasuryValue}>+{pending.toFixed(pending < 10 ? 1 : 0)}</Text>
        <Text style={styles.treasuryRate}>
          {full ? t('hud.full') : t('common.perHour', { n: me.incomePerHour })}
        </Text>
      </View>
      {canCollect ? (
        <View style={styles.collectPill}>
          <Text style={styles.collectText}>{t('hud.collect')}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------- toasts

export function Toasts() {
  const insets = useSafeAreaInsets();
  const toasts = useGame((s) => s.toasts);
  return (
    <View style={[styles.toasts, { top: insets.top + 118 }]} pointerEvents="box-none">
      {toasts.map((x) => (
        <ToastView key={x.id} toast={x} />
      ))}
    </View>
  );
}

const TOAST_COLORS: Record<Toast['kind'], string> = {
  info: '#a5b4fc',
  success: colors.success,
  error: colors.danger,
  reward: colors.gold,
  warning: '#fb923c',
};

function ToastView({ toast }: { toast: Toast }) {
  const [a] = useState(() => new Animated.Value(0));
  const dismiss = useGame((s) => s.dismissToast);
  useEffect(() => {
    Animated.spring(a, { toValue: 1, useNativeDriver: true, damping: 16, stiffness: 220 }).start();
  }, [a]);
  const c = TOAST_COLORS[toast.kind];
  return (
    <Animated.View
      style={{
        opacity: a,
        transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
      }}
    >
      <Pressable onPress={() => dismiss(toast.id)} style={[styles.toast, shadow, { borderColor: withAlpha(c, 0.55) }]}>
        <View style={[styles.toastDot, { backgroundColor: c }]} />
        <Text style={styles.toastText}>{toast.text}</Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- bottom

export function BottomBar({ follow, onRecenter }: { follow: boolean; onRecenter: () => void }) {
  useLang();
  const insets = useSafeAreaInsets();
  const openSheet = useGame((s) => s.openSheet);
  const simulate = useSettings((s) => s.simulate);
  const source = useLocation((s) => s.source);
  const walkOnTap = useSettings((s) => s.walkOnTap);
  const setSettings = useSettings((s) => s.set);
  const sim = simulate && source === 'sim';

  return (
    <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]} pointerEvents="box-none">
      <View style={styles.fabCol} pointerEvents="box-none">
        {sim ? (
          <IconButton label={t('hud.walk')} active={walkOnTap} onPress={() => setSettings({ walkOnTap: !walkOnTap })}>
            <WalkIcon color={walkOnTap ? colors.accent : colors.text} />
          </IconButton>
        ) : null}
        {!follow ? (
          <IconButton label="recenter" onPress={onRecenter}>
            <LocateIcon color={colors.accent} />
          </IconButton>
        ) : null}
      </View>
      <StatusCard />
      <View style={styles.actions} pointerEvents="box-none">
        <ActionButton label={t('hud.army')} icon={<SwordIcon size={22} />} onPress={() => openSheet('army')} />
        <ActionButton label={t('hud.ranking')} icon={<TrophyIcon size={22} />} onPress={() => openSheet('ranking')} />
      </View>
    </View>
  );
}

function ActionButton({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, shadow, pressed && { transform: [{ scale: 0.96 }] }]}
    >
      {icon}
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

/** Spodní karta: průběh obsazování nebo nápověda, co dělat. */
function StatusCard() {
  const now = useNow(1000);
  const capture = useGame((s) => s.capture);
  const progress = useCaptureProgress();
  const ready = useGame((s) => s.ready);
  const blocker = useGame((s) => s.blocker);
  const me = useGame((s) => s.me);
  const cells = useGame((s) => s.cells);
  const balance = useGame((s) => s.balance);
  const fix = useLocation((s) => s.fix);
  const permission = useLocation((s) => s.permission);
  const source = useLocation((s) => s.source);
  const startSim = useLocation((s) => s.startSim);
  const startGps = useLocation((s) => s.startGps);
  const settings = useSettings();

  if (capture) {
    const p = progress ?? 0;
    const left = Math.max(0, capture.requiredSec * (1 - p));
    const color = me?.color ?? colors.accent;
    return (
      <View style={[styles.status, shadow, { borderColor: withAlpha(color, 0.6) }]}>
        <View style={styles.statusRow}>
          <Text style={styles.statusTitle}>
            {capture.enemyName ? t('status.attacking', { name: capture.enemyName }) : t('status.capturing')}
          </Text>
          <Text style={[styles.statusTime, { color }]}>{t('status.secondsLeft', { s: Math.ceil(left) })}</Text>
        </View>
        <View style={styles.bar}>
          <LinearGradient
            colors={[color, '#ffffff']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.barFill, { width: `${Math.round(p * 100)}%` }]}
          />
        </View>
      </View>
    );
  }

  let text: string | null = null;
  let actions: React.ReactNode = null;
  if (source !== 'sim' && permission === 'denied') {
    text = t('status.noPermission');
    actions = (
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
        <Button small label={t('status.allowLocation')} onPress={() => startGps(!settings.lowPower)} style={{ flex: 1 }} />
        <Button
          small
          variant="ghost"
          label={t('status.trySimulation')}
          onPress={() => {
            settings.set({ simulate: true });
            startSim();
          }}
          style={{ flex: 1 }}
        />
      </View>
    );
  } else if (!fix || !ready) {
    text = t('status.locating');
  } else if (blocker === 'accuracy') {
    text = t('status.poorAccuracy', { acc: Math.round(fix.accuracy) });
  } else if (blocker === 'speed') {
    text = t('status.tooFast');
  } else {
    const here = cellAt(fix.lng, fix.lat);
    const c = cells[cellId(here.x, here.y)];
    if (c && me && c.ownerId === me.id) text = t('status.inOwnCell');
    else if (c?.shieldUntil && Date.parse(c.shieldUntil) > now)
      text = t('status.shielded', { time: formatDuration((Date.parse(c.shieldUntil) - now) / 1000) });
    else if (source === 'sim' && settings.walkOnTap) text = t('status.walkHint');
    else text = t('status.neutralHint', { s: balance.neutralCaptureSec });
  }
  if (!text) return null;
  return (
    <View style={[styles.status, shadow]}>
      <Text style={styles.statusHint}>{text}</Text>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  resBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.panel,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  res: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resValue: { color: colors.text, fontSize: 16, fontWeight: '800', fontFamily: font.family, minWidth: 14 },
  sep: { width: 1, height: 16, backgroundColor: colors.panelBorder },
  treasury: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.panel,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    paddingLeft: 10,
    paddingRight: 6,
    paddingVertical: 5,
  },
  treasuryFull: { borderColor: colors.gold },
  treasuryValue: { color: colors.gold, fontSize: 14, fontWeight: '800', fontFamily: font.family },
  treasuryRate: { color: colors.textDim, fontSize: 10, fontFamily: font.family, marginTop: -1 },
  collectPill: {
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginLeft: 2,
  },
  collectText: { color: '#2a1600', fontWeight: '800', fontSize: 12, fontFamily: font.family },
  profileBtn: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, overflow: 'hidden' },
  profileGrad: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  profileInitial: { color: '#fff', fontSize: 20, fontWeight: '900', fontFamily: font.family },
  demoBadge: {
    backgroundColor: 'rgba(167, 139, 250, 0.2)',
    borderColor: 'rgba(167, 139, 250, 0.6)',
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  demoText: { color: '#c4b5fd', fontSize: 10, fontWeight: '900', letterSpacing: 1, fontFamily: font.family },
  toasts: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    maxWidth: 440,
    backgroundColor: colors.panelSolid,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  toastDot: { width: 8, height: 8, borderRadius: 4 },
  toastText: { color: colors.text, fontSize: 14, fontWeight: '700', fontFamily: font.family, flexShrink: 1 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, gap: 10 },
  fabCol: { alignSelf: 'flex-end', gap: 10 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  action: {
    flex: 1,
    maxWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    paddingVertical: 14,
  },
  actionText: { color: colors.text, fontSize: 15, fontWeight: '800', fontFamily: font.family },
  status: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.panel,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  statusTitle: { color: colors.text, fontSize: 16, fontWeight: '800', fontFamily: font.family, flexShrink: 1 },
  statusTime: { fontSize: 15, fontWeight: '800', fontFamily: font.family },
  statusHint: { color: colors.textDim, fontSize: 14, fontWeight: '600', textAlign: 'center', fontFamily: font.family },
  bar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
});
