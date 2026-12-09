/**
 * Testy serverové logiky (supabase/migrations) proti skutečnému PostgreSQL.
 * Spouštěj přes ../scripts/test-server.sh – ten DB připraví.
 */
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_BALANCE,
  cellAt,
  cellCenter,
  cellId,
  crateAt,
  cratesInBox,
  hash3,
  latToY,
  lngToX,
} from '../../src/core';
import type { Crate } from '../../src/core';

const db = new Client({
  host: process.env.GG_TEST_DB_HOST,
  port: Number(process.env.GG_TEST_DB_PORT ?? 54329),
  user: 'postgres',
  database: 'postgres',
});

beforeAll(async () => {
  await db.connect();
});
afterAll(async () => {
  await db.end();
});

/** Zavolá RPC jako přihlášený hráč (role authenticated, auth.uid() = uid). */
async function rpc(uid: string | null, fn: string, ...args: unknown[]): Promise<any> {
  await db.query('begin');
  try {
    if (uid) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    await db.query('set local role authenticated');
    const ph = args.map((_, i) => `$${i + 1}`).join(', ');
    const r = await db.query(`select public.${fn}(${ph}) as r`, args);
    await db.query('commit');
    return r.rows[0].r;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

async function newPlayer(): Promise<string> {
  const id = randomUUID();
  await db.query('insert into auth.users (id) values ($1)', [id]);
  const r = await rpc(id, 'gg_me');
  expect(r.ok).toBe(true);
  return id;
}

/** "Odpočinek" – smaže poslední polohu, aby se další přesun nepočítal jako teleport. */
const rest = (uid: string) =>
  db.query('update players set last_loc_at = null, move_lock_until = null where id = $1', [uid]);
const ageAttempt = (uid: string, sec: number) =>
  db.query(`update capture_attempts set started_at = started_at - make_interval(secs => $2) where player_id = $1`, [
    uid,
    sec,
  ]);
const unshield = (id: number) => db.query('update cells set shield_until = null where id = $1', [id]);

// Hráči stojí v různých částech Prahy, aby si nepřekáželi
let base = 0;
function freshSpot(): { x: number; y: number; id: number; lng: number; lat: number } {
  base += 7;
  const c = cellAt(14.38, 50.07);
  const x = c.x + base;
  const y = c.y + base;
  const [lng, lat] = cellCenter(x, y);
  return { x, y, id: cellId(x, y), lng, lat };
}

async function captureNeutral(uid: string, spot: { id: number; lng: number; lat: number }) {
  const s = await rpc(uid, 'gg_start_capture', spot.id, spot.lng, spot.lat, 10, false);
  expect(s).toMatchObject({ ok: true, requiredSec: 5 });
  await ageAttempt(uid, 6);
  const c = await rpc(uid, 'gg_complete_capture', spot.lng, spot.lat, 10, false);
  expect(c.ok).toBe(true);
  return c;
}

describe('shared math (SQL == TypeScript)', () => {
  it('config matches DEFAULT_BALANCE', async () => {
    const r = await db.query('select public.gg_config() as c');
    expect(r.rows[0].c).toEqual(DEFAULT_BALANCE);
  });

  it('hash3 matches', async () => {
    const vectors: [number, number, number][] = [
      [0, 0, 0],
      [1, 2, 3],
      [140000, 87000, 980000],
      [262143, 262143, 4294967295],
    ];
    for (let i = 0; i < 300; i++) {
      vectors.push([(i * 7919) % 262144, (i * 104729) % 262144, (i * 2654435761) % 4294967296]);
    }
    const r = await db.query(
      `select gg.hash3(a, b, c)::text as h from unnest($1::bigint[], $2::bigint[], $3::bigint[]) as t(a, b, c)`,
      [vectors.map((v) => v[0]), vectors.map((v) => v[1]), vectors.map((v) => v[2])],
    );
    expect(r.rows.map((row) => Number(row.h))).toEqual(vectors.map((v) => hash3(...v)));
  });

  it('grid coordinates match', async () => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 200; i++) pts.push([-179 + ((i * 37.77) % 358), -80 + ((i * 13.13) % 160)]);
    const r = await db.query(
      `select gg.lng_to_x(lng) as x, gg.lat_to_y(lat) as y from unnest($1::float8[], $2::float8[]) as t(lng, lat)`,
      [pts.map((p) => p[0]), pts.map((p) => p[1])],
    );
    expect(r.rows.map((row) => [row.x, row.y])).toEqual(pts.map(([lng, lat]) => [lngToX(lng), latToY(lat)]));
  });

  it('crates match', async () => {
    const c = cellAt(14.42, 50.08);
    const w = 980_123;
    const r = await db.query(
      `select gx, gy, k.* from generate_series($1::int, $1::int + 30) gx
         cross join generate_series($2::int, $2::int + 30) gy
         cross join lateral gg.crate_at(gx, gy, $3) k order by gx, gy`,
      [c.x, c.y, w],
    );
    const ts: Crate[] = [];
    for (let x = c.x; x <= c.x + 30; x++)
      for (let y = c.y; y <= c.y + 30; y++) {
        const k = crateAt(DEFAULT_BALANCE, x, y, w);
        if (k) ts.push(k);
      }
    expect(r.rows.length).toBe(ts.length);
    expect(r.rows.length).toBeGreaterThan(20);
    r.rows.forEach((row, i) => {
      expect(row.tier).toBe(ts[i].tier);
      expect(row.soldiers).toBe(ts[i].soldiers);
      expect(row.coins).toBe(ts[i].coins);
      expect(row.lng).toBeCloseTo(ts[i].lng, 9);
      expect(row.lat).toBeCloseTo(ts[i].lat, 9);
    });
  });
});

