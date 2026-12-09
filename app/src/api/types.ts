import type {
  AreaSnapshot,
  Balance,
  CellBox,
  CellState,
  CompleteCaptureOk,
  Crate,
  CrateTier,
  GameEvent,
  GeoFix,
  LeaderboardRow,
  Me,
  Result,
  StartCaptureOk,
} from '@/core';

export type CellUpdate = CellState | { id: number; deleted: true };

/**
 * Rozhraní mezi hrou a serverem. Existují dvě implementace:
 * - SupabaseGameApi – skutečná online hra
 * - LocalGameApi    – offline demo s boty (když není nastavený server)
 */
export interface GameApi {
  readonly mode: 'online' | 'offline';
  init(): Promise<Result<{ me: Me; balance: Balance }>>;
  me(): Promise<Result<{ me: Me }>>;
  getArea(box: CellBox): Promise<Result<AreaSnapshot>>;
  startCapture(cellId: number, fix: GeoFix): Promise<Result<StartCaptureOk>>;
  completeCapture(fix: GeoFix): Promise<Result<CompleteCaptureOk>>;
  cancelCapture(): Promise<void>;
  collectIncome(): Promise<Result<{ collected: number; me: Me }>>;
  upgradeCell(cellId: number): Promise<Result<{ cell: CellState; me: Me }>>;
  upgradeArmy(): Promise<Result<{ me: Me }>>;
  buySoldiers(count: number): Promise<Result<{ me: Me }>>;
  deploy(cellId: number, count: number): Promise<Result<{ cell: CellState; me: Me }>>;
  withdraw(cellId: number, count: number, fix: GeoFix): Promise<Result<{ cell: CellState; me: Me }>>;
  claimCrate(
    crate: Crate,
    fix: GeoFix,
  ): Promise<Result<{ soldiers: number; coins: number; tier: CrateTier; me: Me }>>;
  setProfile(nickname: string, color: string): Promise<Result<{ me: Me }>>;
  leaderboard(): Promise<Result<{ rows: LeaderboardRow[]; me: LeaderboardRow | null }>>;
  events(): Promise<Result<{ events: GameEvent[] }>>;
  deleteAccount(): Promise<Result>;
  /** Nastaví, které regiony se mají sledovat v reálném čase (jen online). */
  watchRegions(regions: number[], onUpdate: (u: CellUpdate) => void): void;
}
