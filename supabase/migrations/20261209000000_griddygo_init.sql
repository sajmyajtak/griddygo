-- =====================================================================
--  GriddyGo – databáze a herní logika (Supabase / PostgreSQL)
--
--  Veškerá pravidla hry běží tady na serveru (funkce gg_*), klient jen
--  posílá svou polohu a záměr. Díky tomu se nedá podvádět úpravou appky.
--
--  Schéma `gg`     – interní pomocné funkce (nejsou vystavené přes API)
--  Schéma `public` – tabulky + RPC funkce volané z appky
-- =====================================================================

create schema if not exists gg;

-- ---------------------------------------------------------------------
--  Konfigurace / balanc  (musí odpovídat app/src/core/balance.ts)
-- ---------------------------------------------------------------------
create or replace function public.gg_config()
returns jsonb
language sql immutable
as $$
  select jsonb_build_object(
    'neutralCaptureSec', 5,
    'enemyBaseSec', 15,
    'levelSec', 15,
    'soldierSec', 4,
    'armyStep', 0.15,
    'minCaptureSec', 8,
    'maxCaptureSec', 600,
    'incomePerHour', jsonb_build_array(1, 2, 3, 5, 8),
    'cellUpgradeCost', jsonb_build_array(10, 25, 60, 150),
    'armyUpgradeCost', jsonb_build_array(30, 60, 120, 200, 320, 500, 750, 1100, 1600),
    'soldierPrice', 3,
    'garrisonBase', 20,
    'garrisonPerLevel', 10,
    'incomeCapHours', 24,
    'shieldSec', 600,
    'levelLossOnCapture', 1,
    'crateWindowSec', 1800,
    'crateChancePermille', 70,
    'crateRadiusM', 40,
    'maxSpeedMps', 9,
    'maxAccuracyM', 50,
    'cellEdgeToleranceM', 8,
    'startCoins', 10,
    'startSoldiers', 5
  )
$$;

create or replace function gg.cfg(p_key text)
returns numeric language sql immutable
as $$ select (public.gg_config() ->> p_key)::numeric $$;

-- 0-based index do pole v konfiguraci; null když je mimo rozsah
create or replace function gg.cfg_at(p_key text, p_idx int)
returns numeric language sql immutable
as $$ select (public.gg_config() -> p_key ->> p_idx)::numeric $$;

create or replace function gg.cfg_len(p_key text)
returns int language sql immutable
as $$ select jsonb_array_length(public.gg_config() -> p_key) $$;

-- ---------------------------------------------------------------------
--  Mřížka (Web Mercator, zoom 18 → 262 144 × 262 144 gridů)
-- ---------------------------------------------------------------------
create or replace function gg.lng_to_x(p_lng float8)
returns int language sql immutable
as $$ select least(262143, greatest(0, floor((p_lng + 180) / 360 * 262144)))::int $$;

create or replace function gg.lat_to_y(p_lat float8)
returns int language sql immutable
as $$
  select least(262143, greatest(0,
           floor((1 - ln(tan(radians(l)) + 1 / cos(radians(l))) / pi()) / 2 * 262144)))::int
  from (select least(85.05112878, greatest(-85.05112878, p_lat)) as l) s
$$;

create or replace function gg.x_to_lng(p_x float8)
returns float8 language sql immutable
as $$ select p_x / 262144 * 360 - 180 $$;

create or replace function gg.y_to_lat(p_y float8)
returns float8 language sql immutable
as $$ select degrees(atan(sinh(pi() * (1 - 2 * p_y / 262144)))) $$;

create or replace function gg.cell_id(p_x int, p_y int)
returns bigint language sql immutable
as $$ select p_x::bigint * 262144 + p_y $$;

create or replace function gg.region(p_x int, p_y int)
returns bigint language sql immutable
as $$ select (p_x >> 4)::bigint * 16384 + (p_y >> 4) $$;

create or replace function gg.in_cell(p_lng float8, p_lat float8, p_x int, p_y int, p_tol_m float8)
returns boolean language sql immutable
as $$
  select p_lng >= gg.x_to_lng(p_x) - d_lng
     and p_lng <  gg.x_to_lng(p_x + 1) + d_lng
     and p_lat <= gg.y_to_lat(p_y) + d_lat
     and p_lat >  gg.y_to_lat(p_y + 1) - d_lat
  from (select p_tol_m / 111320.0 as d_lat,
               p_tol_m / (111320.0 * cos(radians(p_lat))) as d_lng) t
$$;

create or replace function gg.distance_m(lng1 float8, lat1 float8, lng2 float8, lat2 float8)
returns float8 language sql immutable
as $$
  select 2 * 6371000 * asin(least(1, sqrt(
           sin(radians(lat2 - lat1) / 2) ^ 2
           + cos(radians(lat1)) * cos(radians(lat2)) * sin(radians(lng2 - lng1) / 2) ^ 2)))
