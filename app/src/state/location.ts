import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { distanceM, moveTowards, type GeoFix } from '@/core';

/** Výchozí místo pro simulaci, když nevíme, kde hráč je (Staroměstské nám.). */
export const DEFAULT_START: [number, number] = [14.4208, 50.0875];
/** Rychlost simulované chůze (m/s) – rychlá chůze, pod limitem anti-cheatu. */
const SIM_SPEED = 5;
const SIM_TICK_MS = 200;

type Permission = 'unknown' | 'granted' | 'denied';

interface LocationState {
  permission: Permission;
  fix: GeoFix | null;
  heading: number | null;
  source: 'gps' | 'sim' | null;
  simTarget: [number, number] | null;
  /** Spustí GPS (zeptá se na oprávnění). */
  startGps(highAccuracy: boolean): Promise<Permission>;
  /** Přepne na simulovanou chůzi z dané pozice. */
  startSim(from?: [number, number]): void;
  setSimTarget(t: [number, number] | null): void;
  stop(): void;
}

let gpsSub: Location.LocationSubscription | null = null;
let headingSub: Location.LocationSubscription | null = null;
let simTimer: ReturnType<typeof setInterval> | null = null;

function clearAll() {
  gpsSub?.remove();
  gpsSub = null;
  headingSub?.remove();
  headingSub = null;
  if (simTimer) clearInterval(simTimer);
  simTimer = null;
}

export const useLocation = create<LocationState>((set, get) => ({
  permission: 'unknown',
  fix: null,
  heading: null,
  source: null,
  simTarget: null,

  async startGps(highAccuracy) {
    clearAll();
    let perm: Permission = 'denied';
    try {
      const r = await Location.requestForegroundPermissionsAsync();
      perm = r.granted ? 'granted' : 'denied';
    } catch {
      perm = 'denied';
    }
    set({ permission: perm, source: perm === 'granted' ? 'gps' : null });
    if (perm !== 'granted') return perm;

    try {
      gpsSub = await Location.watchPositionAsync(
        {
          accuracy: highAccuracy ? Location.Accuracy.BestForNavigation : Location.Accuracy.High,
          timeInterval: 1000,
          distanceInterval: 1,
        },
        (loc) => {
          const prev = get().fix;
          const fix: GeoFix = {
            lng: loc.coords.longitude,
            lat: loc.coords.latitude,
            accuracy: loc.coords.accuracy ?? 999,
            speed: loc.coords.speed,
            mocked: loc.mocked ?? false,
            timestamp: loc.timestamp,
          };
          // směr pohybu jako náhrada kompasu (hlavně web)
          let heading = get().heading;
          if (Platform.OS === 'web' && prev && distanceM(prev.lng, prev.lat, fix.lng, fix.lat) > 3) {
            heading = bearing(prev, fix);
          }
          set({ fix, heading });
        },
      );
    } catch (e) {
      console.warn('[gg] watchPosition failed', e);
    }
    if (Platform.OS !== 'web') {
      try {
        headingSub = await Location.watchHeadingAsync((h) => {
          const v = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          const cur = get().heading;
          if (cur === null || Math.abs(v - cur) > 4) set({ heading: v });
        });
      } catch {
        /* kompas není k dispozici */
      }
    }
    return perm;
  },

  startSim(from) {
    clearAll();
    const start = from ?? (get().fix ? [get().fix!.lng, get().fix!.lat] : DEFAULT_START);
    set({
      source: 'sim',
      simTarget: null,
      fix: { lng: start[0], lat: start[1], accuracy: 5, speed: 0, mocked: false, timestamp: Date.now() },
    });
    simTimer = setInterval(() => {
      const { fix, simTarget } = get();
      if (!fix || !simTarget) return;
      const next = moveTowards([fix.lng, fix.lat], simTarget, (SIM_SPEED * SIM_TICK_MS) / 1000);
      const arrived = next[0] === simTarget[0] && next[1] === simTarget[1];
      set({
        fix: { lng: next[0], lat: next[1], accuracy: 5, speed: arrived ? 0 : SIM_SPEED, mocked: false, timestamp: Date.now() },
        heading: bearing(fix, { lng: next[0], lat: next[1] }),
        simTarget: arrived ? null : simTarget,
      });
    }, SIM_TICK_MS);
  },

  setSimTarget(t) {
    set({ simTarget: t });
  },

  stop() {
    clearAll();
    set({ source: null });
  },
}));

function bearing(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const r = Math.PI / 180;
  const y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r);
  const x =
    Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
