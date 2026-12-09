import { create } from 'zustand';
import { createApi, LocalGameApi, type CellUpdate, type GameApi } from '@/api';
import {
  DEFAULT_BALANCE,
  boxContains,
  boxSize,
  captureSeconds,
  cellAt,
  cellId,
  cellXY,
  distanceM,
  isInCell,
  regionsInBox,
  type Balance,
  type CellBox,
  type CellState,
  type Crate,
  type ErrorCode,
  type Fail,
  type GeoFix,
  type LeaderboardRow,
  type Me,
} from '@/core';
import { formatDistance, t } from '@/i18n';
import { haptic } from '@/ui/haptics';

export type ToastKind = 'info' | 'success' | 'error' | 'reward' | 'warning';
export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

export interface CaptureUi {
  cellId: number;
  requiredSec: number;
  /** Lokální čas (ms), od kdy se počítá průběh. */
  startedAt: number;
  phase: 'starting' | 'running' | 'completing';
  enemyName: string | null;
}

export type Sheet = null | 'army' | 'ranking' | 'profile';

/** Stav, který brání obsazování (zobrazí se ve spodní liště). */
export type Blocker = null | 'accuracy' | 'speed';

interface GameState {
  api: GameApi;
  ready: boolean;
  initError: ErrorCode | null;
  balance: Balance;
  me: Me | null;
  /** Lokální čas (ms), kdy přišlo `me` – pro průběžné dopočítání pokladny. */
  meAt: number;
  /** Rozdíl serverového a lokálního času (ms). */
  clockSkew: number;
  cells: Record<number, CellState>;
  cellsVersion: number;
  crates: Crate[];
  loadedBox: CellBox | null;
  areaAt: number;
  capture: CaptureUi | null;
  cooldown: Record<number, number>;
  blocker: Blocker;
  /** Server nahlásil příliš rychlý pohyb – do té doby neobsazujeme. */
  speedLockUntil: number;
  selected: number | null;
  sheet: Sheet;
  toasts: Toast[];
  ranking: { rows: LeaderboardRow[]; me: LeaderboardRow | null } | null;

  init(): Promise<void>;
  resetApi(): void;
  ensureArea(view: CellBox, around: [number, number] | null, force?: boolean): Promise<void>;
  onFix(fix: GeoFix | null): void;
  pollEvents(): Promise<void>;
  refreshMe(): Promise<void>;
  select(id: number | null): void;
  openSheet(s: Sheet): void;
  toast(text: string, kind?: ToastKind): void;
  dismissToast(id: number): void;

  collect(): Promise<void>;
  upgradeCell(id: number): Promise<void>;
  deploy(id: number, n: number): Promise<void>;
  withdraw(id: number, n: number, fix: GeoFix | null): Promise<void>;
  upgradeArmy(): Promise<void>;
  buySoldiers(n: number): Promise<void>;
  claimCrate(key: string, fix: GeoFix | null): Promise<void>;
  setProfile(nickname: string, color: string): Promise<boolean>;
  loadRanking(): Promise<void>;
  deleteAccount(): Promise<void>;
}

const MAX_BOX = 80;
const AREA_PAD = 6;
const AREA_TTL_MS = 15_000;
const COOLDOWN_MS = 8_000;
/** Při startu se nepřesná poloha nebere – musí být lepší než tohle. */
const MIN_ACCURACY_M = DEFAULT_BALANCE.maxAccuracyM;

let toastSeq = 1;
let areaInflight = false;
let areaQueued: { view: CellBox; around: [number, number] | null } | null = null;

/** Chyby, které při automatickém obsazování nechceme ukazovat jako toast. */
const QUIET_ERRORS: ErrorCode[] = ['own_cell', 'shielded', 'too_fast', 'bad_accuracy', 'no_capture', 'network'];

function clampBox(b: CellBox, center: { x: number; y: number }): CellBox {
  const half = Math.floor(MAX_BOX / 2);
  return {
    minX: Math.max(b.minX, center.x - half),
    maxX: Math.min(b.maxX, center.x + half),
    minY: Math.max(b.minY, center.y - half),
    maxY: Math.min(b.maxY, center.y + half),
  };
}