$$;

-- ---------------------------------------------------------------------
--  Deterministický hash (stejný jako app/src/core/hash.ts)
-- ---------------------------------------------------------------------
create or replace function gg.hash3(a bigint, b bigint, c bigint)
returns bigint language plpgsql immutable strict
as $$
declare
  h bigint;
begin
  h := ((a * 739982445) & 4294967295)
     # ((b * 695872825) & 4294967295)
     # ((c * 461845907) & 4294967295);
  h := h # (h >> 16);
  h := (h * 739982445) & 4294967295;
  h := h # (h >> 13);
  h := (h * 695872825) & 4294967295;
  h := h # (h >> 16);
  return h;
end
$$;

-- ---------------------------------------------------------------------
--  Pravidla
-- ---------------------------------------------------------------------
create or replace function gg.army_mult(p_level int)
returns numeric language sql immutable
as $$ select 1 + gg.cfg('armyStep') * (greatest(1, p_level) - 1) $$;

-- čas obsazení cizího gridu (pro neutrální použij cfg neutralCaptureSec)
create or replace function gg.capture_sec(p_level int, p_garrison int, p_owner_army int, p_attacker_army int)
returns int language sql immutable
as $$
  select ceil(least(gg.cfg('maxCaptureSec'), greatest(gg.cfg('minCaptureSec'),
           ( gg.cfg('enemyBaseSec')
           + gg.cfg('levelSec') * (greatest(1, p_level) - 1)
           + gg.cfg('soldierSec') * greatest(0, p_garrison) * gg.army_mult(p_owner_army)
           ) / gg.army_mult(p_attacker_army))))::int
$$;

create or replace function gg.income_rate(p_level int)
returns numeric language sql immutable
as $$ select gg.cfg_at('incomePerHour', least(greatest(1, p_level), gg.cfg_len('incomePerHour')) - 1) $$;

create or replace function gg.max_garrison(p_level int)
returns int language sql immutable
as $$ select (gg.cfg('garrisonBase') + gg.cfg('garrisonPerLevel') * (greatest(1, p_level) - 1))::int $$;

create or replace function gg.crate_window(p_now timestamptz)
returns bigint language sql stable
as $$ select floor(extract(epoch from p_now) / gg.cfg('crateWindowSec'))::bigint $$;

-- Bedna v gridu (x, y) v časovém okně w – 0 nebo 1 řádek.
create or replace function gg.crate_at(p_x int, p_y int, p_w bigint)
returns table (lng float8, lat float8, tier text, soldiers int, coins int)
language plpgsql immutable
as $$
declare
  u float8; v float8; roll bigint; r int; extra int;
  w float8; e float8; n float8; s float8;
begin
  if gg.hash3(p_x, p_y, p_w * 4) % 1000 >= gg.cfg('crateChancePermille') then
    return;
  end if;
  u := 0.15 + ((gg.hash3(p_x, p_y, p_w * 4 + 1) % 1000)::float8 / 1000) * 0.7;
  v := 0.15 + ((gg.hash3(p_x, p_y, p_w * 4 + 2) % 1000)::float8 / 1000) * 0.7;
  roll := gg.hash3(p_x, p_y, p_w * 4 + 3);
  r := (roll % 100)::int;
  extra := ((roll / 100) % 5)::int;
  w := gg.x_to_lng(p_x); e := gg.x_to_lng(p_x + 1);
  n := gg.y_to_lat(p_y); s := gg.y_to_lat(p_y + 1);
  lng := w + (e - w) * u;
  lat := n - (n - s) * v;
  if r < 70 then
    tier := 'common'; soldiers := 2 + (extra % 3); coins := 0;
  elsif r < 95 then
    tier := 'rare'; soldiers := 6 + extra; coins := 0;
  else
    tier := 'epic'; soldiers := 15; coins := 20;
  end if;
  return next;
end
$$;

-- ---------------------------------------------------------------------
--  Tabulky
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id                uuid primary key references auth.users (id) on delete cascade,
  nickname          text not null,
  color             text not null,
  coins             numeric(14, 4) not null default 0 check (coins >= 0),
  soldiers          int not null default 0 check (soldiers >= 0),
  army_level        int not null default 1,
  cells_count       int not null default 0,
  total_captures    int not null default 0,
  income_settled_at timestamptz not null default now(),
  last_lng          float8,
  last_lat          float8,
  last_loc_at       timestamptz,
  move_lock_until   timestamptz,
  created_at        timestamptz not null default now()
);
create index if not exists players_cells_idx on public.players (cells_count desc);

