import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_BALANCE,
  armyUpgradeCost,
  captureSeconds,
  cellAt,
  cellId,
  cellUpgradeCost,
  cellXY,
  crateAt,
  crateWindow,
  cratesInBox,
  distanceM,
  hash3,
  impliedSpeedMps,
  incomeForLevel,
  isInCell,
  levelAfterCapture,
  maxCellLevel,
  maxGarrison,
  pendingIncomeForCell,
  type AreaSnapshot,
  type Balance,
  type CellBox,
  type CellState,
  type Crate,
  type ErrorCode,
  type Fail,
  type GameEvent,
  type GeoFix,
  type LeaderboardRow,
  type Me,
} from '@/core';
import type { CellUpdate, GameApi } from './types';

/**
 * Offline demo: celá hra běží v telefonu/prohlížeči, svět zabydlují boti.
 * Používá úplně stejná pravidla (src/core) jako server, takže se na ní dá
 * hra ladit a ukazovat bez backendu.
 */

const B = DEFAULT_BALANCE;
const STORAGE_KEY = 'gg.local.v1';
const ME_ID = 'local-player';

const BOTS: Record<string, { nickname: string; color: string; army: number }> = {
  'bot-1': { nickname: 'NeonFox', color: '#f472b6', army: 2 },
  'bot-2': { nickname: 'GridLord', color: '#fb923c', army: 3 },
  'bot-3': { nickname: 'Ventus', color: '#a3e635', army: 1 },
  'bot-4': { nickname: 'Kobra', color: '#facc15', army: 2 },
};
const BOT_IDS = Object.keys(BOTS);

interface StoredCell {
  id: number;
  ownerId: string;
  level: number;
  garrison: number;
  capturedAt: number;
  shieldUntil: number | null;
}

interface LocalState {
  v: 1;
  me: {
    nickname: string;
    color: string;
    coins: number;
    soldiers: number;
    armyLevel: number;
    settledAt: number;
    totalCaptures: number;
    lastLoc: { lng: number; lat: number; t: number } | null;
    moveLockUntil: number;
    home: { x: number; y: number } | null;
  };
  cells: Record<string, StoredCell>;
  claims: Record<string, true>;
  attempt: { cellId: number; prevOwner: string | null; startedAt: number; requiredSec: number } | null;
  events: GameEvent[];
  eventSeq: number;
  lastBotTick: number;
}

function freshState(): LocalState {
  const now = Date.now();
  return {
    v: 1,
    me: {
      nickname: 'Hráč' + String(Math.floor(Math.random() * 10000)).padStart(4, '0'),
      color: '#22d3ee',
      coins: B.startCoins,
      soldiers: B.startSoldiers,
      armyLevel: 1,
      settledAt: now,
      totalCaptures: 0,
      lastLoc: null,
      moveLockUntil: 0,
      home: null,
    },
    cells: {},
    claims: {},
    attempt: null,
    events: [],
    eventSeq: 1,
    lastBotTick: now,
  };
}

