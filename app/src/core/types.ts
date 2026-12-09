/** Stav jednoho obsazeného gridu (neutrální gridy se neposílají vůbec). */
export interface CellState {
  id: number;
  x: number;
  y: number;
  ownerId: string;
  ownerName: string;
  ownerColor: string;
  /** Úroveň armády majitele – ovlivňuje obranu posádky. */
  ownerArmy: number;
  level: number;
  garrison: number;
  /** ISO čas obsazení. */
  capturedAt: string;
  /** ISO čas konce ochrany (nebo null). */
  shieldUntil: string | null;
}

export type CrateTier = 'common' | 'rare' | 'epic';

export interface Crate {
  /** `${cellId}:${window}` */
  key: string;
  cellId: number;
  window: number;
  lng: number;
  lat: number;
  tier: CrateTier;
  soldiers: number;
  coins: number;
  /** ISO čas zmizení bedny. */
  expiresAt: string;
}

export interface Me {
  id: string;
  nickname: string;
  color: string;
  coins: number;
  soldiers: number;
  armyLevel: number;
  cellsCount: number;
  /** Nevybraný příjem v pokladně v okamžiku `serverTime`. */
  pendingIncome: number;
  /** Aktuální rychlost plnění pokladny (coiny / h). */
  incomePerHour: number;
  /** Kolik coinů se maximálně vejde do pokladny (cap). */
  pendingCap: number;
  serverTime: string;
}

export interface AreaSnapshot {
  cells: CellState[];
  crates: Crate[];
  serverTime: string;
}

export interface GeoFix {
  lng: number;
  lat: number;
  /** Přesnost v metrech. */
  accuracy: number;
  /** Rychlost m/s (pokud je známá). */
  speed?: number | null;
  /** Je poloha podvržená (fake GPS)? */
  mocked?: boolean;
  /** Unix ms. */
  timestamp: number;
}

export interface LeaderboardRow {
  id: string;
  nickname: string;
  color: string;
  cellsCount: number;
  rank: number;
}

export interface GameEvent {
  id: number;
  kind: 'cell_lost' | 'cell_attacked';
  cellId: number;
  actorName: string | null;
  actorColor: string | null;
  createdAt: string;
}

/** Kódy chyb vracené serverem; klient je překládá (i18n `errors.*`). */
export type ErrorCode =
  | 'not_authenticated'
  | 'not_in_cell'
  | 'bad_accuracy'
  | 'mocked_location'
  | 'too_fast'
  | 'own_cell'
  | 'shielded'
  | 'no_capture'
  | 'too_early'
  | 'expired'
  | 'owner_changed'
  | 'not_owner'
  | 'max_level'
  | 'not_enough_coins'
  | 'not_enough_soldiers'
  | 'garrison_full'
  | 'no_crate'
  | 'too_far'
  | 'already_claimed'
  | 'bad_input'
  | 'network'
  | 'unknown';

export interface Fail {
  ok: false;
  error: ErrorCode;
  /** too_early: kolik sekund je teď potřeba (obránce mohl posílit). */
  requiredSec?: number;
  elapsedSec?: number;
  startedAt?: string;
  /** shielded: do kdy je grid chráněný. */
  shieldUntil?: string;
}

export type Result<T = object> = ({ ok: true } & T) | Fail;

export interface StartCaptureOk {
  cellId: number;
  requiredSec: number;
  startedAt: string;
}

export interface CompleteCaptureOk {
  cell: CellState;
  me: Me;
}

/** Když obránce během útoku posílí posádku, prodlouží se potřebný čas. */
export interface ReinforcedInfo {
  requiredSec: number;
}
