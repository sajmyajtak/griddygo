/**
 * Herní balanc – všechna čísla na jednom místě.
 *
 * DŮLEŽITÉ: Server (supabase/migrations/*_griddygo_init.sql → funkce gg_config())
 * má stejné hodnoty a je zdrojem pravdy. Klient si při přihlášení stáhne
 * konfiguraci ze serveru; tyto hodnoty se použijí v offline/demo režimu
 * a jako výchozí. Když měníš čísla, změň je na obou místech
 * (test „config matches DEFAULT_BALANCE“ v `tests/server/supabase.test.ts` hlídá, že se shodují).
 */
export interface Balance {
  /** Sekundy potřebné k obsazení šedého (neutrálního) gridu. */
  neutralCaptureSec: number;
  /** Základní čas obsazení cizího gridu (level 1, bez posádky). */
  enemyBaseSec: number;
  /** Přídavek za každý level gridu nad 1. */
  levelSec: number;
  /** Přídavek za každého vojáka v posádce (násobeno silou armády obránce). */
  soldierSec: number;
  /** O kolik každá úroveň armády zvyšuje sílu (0.15 = +15 % za level). */
  armyStep: number;
  minCaptureSec: number;
  maxCaptureSec: number;
  /** Příjem coinů za hodinu podle levelu gridu (index 0 = level 1). */
  incomePerHour: number[];
  /** Cena upgradu gridu na další level (index 0 = z levelu 1 na 2). */
  cellUpgradeCost: number[];
  /** Cena upgradu armády (index 0 = z levelu 1 na 2). */
  armyUpgradeCost: number[];
  /** Cena jednoho vojáka v coinech. */
  soldierPrice: number;
  /** Max. posádka gridu = base + perLevel * (level - 1). */
  garrisonBase: number;
  garrisonPerLevel: number;
  /** Pokladna se plní maximálně tolik hodin (pak je potřeba vybrat). */
  incomeCapHours: number;
  /** Ochrana gridu po obsazení (s). */
  shieldSec: number;
  /** O kolik levelů grid klesne, když ho někdo převezme. */
  levelLossOnCapture: number;
  /** Bedny: délka okna (s), šance na bednu v gridu (promile), dosah sebrání (m). */
  crateWindowSec: number;
  crateChancePermille: number;
  crateRadiusM: number;
  /** Anti-cheat: max. rychlost pohybu (m/s) a tolerance GPS. */
  maxSpeedMps: number;
  maxAccuracyM: number;
  cellEdgeToleranceM: number;
  /** Startovní suroviny nového hráče. */
  startCoins: number;
  startSoldiers: number;
}

export const DEFAULT_BALANCE: Balance = {
  neutralCaptureSec: 5,
  enemyBaseSec: 15,
  levelSec: 15,
  soldierSec: 4,
  armyStep: 0.15,
  minCaptureSec: 8,
  maxCaptureSec: 600,
  incomePerHour: [1, 2, 3, 5, 8],
  cellUpgradeCost: [10, 25, 60, 150],
  armyUpgradeCost: [30, 60, 120, 200, 320, 500, 750, 1100, 1600],
  soldierPrice: 3,
  garrisonBase: 20,
  garrisonPerLevel: 10,
  incomeCapHours: 24,
  shieldSec: 600,
  levelLossOnCapture: 1,
  crateWindowSec: 1800,
  crateChancePermille: 70,
  crateRadiusM: 40,
  maxSpeedMps: 9,
  maxAccuracyM: 50,
  cellEdgeToleranceM: 8,
  startCoins: 10,
  startSoldiers: 5,
};

export const maxCellLevel = (b: Balance) => b.incomePerHour.length;
export const maxArmyLevel = (b: Balance) => b.armyUpgradeCost.length + 1;