describe('auth & permissions', () => {
  it('requires login', async () => {
    expect(await rpc(null, 'gg_me')).toEqual({ ok: false, error: 'not_authenticated' });
  });

  it('anon role cannot call game RPCs nor read tables', async () => {
    await db.query('begin');
    await db.query('set local role anon');
    await expect(db.query('select public.gg_me()')).rejects.toThrow(/permission denied/);
    await db.query('rollback');
    await db.query('begin');
    await db.query('set local role authenticated');
    await expect(db.query('select * from public.cells')).rejects.toThrow(/permission denied/);
    await db.query('rollback');
    await db.query('begin');
    await db.query('set local role authenticated');
    await expect(db.query('select gg.hash3(1,2,3)')).rejects.toThrow(/permission denied/);
    await db.query('rollback');
  });

  it('new player gets starting resources', async () => {
    const uid = await newPlayer();
    const r = await rpc(uid, 'gg_me');
    expect(r.me).toMatchObject({ coins: 10, soldiers: 5, armyLevel: 1, cellsCount: 0, pendingIncome: 0 });
    expect(r.me.nickname).toMatch(/^Hráč\d{4}$/);
  });
});

describe('capturing', () => {
  it('neutral cell: 5 s, must stay in the cell', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    const start = await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    expect(start).toMatchObject({ ok: true, cellId: s.id, requiredSec: 5 });

    const early = await rpc(a, 'gg_complete_capture', s.lng, s.lat, 10, false);
    expect(early).toMatchObject({ ok: false, error: 'too_early', requiredSec: 5 });

    await ageAttempt(a, 6);
    const done = await rpc(a, 'gg_complete_capture', s.lng, s.lat, 10, false);
    expect(done.ok).toBe(true);
    expect(done.cell).toMatchObject({ id: s.id, ownerId: a, level: 1, garrison: 0 });
    expect(done.me.cellsCount).toBe(1);
    expect(done.me.incomePerHour).toBe(1);
  });

  it('leaving the cell cancels the capture', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    await ageAttempt(a, 6);
    await rest(a);
    const [lng, lat] = cellCenter(s.x + 1, s.y);
    const r = await rpc(a, 'gg_complete_capture', lng, lat, 10, false);
    expect(r).toEqual({ ok: false, error: 'not_in_cell' });
    expect(await rpc(a, 'gg_complete_capture', s.lng, s.lat, 10, false)).toEqual({ ok: false, error: 'no_capture' });
  });

  it('rejects positions outside the cell, fake GPS and poor accuracy', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    const [lng, lat] = cellCenter(s.x + 2, s.y);
    expect(await rpc(a, 'gg_start_capture', s.id, lng, lat, 10, false)).toEqual({ ok: false, error: 'not_in_cell' });
    expect(await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 10, true)).toEqual({
      ok: false,
      error: 'mocked_location',
    });
    expect(await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 120, false)).toEqual({
      ok: false,
      error: 'bad_accuracy',
    });
  });

  it('detects teleporting and locks movement for a while', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    await db.query(`update players set last_loc_at = now() - interval '60 seconds' where id = $1`, [a]);
    const far = freshSpot();
    const [lng, lat] = cellCenter(far.x + 100, far.y); // ~10 km
    const t = await rpc(a, 'gg_start_capture', cellId(far.x + 100, far.y), lng, lat, 10, false);
    expect(t).toEqual({ ok: false, error: 'too_fast' });
    // i následující pokus (už na novém místě) je chvíli zamčený
    const t2 = await rpc(a, 'gg_start_capture', cellId(far.x + 100, far.y), lng, lat, 10, false);
    expect(t2).toEqual({ ok: false, error: 'too_fast' });
  });

  it('enemy cell: shield, defense time, reinforcement, transfer', async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);

    // B nemůže hned – grid je chráněný
    const sh = await rpc(b, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    expect(sh).toMatchObject({ ok: false, error: 'shielded' });
    await unshield(s.id);

    const st = await rpc(b, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    expect(st).toMatchObject({ ok: true, requiredSec: 15 });

    // A mezitím na dálku pošle 5 vojáků → útok trvá déle
    const dep = await rpc(a, 'gg_deploy', s.id, 5);
    expect(dep).toMatchObject({ ok: true, cell: { garrison: 5 }, me: { soldiers: 0 } });

    await ageAttempt(b, 16);
    const early = await rpc(b, 'gg_complete_capture', s.lng, s.lat, 10, false);
    expect(early).toMatchObject({ ok: false, error: 'too_early', requiredSec: 35 });

    await ageAttempt(b, 20);
    const done = await rpc(b, 'gg_complete_capture', s.lng, s.lat, 10, false);
    expect(done.ok).toBe(true);
    expect(done.cell).toMatchObject({ ownerId: b, garrison: 0, level: 1 });

    const me = await rpc(a, 'gg_me');
    expect(me.me.cellsCount).toBe(0);
    const ev = await rpc(a, 'gg_events');
    expect(ev.events.map((e: any) => e.kind)).toEqual(['cell_attacked', 'cell_lost']);
    expect((await rpc(a, 'gg_events')).events).toEqual([]);
  });

  it('cannot capture own cell; second capturer of a neutral cell loses the race', async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    const s = freshSpot();
    await rpc(b, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    await captureNeutral(a, s);
    expect(await rpc(a, 'gg_start_capture', s.id, s.lng, s.lat, 10, false)).toEqual({ ok: false, error: 'own_cell' });
    await ageAttempt(b, 10);
    expect(await rpc(b, 'gg_complete_capture', s.lng, s.lat, 10, false)).toEqual({
      ok: false,
      error: 'owner_changed',
    });
  });

  it('upgraded cells lose a level when captured', async () => {
    const a = await newPlayer();
    const b = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    await db.query('update players set coins = 1000 where id = $1', [a]);
    await rpc(a, 'gg_upgrade_cell', s.id);
    await rpc(a, 'gg_upgrade_cell', s.id);
    await unshield(s.id);
    const st = await rpc(b, 'gg_start_capture', s.id, s.lng, s.lat, 10, false);
    expect(st.requiredSec).toBe(15 + 2 * 15);
    await ageAttempt(b, 50);
    const done = await rpc(b, 'gg_complete_capture', s.lng, s.lat, 10, false);
    expect(done.cell.level).toBe(2);
  });
});

