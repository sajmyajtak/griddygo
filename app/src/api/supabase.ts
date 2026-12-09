import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import {
  DEFAULT_BALANCE,
  type AreaSnapshot,
  type Balance,
  type CellBox,
  type CellState,
  type CompleteCaptureOk,
  type Crate,
  type CrateTier,
  type GameEvent,
  type GeoFix,
  type LeaderboardRow,
  type Me,
  type Result,
  type StartCaptureOk,
} from '@/core';
import type { CellUpdate, GameApi } from './types';

/** Online hra – veškerá pravidla běží na serveru (supabase/migrations). */
export class SupabaseGameApi implements GameApi {
  readonly mode = 'online' as const;
  private sb: SupabaseClient;
  private channels = new Map<number, RealtimeChannel>();

  constructor(url: string, key: string) {
    this.sb = createClient(url, key, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    if (Platform.OS !== 'web') {
      // Na mobilu obnovuj token jen když je appka v popředí (doporučení Supabase)
      AppState.addEventListener('change', (s) => {
        if (s === 'active') this.sb.auth.startAutoRefresh();
        else this.sb.auth.stopAutoRefresh();
      });
    }
  }

  private async call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
    try {
      const { data, error } = await this.sb.rpc(fn, args);
      if (error) {
        console.warn(`[gg] ${fn}`, error.message);
        return { ok: false, error: 'network' };
      }
      return data as Result<T>;
    } catch (e) {
      console.warn(`[gg] ${fn}`, e);
      return { ok: false, error: 'network' };
    }
  }

  async init() {
    try {
      const { data } = await this.sb.auth.getSession();
      if (!data.session) {
        // Hráč začne jako host (anonymní účet). Později jde propojit s Apple/Google účtem.
        const { error } = await this.sb.auth.signInAnonymously();
        if (error) {
          console.warn('[gg] anonymous sign-in failed', error.message);
          return { ok: false as const, error: 'not_authenticated' as const };
        }
      }
    } catch {
      return { ok: false as const, error: 'network' as const };
    }
    let balance: Balance = DEFAULT_BALANCE;
    const cfg = await this.sb.rpc('gg_config');
    if (!cfg.error && cfg.data) balance = { ...DEFAULT_BALANCE, ...(cfg.data as Partial<Balance>) };
    const me = await this.me();
    if (!me.ok) return me;
    return { ok: true as const, me: me.me, balance };
  }

  me() {
    return this.call<{ me: Me }>('gg_me');
  }

  getArea(b: CellBox) {
    return this.call<AreaSnapshot>('gg_get_area', {
      p_min_x: b.minX,
      p_min_y: b.minY,
      p_max_x: b.maxX,
      p_max_y: b.maxY,
    });
  }

  startCapture(cellId: number, f: GeoFix) {
    return this.call<StartCaptureOk>('gg_start_capture', {
      p_cell: cellId,
      p_lng: f.lng,
      p_lat: f.lat,
      p_accuracy: f.accuracy,
      p_mocked: !!f.mocked,
    });
  }

  completeCapture(f: GeoFix) {
    return this.call<CompleteCaptureOk>('gg_complete_capture', {
      p_lng: f.lng,
      p_lat: f.lat,
      p_accuracy: f.accuracy,
      p_mocked: !!f.mocked,
    });
  }

  async cancelCapture() {
    await this.call('gg_cancel_capture');
  }

  collectIncome() {
    return this.call<{ collected: number; me: Me }>('gg_collect_income');
  }

  upgradeCell(cellId: number) {
    return this.call<{ cell: CellState; me: Me }>('gg_upgrade_cell', {
      p_cell: cellId,
    });
  }

  upgradeArmy() {
    return this.call<{ me: Me }>('gg_upgrade_army');
  }

  buySoldiers(count: number) {
    return this.call<{ me: Me }>('gg_buy_soldiers', { p_count: count });
  }

  deploy(cellId: number, count: number) {
    return this.call<{ cell: CellState; me: Me }>('gg_deploy', {
      p_cell: cellId,
      p_count: count,
    });
  }

  withdraw(cellId: number, count: number, f: GeoFix) {
    return this.call<{ cell: CellState; me: Me }>('gg_withdraw', {
      p_cell: cellId,
      p_count: count,
      p_lng: f.lng,
      p_lat: f.lat,
      p_accuracy: f.accuracy,
      p_mocked: !!f.mocked,
    });
  }

  claimCrate(c: Crate, f: GeoFix) {
    return this.call<{
      soldiers: number;
      coins: number;
      tier: CrateTier;
      me: Me;
    }>('gg_claim_crate', {
      p_cell: c.cellId,
      p_window: c.window,
      p_lng: f.lng,
      p_lat: f.lat,
      p_accuracy: f.accuracy,
      p_mocked: !!f.mocked,
    });
  }

  setProfile(nickname: string, color: string) {
    return this.call<{ me: Me }>('gg_set_profile', { p_nickname: nickname, p_color: color });
  }

  leaderboard() {
    return this.call<{ rows: LeaderboardRow[]; me: LeaderboardRow | null }>(
      'gg_leaderboard',
      { p_limit: 50 },
    );
  }

  events() {
    return this.call<{ events: GameEvent[] }>('gg_events');
  }

  async deleteAccount() {
    const r = await this.call('gg_delete_account');
    if (r.ok) await this.sb.auth.signOut().catch(() => undefined);
    return r;
  }

  watchRegions(regions: number[], onUpdate: (u: CellUpdate) => void) {
    const want = new Set(regions);
    for (const [r, ch] of this.channels) {
      if (!want.has(r)) {
        this.sb.removeChannel(ch);
        this.channels.delete(r);
      }
    }
    for (const r of want) {
      if (this.channels.has(r)) continue;
      const ch = this.sb
        .channel(`region:${r}`)
        .on('broadcast', { event: 'cell' }, (msg) => onUpdate(msg.payload as CellUpdate))
        .subscribe();
      this.channels.set(r, ch);
    }
  }
}