const fail = (error: ErrorCode, extra: Partial<Fail> = {}): Fail => ({ ok: false, error, ...extra });
const iso = (ms: number) => new Date(ms).toISOString();
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class LocalGameApi implements GameApi {
  readonly mode = 'offline' as const;
  private s: LocalState = freshState();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  // ---------- perzistence ----------
  private async load() {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalState;
        if (parsed?.v === 1) this.s = parsed;
      }
    } catch {
      /* první spuštění nebo poškozená data → nový stav */
    }
  }

  private save() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(this.s)).catch(() => undefined);
    }, 400);
  }

  // ---------- svět ----------
  /** Výchozí stav gridu: buď ho drží bot (deterministicky), nebo je volný. */
  private seeded(x: number, y: number): StoredCell | null {
    const home = this.s.me.home;
    if (home && Math.abs(x - home.x) <= 1 && Math.abs(y - home.y) <= 1) return null;
    const cluster = hash3(x >> 3, y >> 3, 778) % 100;
    if (cluster >= 38) return null;
    const h = hash3(x, y, 777);
    if (h % 100 >= 48) return null;
    const bot = BOT_IDS[hash3(x >> 3, y >> 3, 779) % BOT_IDS.length];
    return {
      id: cellId(x, y),
      ownerId: bot,
      level: 1 + (Math.floor(h / 100) % 3),
      garrison: Math.floor(h / 1000) % 9,
      capturedAt: Date.now() - 86_400_000,
      shieldUntil: null,
    };
  }

  private cellRaw(id: number): StoredCell | null {
    const stored = this.s.cells[id];
    if (stored) return stored.ownerId ? stored : null;
    const { x, y } = cellXY(id);
    return this.seeded(x, y);
  }

  private ownerInfo(ownerId: string) {
    if (ownerId === ME_ID) return { nickname: this.s.me.nickname, color: this.s.me.color, army: this.s.me.armyLevel };
    return BOTS[ownerId] ?? { nickname: '???', color: '#94a3b8', army: 1 };
  }

  private toState(c: StoredCell): CellState {
    const { x, y } = cellXY(c.id);
    const o = this.ownerInfo(c.ownerId);
    return {
      id: c.id,
      x,
      y,
      ownerId: c.ownerId,
      ownerName: o.nickname,
      ownerColor: o.color,
      ownerArmy: o.army,
      level: c.level,
      garrison: c.garrison,
      capturedAt: iso(c.capturedAt),
      shieldUntil: c.shieldUntil ? iso(c.shieldUntil) : null,
    };
  }

  private myCells(): StoredCell[] {
    return Object.values(this.s.cells).filter((c) => c.ownerId === ME_ID);
  }

  private pending(now = Date.now()): number {
    return this.myCells().reduce(
      (sum, c) => sum + pendingIncomeForCell(B, c.level, c.capturedAt, this.s.me.settledAt, now),
      0,
    );
  }

  private settle(now = Date.now()): number {
    const amount = this.pending(now);
    this.s.me.coins += amount;
    this.s.me.settledAt = now;
    return amount;
  }

  private meState(): Me {
    const cells = this.myCells();
    const rate = cells.reduce((s, c) => s + incomeForLevel(B, c.level), 0);
    return {
      id: ME_ID,
      nickname: this.s.me.nickname,
      color: this.s.me.color,
      coins: this.s.me.coins,
      soldiers: this.s.me.soldiers,
      armyLevel: this.s.me.armyLevel,
      cellsCount: cells.length,
      pendingIncome: this.pending(),
      incomePerHour: rate,
      pendingCap: rate * B.incomeCapHours,
      serverTime: iso(Date.now()),
    };
  }

  /** Stejná kontrola jako gg.check_fix na serveru. */
  private checkFix(f: GeoFix): ErrorCode | null {
    if (f.mocked) return 'mocked_location';
    if (!(f.accuracy <= B.maxAccuracyM)) return 'bad_accuracy';
    const now = Date.now();
    if (this.s.me.moveLockUntil > now) return 'too_fast';
    const last = this.s.me.lastLoc;
    if (last && now - last.t < 15 * 60_000) {
      const dt = Math.max(1, (now - last.t) / 1000);
      const d = distanceM(last.lng, last.lat, f.lng, f.lat);
      if (impliedSpeedMps(d, dt) > B.maxSpeedMps) {
        const need = Math.min(600, (d - 60) / B.maxSpeedMps - dt);
        this.s.me.lastLoc = { lng: f.lng, lat: f.lat, t: now };
        this.s.me.moveLockUntil = now + Math.max(5, need) * 1000;
        return 'too_fast';
      }
    }
    this.s.me.lastLoc = { lng: f.lng, lat: f.lat, t: now };
    return null;
  }

  private pushEvent(kind: GameEvent['kind'], id: number, botId: string) {
    const bot = BOTS[botId];
    this.s.events.push({
      id: this.s.eventSeq++,
      kind,
      cellId: id,
      actorName: bot?.nickname ?? null,
      actorColor: bot?.color ?? null,
      createdAt: iso(Date.now()),
    });
  }

  /** Boti občas něco obsadí, aby svět žil. */
  private botTick(box: CellBox) {
    const now = Date.now();
    if (now - this.s.lastBotTick < 75_000) return;
    this.s.lastBotTick = now;
    const r = Math.random();

    // 1) útok na hráčův grid, který sousedí s územím bota
    if (r < 0.3) {
      const targets = this.myCells().filter((c) => {
        if (c.shieldUntil && c.shieldUntil > now) return false;
        const { x, y } = cellXY(c.id);
        return [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => {
          const n = this.cellRaw(cellId(x + dx, y + dy));
          return n && n.ownerId !== ME_ID;
        });
      });
      const target = targets[Math.floor(Math.random() * targets.length)];
      if (target && target.garrison < 6) {
        const { x, y } = cellXY(target.id);
        const attacker =
          [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]
            .map(([dx, dy]) => this.cellRaw(cellId(x + dx, y + dy)))
            .find((n) => n && n.ownerId !== ME_ID)?.ownerId ?? BOT_IDS[0];
        this.settle(now);
        this.s.cells[target.id] = {
          ...target,
          ownerId: attacker,
          level: levelAfterCapture(B, target.level),
          garrison: 0,
          capturedAt: now,
          shieldUntil: now + B.shieldSec * 1000,
        };
        this.pushEvent('cell_lost', target.id, attacker);
      }
      return;
    }

    // 2) bot rozšíří území o volný grid ve výřezu (ne blízko hráče)
    if (r < 0.75) {
      const loc = this.s.me.lastLoc;
      const me = loc ? cellAt(loc.lng, loc.lat) : null;
      for (let i = 0; i < 30; i++) {
        const x = box.minX + Math.floor(Math.random() * (box.maxX - box.minX + 1));
        const y = box.minY + Math.floor(Math.random() * (box.maxY - box.minY + 1));
        if (me && Math.abs(x - me.x) <= 3 && Math.abs(y - me.y) <= 3) continue;
        const id = cellId(x, y);
        if (this.cellRaw(id)) continue;
        const neighbour = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]
          .map(([dx, dy]) => this.cellRaw(cellId(x + dx, y + dy)))
          .find((n) => n && n.ownerId !== ME_ID);
        if (!neighbour) continue;
        this.s.cells[id] = {
          id,
          ownerId: neighbour.ownerId,
          level: 1,
          garrison: 1,
          capturedAt: now,
          shieldUntil: now + B.shieldSec * 1000,
        };
        break;
      }
    }
  }

  // ---------- GameApi ----------
  async init() {
    await this.load();
    return { ok: true as const, me: this.meState(), balance: B as Balance };
  }

  async me() {
    return { ok: true as const, me: this.meState() };
  }

  async getArea(box: CellBox) {
    const loc = this.s.me.lastLoc;
    if (!this.s.me.home && loc) {
      this.s.me.home = cellAt(loc.lng, loc.lat);
    }
    this.botTick(box);
    const now = Date.now();
    const cells: CellState[] = [];
    for (let x = box.minX; x <= box.maxX; x++) {
      for (let y = box.minY; y <= box.maxY; y++) {
        const c = this.cellRaw(cellId(x, y));
        if (c) cells.push(this.toState(c));
      }
    }
    const crates = cratesInBox(B, box, now).filter((c) => !this.s.claims[c.key]);
    this.save();
    const snap: AreaSnapshot = { cells, crates, serverTime: iso(now) };
    return { ok: true as const, ...snap };
  }

  /** Zaznamená polohu bez akce (aby první obsazení nehlásilo teleport). */
  noteLocation(f: GeoFix): boolean {
    if (!this.s.me.lastLoc) this.s.me.lastLoc = { lng: f.lng, lat: f.lat, t: Date.now() };
    if (this.s.me.home) return false;
    this.s.me.home = cellAt(f.lng, f.lat);
    return true;
  }

  async startCapture(id: number, f: GeoFix) {
    await delay(60);
    const { x, y } = cellXY(id);
    const err = this.checkFix(f);
    if (err) return fail(err);
    if (!isInCell(f.lng, f.lat, x, y, B.cellEdgeToleranceM)) return fail('not_in_cell');
    const c = this.cellRaw(id);
    let req = B.neutralCaptureSec;
    if (c) {
      if (c.ownerId === ME_ID) return fail('own_cell');
      if (c.shieldUntil && c.shieldUntil > Date.now()) return fail('shielded', { shieldUntil: iso(c.shieldUntil) });
      req = captureSeconds(B, { ...c, ownerArmy: this.ownerInfo(c.ownerId).army }, this.s.me.armyLevel);
    }
    const now = Date.now();
    this.s.attempt = { cellId: id, prevOwner: c?.ownerId ?? null, startedAt: now, requiredSec: req };
    this.save();
    return { ok: true as const, cellId: id, requiredSec: req, startedAt: iso(now) };
  }

  async completeCapture(f: GeoFix) {
    await delay(60);
    const a = this.s.attempt;
    if (!a) return fail('no_capture');
    const { x, y } = cellXY(a.cellId);
    const err = this.checkFix(f);
    if (err) return fail(err);
    if (!isInCell(f.lng, f.lat, x, y, B.cellEdgeToleranceM)) {
      this.s.attempt = null;
      return fail('not_in_cell');
    }
    const c = this.cellRaw(a.cellId);
    if ((c?.ownerId ?? null) !== a.prevOwner) {
      this.s.attempt = null;
      return fail('owner_changed');
    }
    const now = Date.now();
    if (c?.shieldUntil && c.shieldUntil > now) {
      this.s.attempt = null;
      return fail('shielded', { shieldUntil: iso(c.shieldUntil) });
    }
    const elapsed = (now - a.startedAt) / 1000;
    const req = c
      ? Math.max(a.requiredSec, captureSeconds(B, { ...c, ownerArmy: this.ownerInfo(c.ownerId).army }, this.s.me.armyLevel))
      : a.requiredSec;
    if (elapsed > req + 180) {
      this.s.attempt = null;
      return fail('expired');
    }
    a.requiredSec = req;
    if (elapsed + 1 < req) {
      return fail('too_early', { requiredSec: req, elapsedSec: Math.floor(elapsed), startedAt: iso(a.startedAt) });
    }
    this.s.cells[a.cellId] = {
      id: a.cellId,
      ownerId: ME_ID,
      level: c ? levelAfterCapture(B, c.level) : 1,
      garrison: 0,
      capturedAt: now,
      shieldUntil: now + B.shieldSec * 1000,
    };
    this.s.me.totalCaptures++;
    this.s.attempt = null;
    this.save();
    return { ok: true as const, cell: this.toState(this.s.cells[a.cellId]), me: this.meState() };
  }

  async cancelCapture() {
    this.s.attempt = null;
  }

  async collectIncome() {
    const collected = this.settle();
    this.save();
    return { ok: true as const, collected, me: this.meState() };
  }

  async upgradeCell(id: number) {
    const c = this.s.cells[id];
    if (!c || c.ownerId !== ME_ID) return fail('not_owner');
    if (c.level >= maxCellLevel(B)) return fail('max_level');
    const cost = cellUpgradeCost(B, c.level)!;
    this.settle();
    if (this.s.me.coins < cost) return fail('not_enough_coins');
    this.s.me.coins -= cost;
    c.level++;
    this.save();
    return { ok: true as const, cell: this.toState(c), me: this.meState() };
  }

  async upgradeArmy() {
    const cost = armyUpgradeCost(B, this.s.me.armyLevel);
    if (cost === null) return fail('max_level');
    this.settle();
    if (this.s.me.coins < cost) return fail('not_enough_coins');
    this.s.me.coins -= cost;
    this.s.me.armyLevel++;
    this.save();
    return { ok: true as const, me: this.meState() };
  }

  async buySoldiers(count: number) {
    if (!(count >= 1 && count <= 100)) return fail('bad_input');
    const cost = B.soldierPrice * count;
    this.settle();
    if (this.s.me.coins < cost) return fail('not_enough_coins');
    this.s.me.coins -= cost;
    this.s.me.soldiers += count;
    this.save();
    return { ok: true as const, me: this.meState() };
  }

  async deploy(id: number, count: number) {
    if (!(count >= 1)) return fail('bad_input');
    const c = this.s.cells[id];
    if (!c || c.ownerId !== ME_ID) return fail('not_owner');
    if (this.s.me.soldiers < count) return fail('not_enough_soldiers');
    if (c.garrison + count > maxGarrison(B, c.level)) return fail('garrison_full');
    this.s.me.soldiers -= count;
    c.garrison += count;
    this.save();
    return { ok: true as const, cell: this.toState(c), me: this.meState() };
  }

  async withdraw(id: number, count: number, f: GeoFix) {
    if (!(count >= 1)) return fail('bad_input');
    const c = this.s.cells[id];
    if (!c || c.ownerId !== ME_ID) return fail('not_owner');
    const err = this.checkFix(f);
    if (err) return fail(err);
    const { x, y } = cellXY(id);
    if (!isInCell(f.lng, f.lat, x, y, B.cellEdgeToleranceM)) return fail('not_in_cell');
    if (c.garrison < count) return fail('not_enough_soldiers');
    c.garrison -= count;
    this.s.me.soldiers += count;
    this.save();
    return { ok: true as const, cell: this.toState(c), me: this.meState() };
  }

  async claimCrate(k: Crate, f: GeoFix) {
    await delay(60);
    if (k.window !== crateWindow(B, Date.now())) return fail('no_crate');
    const { x, y } = cellXY(k.cellId);
    const real = crateAt(B, x, y, k.window);
    if (!real) return fail('no_crate');
    const err = this.checkFix(f);
    if (err) return fail(err);
    if (distanceM(f.lng, f.lat, real.lng, real.lat) > B.crateRadiusM + Math.min(10, f.accuracy)) {
      return fail('too_far');
    }
    if (this.s.claims[real.key]) return fail('already_claimed');
    this.s.claims[real.key] = true;
    this.s.me.soldiers += real.soldiers;
    this.s.me.coins += real.coins;
    // staré záznamy beden už nejsou potřeba
    const minWindow = k.window - 2;
    for (const key of Object.keys(this.s.claims)) {
      if (Number(key.split(':')[1]) < minWindow) delete this.s.claims[key];
    }
    this.save();
    return { ok: true as const, soldiers: real.soldiers, coins: real.coins, tier: real.tier, me: this.meState() };
  }

  async setProfile(nickname: string, color: string) {
    const n = nickname.trim();
    if (n.length < 3 || n.length > 16 || !/^[0-9A-Za-zÀ-ÖØ-öø-ɏ _.\-]+$/.test(n)) return fail('bad_input');
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return fail('bad_input');
    this.s.me.nickname = n;
    this.s.me.color = color.toLowerCase();
    this.save();
    return { ok: true as const, me: this.meState() };
  }

  async leaderboard() {
    const counts = new Map<string, number>();
    for (const c of Object.values(this.s.cells)) counts.set(c.ownerId, (counts.get(c.ownerId) ?? 0) + 1);
    // boti mají "virtuální" území – ať je žebříček živý
    BOT_IDS.forEach((b, i) => counts.set(b, (counts.get(b) ?? 0) + [64, 41, 27, 12][i]));
    const rows: LeaderboardRow[] = [...counts.entries()]
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id, n], i) => {
        const o = this.ownerInfo(id);
        return { id, nickname: o.nickname, color: o.color, cellsCount: n, rank: i + 1 };
      });
    const mine = rows.find((r) => r.id === ME_ID) ?? {
      id: ME_ID,
      nickname: this.s.me.nickname,
      color: this.s.me.color,
      cellsCount: 0,
      rank: rows.length + 1,
    };
    return { ok: true as const, rows, me: mine };
  }

  async events() {
    const ev = this.s.events;
    this.s.events = [];
    if (ev.length) this.save();
    return { ok: true as const, events: ev };
  }

  async deleteAccount() {
    this.s = freshState();
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
    return { ok: true as const };
  }

  watchRegions(_regions: number[], _onUpdate: (u: CellUpdate) => void) {
    /* offline – není co sledovat */
  }
}