describe('economy', () => {
  it('income accrues per hour and is collected', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    await db.query(`update cells set captured_at = now() - interval '2 hours' where id = $1`, [s.id]);
    await db.query(`update players set income_settled_at = now() - interval '3 hours' where id = $1`, [a]);
    const me = await rpc(a, 'gg_me');
    expect(me.me.pendingIncome).toBeCloseTo(2, 2);
    expect(me.me.pendingCap).toBe(24);
    const col = await rpc(a, 'gg_collect_income');
    expect(col.collected).toBeCloseTo(2, 2);
    expect(col.me.coins).toBeCloseTo(12, 2);
    expect(col.me.pendingIncome).toBe(0);
  });

  it('income is capped at 24 h', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    await db.query(`update cells set captured_at = now() - interval '5 days' where id = $1`, [s.id]);
    await db.query(`update players set income_settled_at = now() - interval '5 days' where id = $1`, [a]);
    expect((await rpc(a, 'gg_me')).me.pendingIncome).toBe(24);
  });

  it('cell upgrades cost coins and raise income', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    await db.query('update players set coins = 5 where id = $1', [a]);
    expect(await rpc(a, 'gg_upgrade_cell', s.id)).toEqual({ ok: false, error: 'not_enough_coins' });
    await db.query('update players set coins = 1000 where id = $1', [a]);
    for (const lvl of [2, 3, 4, 5]) {
      const r = await rpc(a, 'gg_upgrade_cell', s.id);
      expect(r.cell.level).toBe(lvl);
    }
    expect(await rpc(a, 'gg_upgrade_cell', s.id)).toEqual({ ok: false, error: 'max_level' });
    const me = (await rpc(a, 'gg_me')).me;
    expect(me.coins).toBeCloseTo(1000 - 10 - 25 - 60 - 150, 1);
    expect(me.incomePerHour).toBe(8);
    const b = await newPlayer();
    expect(await rpc(b, 'gg_upgrade_cell', s.id)).toEqual({ ok: false, error: 'not_owner' });
  });

  it('army upgrades and soldier purchases', async () => {
    const a = await newPlayer();
    expect(await rpc(a, 'gg_upgrade_army')).toEqual({ ok: false, error: 'not_enough_coins' });
    await db.query('update players set coins = 100 where id = $1', [a]);
    const up = await rpc(a, 'gg_upgrade_army');
    expect(up.me).toMatchObject({ armyLevel: 2, coins: 70 });
    const buy = await rpc(a, 'gg_buy_soldiers', 10);
    expect(buy.me).toMatchObject({ soldiers: 15, coins: 40 });
    expect(await rpc(a, 'gg_buy_soldiers', 0)).toEqual({ ok: false, error: 'bad_input' });
    expect(await rpc(a, 'gg_buy_soldiers', 100)).toEqual({ ok: false, error: 'not_enough_coins' });
  });

  it('garrison limits and withdrawing on site', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    await db.query('update players set soldiers = 50 where id = $1', [a]);
    expect(await rpc(a, 'gg_deploy', s.id, 21)).toEqual({ ok: false, error: 'garrison_full' });
    expect((await rpc(a, 'gg_deploy', s.id, 20)).cell.garrison).toBe(20);
    expect(await rpc(a, 'gg_deploy', s.id, 100)).toEqual({ ok: false, error: 'not_enough_soldiers' });

    await rest(a);
    const [lng, lat] = cellCenter(s.x + 3, s.y);
    expect(await rpc(a, 'gg_withdraw', s.id, 5, lng, lat, 10, false)).toEqual({ ok: false, error: 'not_in_cell' });
    await rest(a);
    const w = await rpc(a, 'gg_withdraw', s.id, 5, s.lng, s.lat, 10, false);
    expect(w).toMatchObject({ ok: true, cell: { garrison: 15 }, me: { soldiers: 35 } });
  });
});