create table if not exists public.cells (
  id           bigint primary key,
  x            int not null,
  y            int not null,
  region       bigint not null,
  owner_id     uuid not null references public.players (id) on delete cascade,
  level        int not null default 1,
  garrison     int not null default 0 check (garrison >= 0),
  captured_at  timestamptz not null default now(),
  shield_until timestamptz,
  updated_at   timestamptz not null default now()
);
create index if not exists cells_owner_idx on public.cells (owner_id);
create index if not exists cells_xy_idx on public.cells (x, y);

create table if not exists public.capture_attempts (
  player_id    uuid primary key references public.players (id) on delete cascade,
  cell_id      bigint not null,
  prev_owner   uuid,
  started_at   timestamptz not null default now(),
  required_sec int not null
);

create table if not exists public.crate_claims (
  player_id  uuid not null references public.players (id) on delete cascade,
  cell_id    bigint not null,
  win        bigint not null,
  claimed_at timestamptz not null default now(),
  primary key (player_id, cell_id, win)
);

create table if not exists public.events (
  id         bigserial primary key,
  player_id  uuid not null references public.players (id) on delete cascade,
  kind       text not null,
  cell_id    bigint not null,
  actor_id   uuid references public.players (id) on delete set null,
  created_at timestamptz not null default now(),
  seen       boolean not null default false
);
create index if not exists events_player_idx on public.events (player_id, id desc);

-- Klienti nemají k tabulkám přímý přístup – vše jde přes RPC níže.
alter table public.players enable row level security;
alter table public.cells enable row level security;
alter table public.capture_attempts enable row level security;
alter table public.crate_claims enable row level security;
alter table public.events enable row level security;
revoke all on public.players, public.cells, public.capture_attempts, public.crate_claims, public.events
  from anon, authenticated;