function unionBox(a: CellBox, b: CellBox): CellBox {
  return {
    minX: Math.min(a.minX, b.minX),
    maxX: Math.max(a.maxX, b.maxX),
    minY: Math.min(a.minY, b.minY),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export const useGame = create<GameState>((set, get) => {
  const errorToast = (r: Fail) => get().toast(t(`errors.${r.error}`), 'error');

  const applyMe = (me: Me) => {
    set({ me, meAt: Date.now(), clockSkew: Date.parse(me.serverTime) - Date.now() });
  };

  const applyCell = (c: CellState) => {
    set((s) => ({ cells: { ...s.cells, [c.id]: c }, cellsVersion: s.cellsVersion + 1 }));
  };

  const onRealtime = (u: CellUpdate) => {
    if ('deleted' in u) {
      set((s) => {
        const cells = { ...s.cells };
        delete cells[u.id];
        return { cells, cellsVersion: s.cellsVersion + 1 };
      });
    } else {
      applyCell(u);
    }
  };

  async function startCapture(id: number, fix: GeoFix, known: CellState | undefined) {
    const { api, balance, me } = get();
    set({
      capture: {
        cellId: id,
        requiredSec: known
          ? captureSeconds(balance, known, me?.armyLevel ?? 1)
          : balance.neutralCaptureSec,
        startedAt: Date.now(),
        phase: 'starting',
        enemyName: known?.ownerName ?? null,
      },
    });
    const r = await api.startCapture(id, fix);
    const cur = get().capture;
    if (!cur || cur.cellId !== id) return; // mezitím zrušeno
    if (r.ok) {
      set({ capture: { ...cur, requiredSec: r.requiredSec, startedAt: Date.now(), phase: 'running' } });
      haptic.tap();
    } else {
      set((s) => ({ capture: null, cooldown: { ...s.cooldown, [id]: Date.now() + COOLDOWN_MS } }));
      if (r.error === 'shielded' && known && r.shieldUntil) applyCell({ ...known, shieldUntil: r.shieldUntil });
      if (r.error === 'too_fast') set({ speedLockUntil: Date.now() + 15_000, blocker: 'speed' });
      if (r.error === 'own_cell' || r.error === 'owner_changed') get().ensureArea(get().loadedBox!, null, true);
      if (!QUIET_ERRORS.includes(r.error)) errorToast(r);
    }
  }

  async function completeCapture(fix: GeoFix) {
    const cur = get().capture;
    if (!cur) return;
    set({ capture: { ...cur, phase: 'completing' } });
    const r = await get().api.completeCapture(fix);
    const now = get().capture;
    if (!now || now.cellId !== cur.cellId) return;
    if (r.ok) {
      applyCell(r.cell);
      applyMe(r.me);
      set({ capture: null });
      haptic.success();
      const { balance } = get();
      get().toast(
        cur.enemyName
          ? t('capture.capturedEnemy', { name: cur.enemyName })
          : t('capture.captured', { n: balance.incomePerHour[r.cell.level - 1] ?? 1 }),
        'success',
      );
      return;
    }
    if (r.error === 'too_early' && r.requiredSec) {
      const elapsedMs = (r.elapsedSec ?? 0) * 1000;
      if (r.requiredSec > cur.requiredSec) {
        get().toast(t('capture.reinforced', { s: Math.ceil(r.requiredSec - elapsedMs / 1000) }), 'warning');
        haptic.warning();
      }
      set({ capture: { ...cur, requiredSec: r.requiredSec, startedAt: Date.now() - elapsedMs, phase: 'running' } });
      return;
    }
    set((s) => ({ capture: null, cooldown: { ...s.cooldown, [cur.cellId]: Date.now() + COOLDOWN_MS } }));
    if (r.error === 'owner_changed' || r.error === 'shielded') get().ensureArea(get().loadedBox!, null, true);
    if (r.error !== 'no_capture') errorToast(r);
  }

  return {
    api: createApi(),
    ready: false,
    initError: null,
    balance: DEFAULT_BALANCE,
    me: null,
    meAt: 0,
    clockSkew: 0,
    cells: {},
    cellsVersion: 0,
    crates: [],
    loadedBox: null,
    areaAt: 0,
    capture: null,
    cooldown: {},
    blocker: null,
    speedLockUntil: 0,
    selected: null,
    sheet: null,
    toasts: [],
    ranking: null,

    async init() {
      const r = await get().api.init();
      if (!r.ok) {
        set({ initError: r.error });
        return;
      }
      applyMe(r.me);
      set({ balance: r.balance, ready: true, initError: null });
    },

    resetApi() {
      set({
        api: createApi(),
        ready: false,
        me: null,
        cells: {},
        cellsVersion: get().cellsVersion + 1,
        crates: [],
        loadedBox: null,
        capture: null,
        selected: null,
      });
    },

    async ensureArea(view, around, force = false) {
      if (!get().ready || !view) return;
      let want = view;
      if (around) {
        const c = cellAt(around[0], around[1]);
        const near = { minX: c.x - 3, maxX: c.x + 3, minY: c.y - 3, maxY: c.y + 3 };
        const u = unionBox(view, near);
        if (u.maxX - u.minX < MAX_BOX && u.maxY - u.minY < MAX_BOX) want = u;
      }
      const { loadedBox, areaAt } = get();
      const fresh = Date.now() - areaAt < AREA_TTL_MS;
      if (!force && fresh && loadedBox && boxContains(loadedBox, want)) return;
      if (areaInflight) {
        areaQueued = { view, around };
        return;
      }
      const center = { x: Math.floor((want.minX + want.maxX) / 2), y: Math.floor((want.minY + want.maxY) / 2) };
      const box = clampBox(
        { minX: want.minX - AREA_PAD, maxX: want.maxX + AREA_PAD, minY: want.minY - AREA_PAD, maxY: want.maxY + AREA_PAD },
        center,
      );
      if (boxSize(box) <= 0) return;
      areaInflight = true;
      try {
        const r = await get().api.getArea(box);
        if (r.ok) {
          const cells: Record<number, CellState> = {};
          for (const c of r.cells) cells[c.id] = c;
          set((s) => ({
            cells,
            cellsVersion: s.cellsVersion + 1,
            crates: r.crates,
            loadedBox: box,
            areaAt: Date.now(),
          }));
          get().api.watchRegions(regionsInBox(box), onRealtime);
        }
      } finally {
        areaInflight = false;
        const q = areaQueued;
        areaQueued = null;
        if (q) get().ensureArea(q.view, q.around);
      }
    },

    /** Srdce hry: volá se při každé změně polohy (a pravidelně z časovače). */
    onFix(fix) {
      const s = get();
      if (!s.ready || !s.me || !fix) return;
      const now = Date.now();
      const cap = s.capture;

      if (cap) {
        const { x, y } = cellXY(cap.cellId);
        if (!isInCell(fix.lng, fix.lat, x, y, 3)) {
          set({ capture: null });
          s.api.cancelCapture();
          s.toast(t('capture.left'), 'info');
        } else {
          if (cap.phase === 'running' && now - cap.startedAt >= cap.requiredSec * 1000) completeCapture(fix);
          return;
        }
      }

      // Může hráč vůbec obsazovat?
      let blocker: Blocker = null;
      if (fix.accuracy > MIN_ACCURACY_M) blocker = 'accuracy';
      else if ((fix.speed ?? 0) > s.balance.maxSpeedMps || s.speedLockUntil > now) blocker = 'speed';
      if (blocker !== s.blocker) set({ blocker });
      if (blocker) return;

      const here = cellAt(fix.lng, fix.lat);
      const id = cellId(here.x, here.y);
      if ((s.cooldown[id] ?? 0) > now) return;
      // Když stav gridu neznáme (není načtený), rozhodne server – náš grid jen tiše odmítne.
      const known = s.cells[id];
      if (known && known.ownerId === s.me.id) return;
      if (known?.shieldUntil && Date.parse(known.shieldUntil) > now + s.clockSkew) return;
      startCapture(id, fix, known);
    },

    async pollEvents() {
      if (!get().ready) return;
      const r = await get().api.events();
      if (!r.ok || r.events.length === 0) return;
      let lost = false;
      for (const e of r.events.slice(-3)) {
        const name = e.actorName ?? t('events.someone');
        get().toast(t(`events.${e.kind}`, { name }), e.kind === 'cell_lost' ? 'error' : 'warning');
        if (e.kind === 'cell_lost') lost = true;
      }
      haptic.warning();
      if (lost) {
        const lb = get().loadedBox;
        if (lb) get().ensureArea(lb, null, true);
        get().refreshMe();
      }
    },

    async refreshMe() {
      const r = await get().api.me();
      if (r.ok) applyMe(r.me);
    },

    select(id) {
      set({ selected: id });
    },

    openSheet(sheet) {
      set({ sheet, selected: sheet ? null : get().selected });
    },

    toast(text, kind = 'info') {
      const id = toastSeq++;
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
      setTimeout(() => get().dismissToast(id), kind === 'error' ? 4200 : 3200);
    },

    dismissToast(id) {
      set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
    },

    async collect() {
      const r = await get().api.collectIncome();
      if (!r.ok) return errorToast(r);
      applyMe(r.me);
      if (r.collected >= 1) {
        haptic.success();
        get().toast(`+${Math.floor(r.collected)} ${t('common.coins')}`, 'reward');
      }
    },

    async upgradeCell(id) {
      const r = await get().api.upgradeCell(id);
      if (!r.ok) return errorToast(r);
      applyCell(r.cell);
      applyMe(r.me);
      haptic.success();
    },

    async deploy(id, n) {
      const r = await get().api.deploy(id, n);
      if (!r.ok) return errorToast(r);
      applyCell(r.cell);
      applyMe(r.me);
      haptic.tap();
    },

    async withdraw(id, n, fix) {
      if (!fix) return;
      const r = await get().api.withdraw(id, n, fix);
      if (!r.ok) return errorToast(r);
      applyCell(r.cell);
      applyMe(r.me);
      haptic.tap();
    },

    async upgradeArmy() {
      const r = await get().api.upgradeArmy();
      if (!r.ok) return errorToast(r);
      applyMe(r.me);
      haptic.success();
    },

    async buySoldiers(n) {
      const r = await get().api.buySoldiers(n);
      if (!r.ok) return errorToast(r);
      applyMe(r.me);
      haptic.tap();
    },

    async claimCrate(key, fix) {
      const crate = get().crates.find((c) => c.key === key);
      if (!crate || !fix) return;
      const d = distanceM(fix.lng, fix.lat, crate.lng, crate.lat);
      if (d > get().balance.crateRadiusM + Math.min(10, fix.accuracy)) {
        get().toast(t('crate.tooFar', { d: formatDistance(d) }), 'info');
        return;
      }
      const r = await get().api.claimCrate(crate, fix);
      set((s) => ({ crates: s.crates.filter((c) => c.key !== key) }));
      if (!r.ok) {
        if (r.error !== 'already_claimed') errorToast(r);
        return;
      }
      applyMe(r.me);
      haptic.success();
      get().toast(
        r.coins > 0 ? t('crate.claimedCoins', { s: r.soldiers, c: r.coins }) : t('crate.claimed', { s: r.soldiers }),
        'reward',
      );
    },

    async setProfile(nickname, color) {
      const r = await get().api.setProfile(nickname, color);
      if (!r.ok) {
        get().toast(r.error === 'bad_input' ? t('profile.nicknameInvalid') : t(`errors.${r.error}`), 'error');
        return false;
      }
      applyMe(r.me);
      // barva se změnila i u mých gridů
      set((s) => {
        const cells = { ...s.cells };
        for (const c of Object.values(cells)) {
          if (c.ownerId === r.me.id) cells[c.id] = { ...c, ownerColor: r.me.color, ownerName: r.me.nickname };
        }
        return { cells, cellsVersion: s.cellsVersion + 1 };
      });
      return true;
    },

    async loadRanking() {
      const r = await get().api.leaderboard();
      if (r.ok) set({ ranking: { rows: r.rows, me: r.me } });
    },

    async deleteAccount() {
      const r = await get().api.deleteAccount();
      if (!r.ok) return errorToast(r);
      get().toast(t('profile.deleted'), 'info');
      get().resetApi();
      await get().init();
    },
  };
});

/** Lokální offline API potřebuje vědět o první poloze (aby to nebyl "teleport"). */
/** Vrací true, pokud se tím změnil stav světa (demo si nastavilo domov) a okolí je třeba načíst znovu. */
export function noteFirstFix(fix: GeoFix): boolean {
  const api = useGame.getState().api;
  return api instanceof LocalGameApi ? api.noteLocation(fix) : false;
}

/** Nevybraný příjem v pokladně (dopočítaný od posledního stažení). */
export function pendingNow(me: Me | null, meAt: number, now = Date.now()): number {
  if (!me) return 0;
  const extra = (me.incomePerHour * (now - meAt)) / 3_600_000;
  return Math.min(me.pendingCap || Infinity, me.pendingIncome + extra);
}
