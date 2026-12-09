import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE as B,
  armyMultiplier,
  armyUpgradeCost,
  boxForBounds,
  captureSeconds,
  cellAt,
  cellBounds,
  cellCenter,
  cellId,
  cellIdAt,
  cellSizeMeters,
  cellUpgradeCost,
  cellXY,
  crateAt,
  cratesInBox,
  distanceM,
  hash3,
  isInCell,
  levelAfterCapture,
  maxArmyLevel,
  maxCellLevel,
  pendingIncomeForCell,
  regionOf,
  regionsInBox,
} from '..';

const PRAGUE: [number, number] = [14.4208, 50.0875]; // Staroměstské náměstí

describe('grid', () => {
  it('round-trips cell id', () => {
    const c = cellAt(...PRAGUE);
    const id = cellId(c.x, c.y);
    expect(cellXY(id)).toEqual(c);
    expect(Number.isSafeInteger(id)).toBe(true);
  });

  it('point lies inside its own cell and the center maps back', () => {
    const c = cellAt(...PRAGUE);
    expect(isInCell(PRAGUE[0], PRAGUE[1], c.x, c.y)).toBe(true);
    const [lng, lat] = cellCenter(c.x, c.y);
    expect(cellIdAt(lng, lat)).toBe(cellId(c.x, c.y));
  });

  it('cells are ~100 m in central Europe', () => {
    const size = cellSizeMeters(PRAGUE[1]);
    expect(size).toBeGreaterThan(90);
    expect(size).toBeLessThan(110);
    const c = cellAt(...PRAGUE);
    const b = cellBounds(c.x, c.y);
    const w = distanceM(b.west, b.south, b.east, b.south);
    const h = distanceM(b.west, b.south, b.west, b.north);
    expect(Math.abs(w - h)).toBeLessThan(2); // čtverec
  });

  it('neighbouring cells share edges', () => {
    const c = cellAt(...PRAGUE);
    const a = cellBounds(c.x, c.y);
    const r = cellBounds(c.x + 1, c.y);
    const d = cellBounds(c.x, c.y + 1);
    expect(a.east).toBeCloseTo(r.west, 12);
    expect(a.south).toBeCloseTo(d.north, 12);
  });

  it('tolerance widens the cell slightly', () => {
    const c = cellAt(...PRAGUE);
    const b = cellBounds(c.x, c.y);
    const justOutside = b.east + 3 / (111_320 * Math.cos((PRAGUE[1] * Math.PI) / 180));
    expect(isInCell(justOutside, PRAGUE[1], c.x, c.y)).toBe(false);
    expect(isInCell(justOutside, PRAGUE[1], c.x, c.y, 8)).toBe(true);
  });

  it('box for bounds covers the bounds', () => {
    const box = boxForBounds({ west: 14.41, east: 14.43, south: 50.08, north: 50.09 }, 0);
    const sw = cellAt(14.41, 50.08);
    const ne = cellAt(14.43, 50.09);
    expect(box.minX).toBe(sw.x);
    expect(box.maxX).toBe(ne.x);
    expect(box.minY).toBe(ne.y);
    expect(box.maxY).toBe(sw.y);
  });

  it('regions group 16x16 cells', () => {
    expect(regionOf(16, 16)).toBe(regionOf(31, 31));
    expect(regionOf(16, 16)).not.toBe(regionOf(32, 16));
    expect(regionsInBox({ minX: 0, minY: 0, maxX: 31, maxY: 15 })).toHaveLength(2);
  });
});

describe('hash', () => {
  it('is deterministic uint32', () => {
    const h = hash3(140000, 87000, 980000);
    expect(h).toBe(hash3(140000, 87000, 980000));
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(2 ** 32);
    expect(Number.isInteger(h)).toBe(true);
  });

  it('is reasonably uniform', () => {
    const buckets = new Array(10).fill(0);
    for (let i = 0; i < 20000; i++) buckets[hash3(i, i * 7 + 3, 12345) % 10]++;
    for (const n of buckets) expect(Math.abs(n - 2000)).toBeLessThan(200);
  });

  // Tyto hodnoty kontroluje i SQL test (supabase/tests), aby se hash shodoval.
  it('matches reference vectors', () => {
    expect(hash3(0, 0, 0)).toBe(0);
    expect([hash3(1, 2, 3), hash3(140000, 87000, 980000), hash3(262143, 262143, 4294967295)]).toMatchSnapshot();
  });
});