-- ---------------------------------------------------------------------
--  Interní pomocníci
-- ---------------------------------------------------------------------
create or replace function gg.err(p_code text, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql immutable
as $$ select jsonb_build_object('ok', false, 'error', p_code) || p_extra $$;

create or replace function gg.random_color()
returns text language sql volatile
as $$
  select (array['#22d3ee','#a3e635','#f472b6','#fb923c','#a78bfa','#facc15','#34d399','#f87171','#60a5fa'])
         [1 + floor(random() * 9)::int]
$$;

-- Vrátí (a případně založí) hráče a zamkne jeho řádek.
create or replace function gg.ensure_player(p_uid uuid)
returns public.players language plpgsql
as $$
declare
  v public.players;
begin
  select * into v from public.players where id = p_uid for update;
  if not found then
    insert into public.players (id, nickname, color, coins, soldiers)
    values (p_uid,
            'Hráč' || lpad(floor(random() * 10000)::int::text, 4, '0'),
            gg.random_color(),
            gg.cfg('startCoins'),
            gg.cfg('startSoldiers')::int)
    on conflict (id) do nothing;
    select * into v from public.players where id = p_uid for update;
  end if;
  return v;
end
$$;

-- Nevybraný příjem hráče (bez zápisu).
create or replace function gg.pending_income(p_uid uuid, p_settled timestamptz, p_now timestamptz)
returns numeric language sql stable
as $$
  select coalesce(sum(
           gg.income_rate(c.level)
           * least(gg.cfg('incomeCapHours'),
                   greatest(0, extract(epoch from (p_now - greatest(c.captured_at, p_settled))) / 3600))
         ), 0)
  from public.cells c
  where c.owner_id = p_uid
$$;

-- Připíše nevybraný příjem do coinů. Řádek hráče musí být zamčený volajícím.
create or replace function gg.settle(p_uid uuid)
returns numeric language plpgsql
as $$
declare
  v_settled timestamptz;
  v_amount numeric;
begin
  select income_settled_at into v_settled from public.players where id = p_uid;
  if not found then return 0; end if;
  v_amount := gg.pending_income(p_uid, v_settled, now());
  update public.players
     set coins = coins + v_amount, income_settled_at = now()
   where id = p_uid;
  return v_amount;
end
$$;

-- Kontrola polohy (anti-cheat). Vrací kód chyby nebo null. Zapíše poslední polohu.
create or replace function gg.check_fix(p_uid uuid, p_lng float8, p_lat float8, p_acc float8, p_mocked boolean)
returns text language plpgsql
as $$
declare
  p public.players;
  v_dt float8;
  v_dist float8;
  v_need float8;
begin
  if p_lng is null or p_lat is null or abs(p_lat) > 85 or abs(p_lng) > 180 then
    return 'bad_input';
  end if;
  if coalesce(p_mocked, false) then
    return 'mocked_location';
  end if;
  if p_acc is null or p_acc > gg.cfg('maxAccuracyM') then
    return 'bad_accuracy';
  end if;

  select * into p from public.players where id = p_uid;
  if p.move_lock_until is not null and p.move_lock_until > now() then
    return 'too_fast';
  end if;

  if p.last_loc_at is not null and now() - p.last_loc_at < interval '15 minutes' then
    v_dt := greatest(1, extract(epoch from (now() - p.last_loc_at)));
    v_dist := gg.distance_m(p.last_lng, p.last_lat, p_lng, p_lat);
    if greatest(0, v_dist - 60) / v_dt > gg.cfg('maxSpeedMps') then
      -- kolik času by tu vzdálenost potřeboval chodec → tak dlouho je pohyb zamčený
      v_need := least(600, (v_dist - 60) / gg.cfg('maxSpeedMps') - v_dt);
      update public.players
         set last_lng = p_lng, last_lat = p_lat, last_loc_at = now(),
             move_lock_until = now() + make_interval(secs => greatest(5, v_need))
       where id = p_uid;
      return 'too_fast';
    end if;
  end if;

  update public.players
     set last_lng = p_lng, last_lat = p_lat, last_loc_at = now()
   where id = p_uid;
  return null;
end
$$;

create or replace function gg.cell_json(p_id bigint)
returns jsonb language sql stable
as $$
  select jsonb_build_object(
           'id', c.id, 'x', c.x, 'y', c.y,
           'ownerId', c.owner_id, 'ownerName', p.nickname, 'ownerColor', p.color,
           'ownerArmy', p.army_level,
           'level', c.level, 'garrison', c.garrison,
           'capturedAt', c.captured_at, 'shieldUntil', c.shield_until)
  from public.cells c
  join public.players p on p.id = c.owner_id
  where c.id = p_id
$$;

create or replace function gg.me_json(p_uid uuid)
returns jsonb language sql stable
as $$
  select jsonb_build_object(
           'id', p.id, 'nickname', p.nickname, 'color', p.color,
           'coins', round(p.coins, 4),
           'soldiers', p.soldiers,
           'armyLevel', p.army_level,
           'cellsCount', p.cells_count,
           'pendingIncome', round(gg.pending_income(p.id, p.income_settled_at, now()), 4),
           'incomePerHour', r.rate,
           'pendingCap', r.rate * gg.cfg('incomeCapHours'),
           'serverTime', now())
  from public.players p
  cross join lateral (
    select coalesce(sum(gg.income_rate(c.level)), 0) as rate
    from public.cells c where c.owner_id = p.id
  ) r
  where p.id = p_uid
$$;

-- Realtime: změny gridů se vysílají do kanálu "region:<id>" (16×16 gridů).
create or replace function gg.broadcast_cell()
returns trigger language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_payload jsonb;
  v_region bigint;
begin
  if tg_op = 'DELETE' then
    v_payload := jsonb_build_object('id', old.id, 'deleted', true);
    v_region := old.region;
  else
    v_payload := gg.cell_json(new.id);
    v_region := new.region;
  end if;
  begin
    perform realtime.send(v_payload, 'cell', 'region:' || v_region, false);
  exception when others then
    -- realtime není k dispozici (např. lokální testy) – nevadí, klient má polling
    null;
  end;
  return null;
end
$$;

drop trigger if exists cells_broadcast on public.cells;
create trigger cells_broadcast
  after insert or update or delete on public.cells
  for each row execute function gg.broadcast_cell();

-- ---------------------------------------------------------------------
--  RPC – volané z appky (supabase.rpc('gg_...'))
-- ---------------------------------------------------------------------

-- Můj profil + suroviny
create or replace function public.gg_me()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  perform gg.ensure_player(v_uid);
  return jsonb_build_object('ok', true, 'me', gg.me_json(v_uid));
end
$$;

-- Gridy a bedny ve výřezu mapy
create or replace function public.gg_get_area(p_min_x int, p_min_y int, p_max_x int, p_max_y int)
returns jsonb language plpgsql stable security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_w bigint := gg.crate_window(now());
  v_cells jsonb;
  v_crates jsonb;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_min_x is null or p_min_y is null or p_max_x is null or p_max_y is null
     or p_max_x < p_min_x or p_max_y < p_min_y
     or p_max_x - p_min_x > 80 or p_max_y - p_min_y > 80 then
    return gg.err('bad_input');
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'x', c.x, 'y', c.y,
           'ownerId', c.owner_id, 'ownerName', p.nickname, 'ownerColor', p.color,
           'ownerArmy', p.army_level,
           'level', c.level, 'garrison', c.garrison,
           'capturedAt', c.captured_at, 'shieldUntil', c.shield_until)), '[]'::jsonb)
    into v_cells
    from public.cells c
    join public.players p on p.id = c.owner_id
   where c.x between p_min_x and p_max_x
     and c.y between p_min_y and p_max_y;

  select coalesce(jsonb_agg(jsonb_build_object(
           'key', gg.cell_id(gx, gy) || ':' || v_w,
           'cellId', gg.cell_id(gx, gy),
           'window', v_w,
           'lng', k.lng, 'lat', k.lat,
           'tier', k.tier, 'soldiers', k.soldiers, 'coins', k.coins,
           'expiresAt', to_timestamp((v_w + 1) * gg.cfg('crateWindowSec')))), '[]'::jsonb)
    into v_crates
    from generate_series(p_min_x, p_max_x) gx
   cross join generate_series(p_min_y, p_max_y) gy
   cross join lateral gg.crate_at(gx, gy, v_w) k
   where not exists (
           select 1 from public.crate_claims cc
            where cc.player_id = v_uid and cc.cell_id = gg.cell_id(gx, gy) and cc.win = v_w);

  return jsonb_build_object('ok', true, 'cells', v_cells, 'crates', v_crates, 'serverTime', now());
