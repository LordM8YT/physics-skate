-- Felles toppliste for Physics Skate.
-- Tabellene ligger i et eget skjema som ikke er åpent for nettleseren. Spillet når dem bare gjennom funksjonene under.
create schema game;
revoke all on schema game from public, anon, authenticated;

create table game.scores (
  device uuid not null,                       -- tilfeldig nøkkel laget i spillerens nettleser; vises aldri for andre
  kind text not null check (kind in ('run', 'line')),
  name text not null check (char_length(name) between 1 and 14),
  points integer not null check (points > 0),
  detail text not null default '' check (char_length(detail) <= 90),
  created_at timestamptz not null default now(),
  primary key (device, kind)                  -- én rad per spiller og liste: det beste resultatet
);
create index scores_rank on game.scores (kind, points desc, created_at);
create table game.runs (id uuid primary key default gen_random_uuid(), device uuid not null, started_at timestamptz not null default now());
create index runs_started on game.runs (started_at);
create table game.hits (who text not null, at timestamptz not null default now());
create index hits_who on game.hits (who, at);
create table game.salt (value text not null);
insert into game.salt values (gen_random_uuid()::text || gen_random_uuid()::text);
alter table game.scores enable row level security;
alter table game.runs enable row level security;
alter table game.hits enable row level security;
alter table game.salt enable row level security;

-- Maks 40 kall per 10 minutter per nettadresse. Adressen lagres bare som hash, og slettes etter 10 minutter.
create function game.throttle() returns void language plpgsql security definer set search_path = '' as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  w text := encode(sha256(convert_to(coalesce(split_part(h ->> 'x-forwarded-for', ',', 1), '') || (select value from game.salt limit 1), 'UTF8')), 'hex');
begin
  delete from game.hits where at < now() - interval '10 minutes';
  if (select count(*) from game.hits where who = w) >= 40 then raise exception 'for mange forsøk' using errcode = 'P0001'; end if;
  insert into game.hits (who) values (w);
end $$;

-- Rene navn: bokstaver, tall og enkle tegn. Grove ord byttes med standardnavnet.
create function game.clean_name(n text) returns text language sql immutable set search_path = '' as $$
  select case when c = '' or translate(lower(c), '013457@$ ._-', 'oieastas') ~ '(nigg|neger|faggot|homse|hitler|nazi|voldta|fuck|cunt|fitte|whore|pedofil|^hore|^kuk$|^rape)' then 'Skater' else c end
  from (select left(btrim(regexp_replace(coalesce(n, ''), '[^[:alnum:] ._-]', '', 'g')), 14) as c) x
$$;

create function public.start_run(p_device uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  if p_device is null then raise exception 'mangler enhet'; end if;
  perform game.throttle();
  delete from game.runs where started_at < now() - interval '6 hours';
  insert into game.runs (device) values (p_device) returning id into r;
  return r;
end $$;

-- Tar imot et resultat. En runde må være startet på serveren minst 115 sekunder tidligere, og kan bare brukes én gang.
create function public.submit_score(p_kind text, p_device uuid, p_name text, p_points integer, p_detail text default '', p_run uuid default null)
returns json language plpgsql security definer set search_path = '' as $$
declare t timestamptz; d text := coalesce(p_detail, ''); b integer; pl bigint;
begin
  if p_device is null or p_kind is null or p_kind not in ('run', 'line') then raise exception 'ugyldig'; end if;
  if p_points is null or p_points < 1 or p_points > (case p_kind when 'run' then 500000 else 200000 end) then raise exception 'ugyldig poengsum'; end if;
  if d !~ '^[A-Za-z0-9 ,-]{0,90}$' then raise exception 'ugyldig tekst'; end if;
  perform game.throttle();
  if p_kind = 'run' then
    delete from game.runs where id = p_run and device = p_device returning started_at into t;
    if t is null or t > now() - interval '115 seconds' then raise exception 'ugyldig runde'; end if;
  end if;
  insert into game.scores as s (device, kind, name, points, detail) values (p_device, p_kind, game.clean_name(p_name), p_points, d)
  on conflict (device, kind) do update set name = excluded.name, points = excluded.points, detail = excluded.detail, created_at = now()
    where excluded.points > s.points;
  select points into b from game.scores where device = p_device and kind = p_kind;
  select count(*) + 1 into pl from game.scores where kind = p_kind and points > b;
  return json_build_object('place', pl, 'best', b);
end $$;

create function public.set_player_name(p_device uuid, p_name text) returns text language plpgsql security definer set search_path = '' as $$
declare n text := game.clean_name(p_name);
begin
  perform game.throttle();
  update game.scores set name = n where device = p_device and name <> n;
  return n;
end $$;

-- De 20 beste, pluss din egen plass hvis du er lenger nede. Enhetsnøkler sendes aldri ut.
create function public.top_scores(p_kind text, p_device uuid default null)
returns table (place bigint, name text, points integer, detail text, mine boolean) language sql stable security definer set search_path = '' as $$
  with r as (select rank() over (order by s.points desc) as place, s.name, s.points, s.detail, coalesce(s.device = p_device, false) as mine, s.created_at from game.scores s where s.kind = p_kind),
       n as (select *, row_number() over (order by place, created_at) as i from r)
  select n.place, n.name, n.points, n.detail, n.mine from n where n.i <= 20 or n.mine order by n.i
$$;

revoke all on all functions in schema game from public, anon, authenticated;
revoke all on function public.start_run(uuid), public.submit_score(text, uuid, text, integer, text, uuid), public.set_player_name(uuid, text), public.top_scores(text, uuid) from public, authenticated;
grant execute on function public.start_run(uuid), public.submit_score(text, uuid, text, integer, text, uuid), public.set_player_name(uuid, text), public.top_scores(text, uuid) to anon;