describe('capture rules', () => {
  const enemy = { ownerId: 'x', level: 1, garrison: 0, ownerArmy: 1 };

  it('neutral cells take 5 s', () => {
    expect(captureSeconds(B, { ownerId: null, level: 1, garrison: 0, ownerArmy: 1 }, 1)).toBe(5);
  });

  it('enemy base is 15 s', () => {
    expect(captureSeconds(B, enemy, 1)).toBe(15);
  });

  it('level and garrison make it harder, army makes it easier', () => {
    const fortified = { ...enemy, level: 3, garrison: 10, ownerArmy: 3 };
    const t1 = captureSeconds(B, fortified, 1);
    expect(t1).toBe(Math.ceil(15 + 30 + 4 * 10 * 1.3));
    const t5 = captureSeconds(B, fortified, 5);
    expect(t5).toBeLessThan(t1);
    expect(t5).toBe(Math.ceil((15 + 30 + 52) / 1.6));
  });

  it('is clamped', () => {
    expect(captureSeconds(B, { ...enemy, level: 5, garrison: 1000, ownerArmy: 10 }, 1)).toBe(B.maxCaptureSec);
    expect(captureSeconds(B, enemy, 10)).toBe(B.minCaptureSec);
  });

  it('army multiplier grows by 15 % per level', () => {
    expect(armyMultiplier(B, 1)).toBe(1);
    expect(armyMultiplier(B, 3)).toBeCloseTo(1.3);
  });
});

describe('economy', () => {
  it('upgrade costs end at max level', () => {
    expect(cellUpgradeCost(B, 1)).toBe(10);
    expect(cellUpgradeCost(B, maxCellLevel(B))).toBeNull();
    expect(armyUpgradeCost(B, 1)).toBe(30);
    expect(armyUpgradeCost(B, maxArmyLevel(B))).toBeNull();
  });

  it('income accrues 1 coin/h at level 1 and is capped', () => {
    const t0 = Date.UTC(2026, 0, 1);
    expect(pendingIncomeForCell(B, 1, t0, t0, t0 + 3_600_000)).toBeCloseTo(1);
    expect(pendingIncomeForCell(B, 3, t0, t0, t0 + 2 * 3_600_000)).toBeCloseTo(6);
    expect(pendingIncomeForCell(B, 1, t0, t0, t0 + 100 * 3_600_000)).toBeCloseTo(B.incomeCapHours);
  });

  it('income counts from the later of capture and last settlement', () => {
    const t0 = Date.UTC(2026, 0, 1);
    const settled = t0 + 3_600_000;
    expect(pendingIncomeForCell(B, 1, t0, settled, t0 + 2 * 3_600_000)).toBeCloseTo(1);
  });

  it('captured cells lose a level', () => {
    expect(levelAfterCapture(B, 3)).toBe(2);
    expect(levelAfterCapture(B, 1)).toBe(1);
  });
});

describe('crates', () => {
  it('spawn roughly at the configured rate', () => {
    const c = cellAt(...PRAGUE);
    const box = { minX: c.x - 50, maxX: c.x + 49, minY: c.y - 50, maxY: c.y + 49 };
    const crates = cratesInBox(B, box, Date.UTC(2026, 5, 1, 12));
    const rate = crates.length / 10_000;
    expect(rate).toBeGreaterThan(0.05);
    expect(rate).toBeLessThan(0.09);
  });

  it('lie inside their cell and have sane contents', () => {
    const c = cellAt(...PRAGUE);
    let found = 0;
    for (let w = 900_000; w < 900_400; w++) {
      const crate = crateAt(B, c.x, c.y, w);
      if (!crate) continue;
      found++;
      expect(isInCell(crate.lng, crate.lat, c.x, c.y)).toBe(true);
      expect(crate.soldiers).toBeGreaterThanOrEqual(2);
      expect(crate.soldiers).toBeLessThanOrEqual(15);
      expect(crate.key).toBe(`${cellId(c.x, c.y)}:${w}`);
    }
    expect(found).toBeGreaterThan(10);
  });

  it('are identical across calls (deterministic)', () => {
    const now = Date.UTC(2026, 5, 1, 12);
    const box = { minX: 140000, maxX: 140030, minY: 87000, maxY: 87030 };
    expect(cratesInBox(B, box, now)).toEqual(cratesInBox(B, box, now));
  });
});
