const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

/** Vzdálenost dvou bodů v metrech (haversine). */
export function distanceM(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Posun bodu o daný počet metrů směrem k cíli (pro simulovanou chůzi). */
export function moveTowards(
  from: [number, number],
  to: [number, number],
  meters: number,
): [number, number] {
  const d = distanceM(from[0], from[1], to[0], to[1]);
  if (d <= meters || d === 0) return [to[0], to[1]];
  const t = meters / d;
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}

/** Kruh jako GeoJSON polygon (pro dosah sbírání beden). */
export function circleRing(lng: number, lat: number, radiusM: number, steps = 48): [number, number][] {
  const pts: [number, number][] = [];
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.cos(rad(lat)));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push([lng + Math.cos(a) * dLng, lat + Math.sin(a) * dLat]);
  }
  return pts;
}
