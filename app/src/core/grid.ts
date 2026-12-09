/**
 * Mřížka světa. Každý grid je dlaždice Web Mercator na zoomu GRID_ZOOM.
 * Na mapě jsou to dokonalé čtverce; ve střední Evropě mají cca 100 × 100 m.
 *
 * ID gridu = x * 2^zoom + y  (vejde se do bezpečného JS čísla i do bigint).
 * Region = dlaždice o 4 zoomy výš (16 × 16 gridů) – používá se pro realtime kanály.
 */
export const GRID_ZOOM = 18;
export const GRID_N = 2 ** GRID_ZOOM; // 262 144
export const REGION_SHIFT = 4; // region = 16×16 gridů
export const REGION_N = GRID_N >> REGION_SHIFT;

const MAX_LAT = 85.05112878;

export interface CellXY {
  x: number;
  y: number;
}

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface CellBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function lngToX(lng: number): number {
  return clamp(Math.floor(((lng + 180) / 360) * GRID_N), 0, GRID_N - 1);
}

export function latToY(lat: number): number {
  const l = clamp(lat, -MAX_LAT, MAX_LAT);
  const r = (l * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * GRID_N;
  return clamp(Math.floor(y), 0, GRID_N - 1);
}

export function cellAt(lng: number, lat: number): CellXY {
  return { x: lngToX(lng), y: latToY(lat) };
}

export function cellId(x: number, y: number): number {
  return x * GRID_N + y;
}

export function cellIdAt(lng: number, lat: number): number {
  const c = cellAt(lng, lat);
  return cellId(c.x, c.y);
}

export function cellXY(id: number): CellXY {
  return { x: Math.floor(id / GRID_N), y: id % GRID_N };
}

export function xToLng(x: number): number {
  return (x / GRID_N) * 360 - 180;
}

export function yToLat(y: number): number {
  const n = Math.PI * (1 - (2 * y) / GRID_N);
  return (Math.atan(Math.sinh(n)) * 180) / Math.PI;
}

export function cellBounds(x: number, y: number): Bounds {
  return { west: xToLng(x), east: xToLng(x + 1), north: yToLat(y), south: yToLat(y + 1) };
}

export function cellCenter(x: number, y: number): [number, number] {
  return [xToLng(x + 0.5), yToLat(y + 0.5)];
}

/** Uzavřený polygon gridu pro GeoJSON ([lng, lat] body). */
export function cellRing(x: number, y: number): [number, number][] {
  const b = cellBounds(x, y);
  return [
    [b.west, b.north],
    [b.east, b.north],
    [b.east, b.south],
    [b.west, b.south],
    [b.west, b.north],
  ];
}

export function regionOf(x: number, y: number): number {
  return (x >> REGION_SHIFT) * REGION_N + (y >> REGION_SHIFT);
}

/** Rozsah gridů pokrývající zadané hranice mapy. */
export function boxForBounds(b: Bounds, padCells = 1): CellBox {
  return {
    minX: clamp(lngToX(b.west) - padCells, 0, GRID_N - 1),
    maxX: clamp(lngToX(b.east) + padCells, 0, GRID_N - 1),
    minY: clamp(latToY(b.north) - padCells, 0, GRID_N - 1),
    maxY: clamp(latToY(b.south) + padCells, 0, GRID_N - 1),
  };
}

/** Čtverec gridů kolem bodu (radius = počet gridů na každou stranu). */
export function boxAround(lng: number, lat: number, radius: number): CellBox {
  const c = cellAt(lng, lat);
  return {
    minX: clamp(c.x - radius, 0, GRID_N - 1),
    maxX: clamp(c.x + radius, 0, GRID_N - 1),
    minY: clamp(c.y - radius, 0, GRID_N - 1),
    maxY: clamp(c.y + radius, 0, GRID_N - 1),
  };
}

export function boxSize(b: CellBox): number {
  return (b.maxX - b.minX + 1) * (b.maxY - b.minY + 1);
}

export function boxContains(outer: CellBox, inner: CellBox): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minY >= outer.minY &&
    inner.maxY <= outer.maxY
  );
}

export function boxBounds(b: CellBox): Bounds {
  return {
    west: xToLng(b.minX),
    east: xToLng(b.maxX + 1),
    north: yToLat(b.minY),
    south: yToLat(b.maxY + 1),
  };
}

export function regionsInBox(b: CellBox): number[] {
  const out: number[] = [];
  for (let rx = b.minX >> REGION_SHIFT; rx <= b.maxX >> REGION_SHIFT; rx++) {
    for (let ry = b.minY >> REGION_SHIFT; ry <= b.maxY >> REGION_SHIFT; ry++) {
      out.push(rx * REGION_N + ry);
    }
  }
  return out;
}

/** Je bod uvnitř gridu (s tolerancí v metrech kvůli nepřesnosti GPS)? */
export function isInCell(lng: number, lat: number, x: number, y: number, toleranceM = 0): boolean {
  const b = cellBounds(x, y);
  const dLat = toleranceM / 111_320;
  const dLng = toleranceM / (111_320 * Math.cos((lat * Math.PI) / 180));
  return (
    lng >= b.west - dLng && lng < b.east + dLng && lat <= b.north + dLat && lat > b.south - dLat
  );
}

/** Přibližná délka hrany gridu v metrech na dané zeměpisné šířce. */
export function cellSizeMeters(lat: number): number {
  return (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / GRID_N;
}
