import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { boxAround, boxForBounds, cellIdAt, type Bounds, type CellBox } from '@/core';
import { useLang } from '@/i18n';
import { GameMap } from '@/map/GameMap';
import { noteFirstFix, useGame } from '@/state/game';
import { DEFAULT_START, useLocation } from '@/state/location';
import { useSettings } from '@/state/settings';
import { BottomBar, Toasts, TopBar } from '@/ui/hud';
import { ArmySheet } from '@/ui/sheets/ArmySheet';
import { CellSheet } from '@/ui/sheets/CellSheet';
import { ProfileSheet } from '@/ui/sheets/ProfileSheet';
import { RankingSheet } from '@/ui/sheets/RankingSheet';
import { colors } from '@/ui/theme';
import { Welcome } from '@/ui/Welcome';

const TICK_MS = 300;

export default function GameScreen() {
  useLang();
  const settingsLoaded = useSettings((s) => s.loaded);
  const onboarded = useSettings((s) => s.onboarded);
  const simulate = useSettings((s) => s.simulate);
  const lowPower = useSettings((s) => s.lowPower);
  const walkOnTap = useSettings((s) => s.walkOnTap);

  const ready = useGame((s) => s.ready);
  const me = useGame((s) => s.me);
  const cells = useGame((s) => s.cells);
  const cellsVersion = useGame((s) => s.cellsVersion);
  const crates = useGame((s) => s.crates);
  const loadedBox = useGame((s) => s.loadedBox);
  const selected = useGame((s) => s.selected);
  const crateRadiusM = useGame((s) => s.balance.crateRadiusM);

  const fix = useLocation((s) => s.fix);
  const heading = useLocation((s) => s.heading);
  const source = useLocation((s) => s.source);

  const [follow, setFollow] = useState(true);
  const [clock, setClock] = useState(() => Math.floor(Date.now() / 30_000));
  const viewBox = useRef<CellBox | null>(null);
  const firstFixSeen = useRef(false);
  const forceArea = useRef(false);

  // 1) načti nastavení a připoj se k serveru
  useEffect(() => {
    useSettings
      .getState()
      .load()
      .then(() => useGame.getState().init())
      .finally(() => SplashScreen.hideAsync().catch(() => undefined));
  }, []);

  // 2) poloha – GPS nebo simulace
  useEffect(() => {
    if (!settingsLoaded || !onboarded) return;
    const loc = useLocation.getState();
    if (simulate) loc.startSim();
    else loc.startGps(!lowPower);
    return () => useLocation.getState().stop();
  }, [settingsLoaded, onboarded, simulate, lowPower]);

  // 3) každá nová poloha → herní logika (obsazování) + načtení okolí
  useEffect(() => {
    if (!fix) return;
    if (!firstFixSeen.current) {
      firstFixSeen.current = true;
      // demo: první poloha určí „domov“ → okolí je potřeba načíst znovu
      forceArea.current = noteFirstFix(fix);
    }
    const g = useGame.getState();
    g.onFix(fix);
    if (g.ready) {
      g.ensureArea(viewBox.current ?? boxAround(fix.lng, fix.lat, 10), [fix.lng, fix.lat], forceArea.current);
      forceArea.current = false;
    }
  }, [fix, ready]);

  // 4) časovač: dokončení obsazování i když stojíš na místě (GPS se pak nehlásí)
  useEffect(() => {
    const id = setInterval(() => {
      const f = useLocation.getState().fix;
      if (f) useGame.getState().onFix({ ...f, timestamp: Date.now() });
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  // 5) pravidelná synchronizace se serverem
  useEffect(() => {
    if (!ready) return;
    const area = setInterval(() => {
      const f = useLocation.getState().fix;
      const box = viewBox.current ?? (f ? boxAround(f.lng, f.lat, 10) : null);
      if (box) useGame.getState().ensureArea(box, f ? [f.lng, f.lat] : null, true);
    }, 15_000);
    const events = setInterval(() => useGame.getState().pollEvents(), 20_000);
    const meT = setInterval(() => useGame.getState().refreshMe(), 60_000);
    const clockT = setInterval(() => setClock(Math.floor(Date.now() / 30_000)), 10_000);
    useGame.getState().pollEvents();
    return () => {
      clearInterval(area);
      clearInterval(events);
      clearInterval(meT);
      clearInterval(clockT);
    };
  }, [ready]);

  const onViewChange = useCallback((b: Bounds) => {
    viewBox.current = boxForBounds(b, 1);
    const f = useLocation.getState().fix;
    useGame.getState().ensureArea(viewBox.current, f ? [f.lng, f.lat] : null);
  }, []);

  const onPress = useCallback(
    (lngLat: [number, number]) => {
      const g = useGame.getState();
      if (g.sheet) return g.openSheet(null);
      if (useSettings.getState().simulate && useLocation.getState().source === 'sim' && walkOnTap) {
        useLocation.getState().setSimTarget(lngLat);
        g.select(null);
        setFollow(true);
        return;
      }
      g.select(cellIdAt(lngLat[0], lngLat[1]));
    },
    [walkOnTap],
  );

  const onCratePress = useCallback((key: string) => {
    useGame.getState().claimCrate(key, useLocation.getState().fix);
  }, []);

  const onUserPan = useCallback(() => setFollow(false), []);

  const currentCellId = fix ? cellIdAt(fix.lng, fix.lat) : null;
  // dosah beden – zaokrouhleno, ať se kruh nepřepočítává při každém mikropohybu
  const rLng = fix ? Math.round(fix.lng * 20000) / 20000 : null;
  const rLat = fix ? Math.round(fix.lat * 20000) / 20000 : null;

  const data = useMemo(
    () => ({
      cells,
      cellsVersion,
      crates,
      box: loadedBox,
      myId: me?.id ?? null,
      myColor: me?.color ?? colors.accent,
      currentCellId,
      selectedCellId: selected,
      rangeCenter: rLng !== null && rLat !== null ? ([rLng, rLat] as [number, number]) : null,
      crateRadiusM,
      clock,
    }),
    [cells, cellsVersion, crates, loadedBox, me?.id, me?.color, currentCellId, selected, rLng, rLat, crateRadiusM, clock],
  );

  const player = useMemo(
    () => (fix ? { lng: fix.lng, lat: fix.lat, heading } : null),
    [fix?.lng, fix?.lat, heading], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const initialCenter = useMemo<[number, number]>(() => (fix ? [fix.lng, fix.lat] : DEFAULT_START), [source]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.root}>
      {settingsLoaded ? (
        <GameMap
          key={`${lowPower ? 'lp' : 'hq'}-${source ?? 'none'}`}
          data={data}
          player={player}
          myColor={me?.color ?? colors.accent}
          initialCenter={initialCenter}
          follow={follow}
          lowPower={lowPower}
          onPress={onPress}
          onCratePress={onCratePress}
          onUserPan={onUserPan}
          onViewChange={onViewChange}
        />
      ) : null}
      {onboarded ? (
        <>
          <TopBar />
          <Toasts />
          <BottomBar follow={follow} onRecenter={() => setFollow(true)} />
          <CellSheet />
          <ArmySheet />
          <RankingSheet />
          <ProfileSheet />
        </>
      ) : settingsLoaded ? (
        <Welcome />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },
});