end
$$;

-- Začátek obsazování gridu
create or replace function public.gg_start_capture(
  p_cell bigint, p_lng float8, p_lat float8, p_accuracy float8, p_mocked boolean default false)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.players;
  v_x int; v_y int;
  v_cell public.cells;
  v_owner_army int;
  v_err text;
  v_req int;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_cell is null or p_cell < 0 or p_cell >= 262144::bigint * 262144 then
    return gg.err('bad_input');
  end if;
  v_me := gg.ensure_player(v_uid);
  v_x := (p_cell / 262144)::int;
  v_y := (p_cell % 262144)::int;

  v_err := gg.check_fix(v_uid, p_lng, p_lat, p_accuracy, p_mocked);
  if v_err is not null then return gg.err(v_err); end if;
  if not gg.in_cell(p_lng, p_lat, v_x, v_y, gg.cfg('cellEdgeToleranceM')) then
    return gg.err('not_in_cell');
  end if;

  select * into v_cell from public.cells where id = p_cell;
  if found then
    if v_cell.owner_id = v_uid then return gg.err('own_cell'); end if;
    if v_cell.shield_until is not null and v_cell.shield_until > now() then
      return gg.err('shielded', jsonb_build_object('shieldUntil', v_cell.shield_until));
    end if;
    select army_level into v_owner_army from public.players where id = v_cell.owner_id;
    v_req := gg.capture_sec(v_cell.level, v_cell.garrison, v_owner_army, v_me.army_level);
    -- upozorni obránce (max. jednou za 5 min na grid)
    if not exists (select 1 from public.events
                    where player_id = v_cell.owner_id and cell_id = p_cell and kind = 'cell_attacked'
                      and created_at > now() - interval '5 minutes') then
      insert into public.events (player_id, kind, cell_id, actor_id)
      values (v_cell.owner_id, 'cell_attacked', p_cell, v_uid);
    end if;
  else
    v_req := gg.cfg('neutralCaptureSec')::int;
  end if;

  insert into public.capture_attempts (player_id, cell_id, prev_owner, started_at, required_sec)
  values (v_uid, p_cell, v_cell.owner_id, now(), v_req)
  on conflict (player_id) do update
    set cell_id = excluded.cell_id, prev_owner = excluded.prev_owner,
        started_at = excluded.started_at, required_sec = excluded.required_sec;

  return jsonb_build_object('ok', true, 'cellId', p_cell, 'requiredSec', v_req, 'startedAt', now());
end
$$;

