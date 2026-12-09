import { Balance, maxArmyLevel, maxCellLevel } from './balance';

/** Síla armády (násobič) pro danou úroveň. Level 1 = 1.0. */
export function armyMultiplier(b: Balance, armyLevel: number): number {
  return 1 + b.armyStep * (Math.max(1, armyLevel) - 1);
}

export interface CaptureTarget {
  /** null = neutrální (šedý) grid */
  ownerId: string | null;
  level: number;
  garrison: number;
  ownerArmy: number;
}

/**
 * Kolik sekund musí hráč stát v gridu, aby ho obsadil.
 * - šedý grid: neutralCaptureSec
 * - cizí grid: (základ + level + posádka × síla obránce) / síla útočníka
 */
export function captureSeconds(b: Balance, target: CaptureTarget, attackerArmy: number): number {
  if (!target.ownerId) return b.neutralCaptureSec;
  const defense =
    b.enemyBaseSec +
    b.levelSec * (Math.max(1, target.level) - 1) +
    b.soldierSec * Math.max(0, target.garrison) * armyMultiplier(b, target.ownerArmy);
  const t = defense / armyMultiplier(b, attackerArmy);
  return Math.ceil(Math.min(b.maxCaptureSec, Math.max(b.minCaptureSec, t)));
}

export function incomeForLevel(b: Balance, level: number): number {
  const i = Math.min(Math.max(1, level), maxCellLevel(b)) - 1;
  return b.incomePerHour[i];
}

/** Cena upgradu gridu z daného levelu, nebo null když už je na maximu. */
export function cellUpgradeCost(b: Balance, level: number): number | null {
  if (level >= maxCellLevel(b)) return null;
  return b.cellUpgradeCost[level - 1];
}

/** Cena upgradu armády z daného levelu, nebo null když je na maximu. */
export function armyUpgradeCost(b: Balance, armyLevel: number): number | null {
  if (armyLevel >= maxArmyLevel(b)) return null;
  return b.armyUpgradeCost[armyLevel - 1];
}

export function maxGarrison(b: Balance, level: number): number {
  return b.garrisonBase + b.garrisonPerLevel * (Math.max(1, level) - 1);
}

export function levelAfterCapture(b: Balance, level: number): number {
  return Math.max(1, level - b.levelLossOnCapture);
}

/**
 * Nevybraný příjem z jednoho gridu.
 * Plní se od max(poslední výběr, okamžik obsazení), nejvýše incomeCapHours hodin.
 */
export function pendingIncomeForCell(
  b: Balance,
  level: number,
  capturedAtMs: number,
  settledAtMs: number,
  nowMs: number,
): number {
  const from = Math.max(capturedAtMs, settledAtMs);
  const hours = Math.min(b.incomeCapHours, Math.max(0, (nowMs - from) / 3_600_000));
  return incomeForLevel(b, level) * hours;
}

/** Rychlost "chůze" mezi dvěma polohami s tolerancí na skoky GPS. */
export function impliedSpeedMps(distanceM: number, dtSec: number, slackM = 60): number {
  return Math.max(0, distanceM - slackM) / Math.max(1, dtSec);
}