describe('crates & area', () => {
  it('claims a crate once, only when close', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    const box = { minX: s.x - 15, maxX: s.x + 15, minY: s.y - 15, maxY: s.y + 15 };
    const crates = cratesInBox(DEFAULT_BALANCE, box, Date.now());
    expect(crates.length).toBeGreaterThan(0);
    const k = crates[0];

    // server vidí stejné bedny
    const area = await rpc(a, 'gg_get_area', box.minX, box.minY, box.maxX, box.maxY);
    expect(area.ok).toBe(true);
    expect(area.crates.map((c: any) => c.key).sort()).toEqual(crates.map((c) => c.key).sort());

    await rest(a);
    const farLat = k.lat + 0.003; // ~330 m
    expect(await rpc(a, 'gg_claim_crate', k.cellId, k.window, k.lng, farLat, 10, false)).toEqual({
      ok: false,
      error: 'too_far',
    });
    await rest(a);
    const ok = await rpc(a, 'gg_claim_crate', k.cellId, k.window, k.lng, k.lat + 0.0002, 10, false);
    expect(ok).toMatchObject({ ok: true, soldiers: k.soldiers, coins: k.coins });
    expect(ok.me.soldiers).toBe(5 + k.soldiers);
    expect(await rpc(a, 'gg_claim_crate', k.cellId, k.window, k.lng, k.lat, 10, false)).toEqual({
      ok: false,
      error: 'already_claimed',
    });
    expect(await rpc(a, 'gg_claim_crate', k.cellId, k.window - 1, k.lng, k.lat, 10, false)).toEqual({
      ok: false,
      error: 'no_crate',
    });

    const area2 = await rpc(a, 'gg_get_area', box.minX, box.minY, box.maxX, box.maxY);
    expect(area2.crates.find((c: any) => c.key === k.key)).toBeUndefined();
    // jiný hráč bednu pořád vidí
    const b = await newPlayer();
    const area3 = await rpc(b, 'gg_get_area', box.minX, box.minY, box.maxX, box.maxY);
    expect(area3.crates.find((c: any) => c.key === k.key)).toBeDefined();
  });

  it('area returns owned cells and validates the box', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    const area = await rpc(a, 'gg_get_area', s.x - 2, s.y - 2, s.x + 2, s.y + 2);
    expect(area.cells).toHaveLength(1);
    expect(area.cells[0]).toMatchObject({ id: s.id, ownerId: a, level: 1 });
    expect(await rpc(a, 'gg_get_area', 0, 0, 200, 200)).toEqual({ ok: false, error: 'bad_input' });
  });
});