-- Dokončení obsazování (po uplynutí času, hráč musí být pořád v gridu)
create or replace function public.gg_complete_capture(
  p_lng float8, p_lat float8, p_accuracy float8, p_mocked boolean default false)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.players;
  v_att public.capture_attempts;
  v_cell public.cells;
  v_found boolean;
  v_x int; v_y int;
  v_err text;
  v_req int;
  v_owner_army int;
  v_elapsed float8;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;

  select * into v_att from public.capture_attempts where player_id = v_uid;
  if not found then return gg.err('no_capture'); end if;

  -- zamkni oba hráče ve stálém pořadí (prevence deadlocku)
  perform 1 from public.players
   where id = v_uid or id = v_att.prev_owner
   order by id for update;
  v_me := gg.ensure_player(v_uid);

  v_x := (v_att.cell_id / 262144)::int;
  v_y := (v_att.cell_id % 262144)::int;

  v_err := gg.check_fix(v_uid, p_lng, p_lat, p_accuracy, p_mocked);
  if v_err is not null then return gg.err(v_err); end if;
  if not gg.in_cell(p_lng, p_lat, v_x, v_y, gg.cfg('cellEdgeToleranceM')) then
    delete from public.capture_attempts where player_id = v_uid;
    return gg.err('not_in_cell');
  end if;

  select * into v_cell from public.cells where id = v_att.cell_id for update;
  v_found := found;

  if (case when v_found then v_cell.owner_id end) is distinct from v_att.prev_owner then
    delete from public.capture_attempts where player_id = v_uid;
    return gg.err('owner_changed');
  end if;
  if v_found and v_cell.shield_until is not null and v_cell.shield_until > now() then
    delete from public.capture_attempts where player_id = v_uid;
    return gg.err('shielded', jsonb_build_object('shieldUntil', v_cell.shield_until));
  end if;

  v_elapsed := extract(epoch from (now() - v_att.started_at));

  -- obránce mohl mezitím posílit posádku → čas se může prodloužit
  if v_found then
    select army_level into v_owner_army from public.players where id = v_cell.owner_id;
    v_req := greatest(v_att.required_sec,
                      gg.capture_sec(v_cell.level, v_cell.garrison, v_owner_army, v_me.army_level));
  else
    v_req := v_att.required_sec;
  end if;

  if v_elapsed > v_req + 180 then
    delete from public.capture_attempts where player_id = v_uid;
    return gg.err('expired');
  end if;
  if v_req > v_att.required_sec then
    update public.capture_attempts set required_sec = v_req where player_id = v_uid;
  end if;
  if v_elapsed + 1 < v_req then
    return gg.err('too_early', jsonb_build_object(
      'requiredSec', v_req, 'elapsedSec', floor(v_elapsed), 'startedAt', v_att.started_at));
  end if;

  -- ✔ obsazeno
  if v_found then
    perform gg.settle(v_cell.owner_id);
    update public.players set cells_count = greatest(0, cells_count - 1) where id = v_cell.owner_id;
    insert into public.events (player_id, kind, cell_id, actor_id)
    values (v_cell.owner_id, 'cell_lost', v_cell.id, v_uid);
    update public.cells
       set owner_id = v_uid,
           level = greatest(1, level - gg.cfg('levelLossOnCapture')::int),
           garrison = 0,
           captured_at = now(),
           shield_until = now() + make_interval(secs => gg.cfg('shieldSec')),
           updated_at = now()
     where id = v_cell.id;
  else
    insert into public.cells (id, x, y, region, owner_id, level, garrison, captured_at, shield_until)
    values (v_att.cell_id, v_x, v_y, gg.region(v_x, v_y), v_uid, 1, 0, now(),
            now() + make_interval(secs => gg.cfg('shieldSec')))
    on conflict (id) do nothing;
    if not found then
      delete from public.capture_attempts where player_id = v_uid;
      return gg.err('owner_changed');
    end if;
  end if;

  update public.players
     set cells_count = cells_count + 1, total_captures = total_captures + 1
   where id = v_uid;
  delete from public.capture_attempts where player_id = v_uid;

  return jsonb_build_object('ok', true, 'cell', gg.cell_json(v_att.cell_id), 'me', gg.me_json(v_uid));
end
$$;

create or replace function public.gg_cancel_capture()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
begin
  if auth.uid() is null then return gg.err('not_authenticated'); end if;
  delete from public.capture_attempts where player_id = auth.uid();
  return jsonb_build_object('ok', true);
end
$$;

-- Vybrat pokladnu
create or replace function public.gg_collect_income()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_amount numeric;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  perform gg.ensure_player(v_uid);
  v_amount := gg.settle(v_uid);
  return jsonb_build_object('ok', true, 'collected', round(v_amount, 4), 'me', gg.me_json(v_uid));
end
$$;

-- Upgrade gridu (zvýší příjem i obranu)
create or replace function public.gg_upgrade_cell(p_cell bigint)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_cell public.cells;
  v_cost numeric;
  v_coins numeric;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  perform gg.ensure_player(v_uid);
  select * into v_cell from public.cells where id = p_cell for update;
  if not found or v_cell.owner_id <> v_uid then return gg.err('not_owner'); end if;
  if v_cell.level >= gg.cfg_len('incomePerHour') then return gg.err('max_level'); end if;
  v_cost := gg.cfg_at('cellUpgradeCost', v_cell.level - 1);
  perform gg.settle(v_uid); -- starý level se dopočítá starou sazbou
  select coins into v_coins from public.players where id = v_uid;
  if v_coins < v_cost then return gg.err('not_enough_coins'); end if;
  update public.players set coins = coins - v_cost where id = v_uid;
  update public.cells set level = level + 1, updated_at = now() where id = p_cell;
  return jsonb_build_object('ok', true, 'cell', gg.cell_json(p_cell), 'me', gg.me_json(v_uid));
end
$$;

-- Upgrade armády (rychlejší útok, silnější posádky)
create or replace function public.gg_upgrade_army()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.players;
  v_cost numeric;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  v_me := gg.ensure_player(v_uid);
  if v_me.army_level >= gg.cfg_len('armyUpgradeCost') + 1 then return gg.err('max_level'); end if;
  v_cost := gg.cfg_at('armyUpgradeCost', v_me.army_level - 1);
  perform gg.settle(v_uid);
  if (select coins from public.players where id = v_uid) < v_cost then
    return gg.err('not_enough_coins');
  end if;
  update public.players set coins = coins - v_cost, army_level = army_level + 1 where id = v_uid;
  return jsonb_build_object('ok', true, 'me', gg.me_json(v_uid));
