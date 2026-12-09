import type { Bounds } from '@/core';
import type { MapDataInput } from './features';

export interface PlayerPos {
  lng: number;
  lat: number;
  heading: number | null;
}

export interface GameMapProps {
  data: MapDataInput;
  player: PlayerPos | null;
  myColor: string;
  initialCenter: [number, number];
  /** Kamera sleduje hráče. */
  follow: boolean;
  lowPower: boolean;
  onPress(lngLat: [number, number]): void;
  onCratePress(key: string): void;
  /** Hráč posunul mapu prstem → přestaň sledovat. */
  onUserPan(): void;
  onViewChange(bounds: Bounds, zoom: number): void;
}

export const DEFAULT_ZOOM = 16.7;
export const DEFAULT_PITCH = 52;
export const MIN_ZOOM = 14.5;
export const MAX_ZOOM = 20;

export function lngLatBoundsToBounds(b: [number, number, number, number]): Bounds {
  return { west: b[0], south: b[1], east: b[2], north: b[3] };
}
