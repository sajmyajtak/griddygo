import { Balance } from './balance';
import { CellBox, cellBounds, cellId } from './grid';
import { hash3 } from './hash';
import { Crate, CrateTier } from './types';

/**
 * Bedny s vojáky. Jestli v gridu v daném časovém okně leží bedna, kde přesně
 * a co v ní je, se počítá deterministicky z hashe (x, y, okno). Server dělá
 * přesně stejný výpočet (gg_crate_at), takže nepotřebujeme tabulku beden.
 */
export function crateWindow(b: Balance, nowMs: number): number {
  return Math.floor(nowMs / 1000 / b.crateWindowSec);
}

export function crateAt(b: Balance, x: number, y: number, window: number): Crate | null {
  const spawn = hash3(x, y, window * 4) % 1000;
  if (spawn >= b.crateChancePermille) return null;
  const u = 0.15 + ((hash3(x, y, window * 4 + 1) % 1000) / 1000) * 0.7;
  const v = 0.15 + ((hash3(x, y, window * 4 + 2) % 1000) / 1000) * 0.7;
  const roll = hash3(x, y, window * 4 + 3);
  const r = roll % 100;
  const extra = Math.floor(roll / 100) % 5;
  let tier: CrateTier;
  let soldiers: number;
  let coins = 0;
  if (r < 70) {
    tier = 'common';
    soldiers = 2 + (extra % 3);
  } else if (r < 95) {
    tier = 'rare';
    soldiers = 6 + extra;
  } else {
    tier = 'epic';
    soldiers = 15;
    coins = 20;
  }
  const bb = cellBounds(x, y);
  const id = cellId(x, y);
  return {
    key: `${id}:${window}`,
    cellId: id,
    window,
    lng: bb.west + (bb.east - bb.west) * u,
    lat: bb.north - (bb.north - bb.south) * v,
    tier,
    soldiers,
    coins,
    expiresAt: new Date((window + 1) * b.crateWindowSec * 1000).toISOString(),
  };
}

export function cratesInBox(b: Balance, box: CellBox, nowMs: number): Crate[] {
  const w = crateWindow(b, nowMs);
  const out: Crate[] = [];
  for (let x = box.minX; x <= box.maxX; x++) {
    for (let y = box.minY; y <= box.maxY; y++) {
      const c = crateAt(b, x, y, w);
      if (c) out.push(c);
    }
  }
  return out;
}