end
$$;

-- Nákup vojáků za coiny
create or replace function public.gg_buy_soldiers(p_count int)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_cost numeric;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_count is null or p_count < 1 or p_count > 100 then return gg.err('bad_input'); end if;
  perform gg.ensure_player(v_uid);
  v_cost := gg.cfg('soldierPrice') * p_count;
  perform gg.settle(v_uid);
  if (select coins from public.players where id = v_uid) < v_cost then
    return gg.err('not_enough_coins');
  end if;
  update public.players set coins = coins - v_cost, soldiers = soldiers + p_count where id = v_uid;
  return jsonb_build_object('ok', true, 'me', gg.me_json(v_uid));
end
$$;

-- Poslat vojáky ze zálohy do svého gridu (lze na dálku)
create or replace function public.gg_deploy(p_cell bigint, p_count int)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.players;
  v_cell public.cells;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_count is null or p_count < 1 then return gg.err('bad_input'); end if;
  v_me := gg.ensure_player(v_uid);
  select * into v_cell from public.cells where id = p_cell for update;
  if not found or v_cell.owner_id <> v_uid then return gg.err('not_owner'); end if;
  if v_me.soldiers < p_count then return gg.err('not_enough_soldiers'); end if;
  if v_cell.garrison + p_count > gg.max_garrison(v_cell.level) then return gg.err('garrison_full'); end if;
  update public.players set soldiers = soldiers - p_count where id = v_uid;
  update public.cells set garrison = garrison + p_count, updated_at = now() where id = p_cell;
  return jsonb_build_object('ok', true, 'cell', gg.cell_json(p_cell), 'me', gg.me_json(v_uid));
end
$$;

-- Stáhnout vojáky z gridu zpět do zálohy (musíš v gridu fyzicky stát)
create or replace function public.gg_withdraw(
  p_cell bigint, p_count int, p_lng float8, p_lat float8, p_accuracy float8, p_mocked boolean default false)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_cell public.cells;
  v_err text;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_count is null or p_count < 1 then return gg.err('bad_input'); end if;
  perform gg.ensure_player(v_uid);
  select * into v_cell from public.cells where id = p_cell for update;
  if not found or v_cell.owner_id <> v_uid then return gg.err('not_owner'); end if;
  v_err := gg.check_fix(v_uid, p_lng, p_lat, p_accuracy, p_mocked);
  if v_err is not null then return gg.err(v_err); end if;
  if not gg.in_cell(p_lng, p_lat, v_cell.x, v_cell.y, gg.cfg('cellEdgeToleranceM')) then
    return gg.err('not_in_cell');
  end if;
  if v_cell.garrison < p_count then return gg.err('not_enough_soldiers'); end if;
  update public.cells set garrison = garrison - p_count, updated_at = now() where id = p_cell;
  update public.players set soldiers = soldiers + p_count where id = v_uid;
  return jsonb_build_object('ok', true, 'cell', gg.cell_json(p_cell), 'me', gg.me_json(v_uid));
end
$$;

-- Sebrat bednu s vojáky
create or replace function public.gg_claim_crate(
  p_cell bigint, p_window bigint, p_lng float8, p_lat float8, p_accuracy float8, p_mocked boolean default false)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_x int; v_y int;
  v_crate record;
  v_err text;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if p_cell is null or p_cell < 0 or p_cell >= 262144::bigint * 262144 then
    return gg.err('bad_input');
  end if;
  perform gg.ensure_player(v_uid);
  if p_window is distinct from gg.crate_window(now()) then return gg.err('no_crate'); end if;
  v_x := (p_cell / 262144)::int;
  v_y := (p_cell % 262144)::int;
  select * into v_crate from gg.crate_at(v_x, v_y, p_window);
  if not found then return gg.err('no_crate'); end if;

  v_err := gg.check_fix(v_uid, p_lng, p_lat, p_accuracy, p_mocked);
  if v_err is not null then return gg.err(v_err); end if;
  if gg.distance_m(p_lng, p_lat, v_crate.lng, v_crate.lat)
       > gg.cfg('crateRadiusM') + least(10, coalesce(p_accuracy, 0)) then
    return gg.err('too_far');
  end if;

  insert into public.crate_claims (player_id, cell_id, win) values (v_uid, p_cell, p_window)
  on conflict do nothing;
  if not found then return gg.err('already_claimed'); end if;

  update public.players
     set soldiers = soldiers + v_crate.soldiers, coins = coins + v_crate.coins
   where id = v_uid;
  return jsonb_build_object('ok', true,
    'soldiers', v_crate.soldiers, 'coins', v_crate.coins, 'tier', v_crate.tier,
    'me', gg.me_json(v_uid));
end
$$;