describe('profile, leaderboard, account', () => {
  it('validates profile changes', async () => {
    const a = await newPlayer();
    expect((await rpc(a, 'gg_set_profile', 'Pepa_01', '#22D3EE')).me).toMatchObject({
      nickname: 'Pepa_01',
      color: '#22d3ee',
    });
    expect(await rpc(a, 'gg_set_profile', 'ab', '#22d3ee')).toEqual({ ok: false, error: 'bad_input' });
    expect(await rpc(a, 'gg_set_profile', 'Pepa<script>', '#22d3ee')).toEqual({ ok: false, error: 'bad_input' });
    expect(await rpc(a, 'gg_set_profile', 'Pepa', 'red')).toEqual({ ok: false, error: 'bad_input' });
    expect((await rpc(a, 'gg_set_profile', 'Žluťoučký kůň', '#a3e635')).ok).toBe(true);
  });

  it('ranks players by cells', async () => {
    const a = await newPlayer();
    const s1 = freshSpot();
    const s2 = freshSpot();
    await captureNeutral(a, s1);
    await rest(a);
    await captureNeutral(a, s2);
    const lb = await rpc(a, 'gg_leaderboard', 10);
    expect(lb.ok).toBe(true);
    expect(lb.me.cellsCount).toBe(2);
    const counts = lb.rows.map((r: any) => r.cellsCount);
    expect(counts).toEqual([...counts].sort((x, y) => y - x));
  });

  it('deleting the account removes the player and their cells', async () => {
    const a = await newPlayer();
    const s = freshSpot();
    await captureNeutral(a, s);
    expect(await rpc(a, 'gg_delete_account')).toEqual({ ok: true });
    const r = await db.query('select count(*)::int as n from cells where id = $1', [s.id]);
    expect(r.rows[0].n).toBe(0);
    const u = await db.query('select count(*)::int as n from auth.users where id = $1', [a]);
    expect(u.rows[0].n).toBe(0);
  });
});