-- Přezdívka a barva
create or replace function public.gg_set_profile(p_nickname text, p_color text)
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_nick text := btrim(p_nickname);
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  if v_nick is null or char_length(v_nick) < 3 or char_length(v_nick) > 16
     or v_nick !~ '^[0-9A-Za-zÀ-ÖØ-öø-ɏ _.\-]+$' then
    return gg.err('bad_input');
  end if;
  if p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$' then return gg.err('bad_input'); end if;
  perform gg.ensure_player(v_uid);
  update public.players set nickname = v_nick, color = lower(p_color) where id = v_uid;
  return jsonb_build_object('ok', true, 'me', gg.me_json(v_uid));
end
$$;

-- Žebříček podle počtu gridů
create or replace function public.gg_leaderboard(p_limit int default 50)
returns jsonb language plpgsql stable security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_rows jsonb;
  v_me jsonb;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  select coalesce(jsonb_agg(r order by (r->>'rank')::int), '[]'::jsonb) into v_rows
  from (
    select jsonb_build_object('id', id, 'nickname', nickname, 'color', color,
                              'cellsCount', cells_count,
                              'rank', rank() over (order by cells_count desc)) as r
      from public.players
     where cells_count > 0
     order by cells_count desc
     limit least(greatest(coalesce(p_limit, 50), 1), 100)
  ) t;
  select jsonb_build_object('id', p.id, 'nickname', p.nickname, 'color', p.color,
                            'cellsCount', p.cells_count,
                            'rank', 1 + (select count(*) from public.players o where o.cells_count > p.cells_count))
    into v_me
    from public.players p where p.id = v_uid;
  return jsonb_build_object('ok', true, 'rows', v_rows, 'me', v_me);
end
$$;

-- Události (útoky na moje gridy, ztracené gridy). Vrátí nové a označí je jako viděné.
create or replace function public.gg_events()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
  v_rows jsonb;
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', e.id, 'kind', e.kind, 'cellId', e.cell_id,
           'actorName', a.nickname, 'actorColor', a.color, 'createdAt', e.created_at)
           order by e.id), '[]'::jsonb)
    into v_rows
    from public.events e
    left join public.players a on a.id = e.actor_id
   where e.player_id = v_uid and not e.seen
     and e.created_at > now() - interval '7 days';
  update public.events set seen = true where player_id = v_uid and not seen;
  delete from public.events where player_id = v_uid and created_at < now() - interval '30 days';
  return jsonb_build_object('ok', true, 'events', v_rows);
end
$$;

-- Smazání účtu (vyžaduje App Store) – smaže hráče, jeho gridy i přihlášení
create or replace function public.gg_delete_account()
returns jsonb language plpgsql security definer
set search_path = public, gg
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then return gg.err('not_authenticated'); end if;
  delete from public.players where id = v_uid;
  delete from auth.users where id = v_uid;
  return jsonb_build_object('ok', true);
end
$$;

-- ---------------------------------------------------------------------
--  Oprávnění: interní schéma je pro klienty zavřené, RPC jen pro přihlášené
-- ---------------------------------------------------------------------
revoke all on schema gg from public, anon, authenticated;
revoke all on all functions in schema gg from public, anon, authenticated;

revoke execute on function
  public.gg_me(),
  public.gg_get_area(int, int, int, int),
  public.gg_start_capture(bigint, float8, float8, float8, boolean),
  public.gg_complete_capture(float8, float8, float8, boolean),
  public.gg_cancel_capture(),
  public.gg_collect_income(),
  public.gg_upgrade_cell(bigint),
  public.gg_upgrade_army(),
  public.gg_buy_soldiers(int),
  public.gg_deploy(bigint, int),
  public.gg_withdraw(bigint, int, float8, float8, float8, boolean),
  public.gg_claim_crate(bigint, bigint, float8, float8, float8, boolean),
  public.gg_set_profile(text, text),
  public.gg_leaderboard(int),
  public.gg_events(),
  public.gg_delete_account()
from public, anon;

grant execute on function
  public.gg_me(),
  public.gg_get_area(int, int, int, int),
  public.gg_start_capture(bigint, float8, float8, float8, boolean),
  public.gg_complete_capture(float8, float8, float8, boolean),
  public.gg_cancel_capture(),
  public.gg_collect_income(),
  public.gg_upgrade_cell(bigint),
  public.gg_upgrade_army(),
  public.gg_buy_soldiers(int),
  public.gg_deploy(bigint, int),
  public.gg_withdraw(bigint, int, float8, float8, float8, boolean),
  public.gg_claim_crate(bigint, bigint, float8, float8, float8, boolean),
  public.gg_set_profile(text, text),
  public.gg_leaderboard(int),
  public.gg_events(),
  public.gg_delete_account()
to authenticated;

grant execute on function public.gg_config() to anon, authenticated;
