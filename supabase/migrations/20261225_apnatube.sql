-- ApnaTube's own closed section of the shared backend. Nobody can reach a table directly.
-- The app uses four small doors in "public": load, save, name, page. The server function uses a fifth that only it may open.
create schema if not exists apnatube;
revoke all on schema apnatube from public;
grant usage on schema apnatube to anon, authenticated, service_role;

create table apnatube.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  name text not null default '' check (char_length(name) <= 40),
  hidden boolean not null default false, -- set by hand to take a page down
  made timestamptz not null default now()
);
create table apnatube.secrets ( -- login: a random address nobody knows. words: the three recovery words, hashed.
  id uuid primary key references apnatube.profiles (id) on delete cascade,
  login text not null unique, words text not null
);
create table apnatube.libraries (
  id uuid primary key references apnatube.profiles (id) on delete cascade,
  data jsonb not null, version bigint not null default 1, saved timestamptz not null default now()
);
create table apnatube.shown ( -- the only thing a visitor can ever see. Built by save() from collections marked pub.
  id uuid not null references apnatube.profiles (id) on delete cascade,
  collection text not null, place int not null, name text not null, items jsonb not null, videos jsonb not null,
  primary key (id, collection)
);
create table apnatube.limits (key text primary key, n int not null, until timestamptz not null);
create index limits_until on apnatube.limits (until);
create table apnatube.reports (id bigint generated always as identity primary key, username text not null, note text not null default '', at timestamptz not null default now());

alter table apnatube.profiles enable row level security;
alter table apnatube.secrets enable row level security;
alter table apnatube.libraries enable row level security;
alter table apnatube.shown enable row level security;
alter table apnatube.limits enable row level security;
alter table apnatube.reports enable row level security;
revoke all on all tables in schema apnatube from public, anon, authenticated, service_role;
revoke all on all sequences in schema apnatube from public, anon, authenticated, service_role;
alter default privileges in schema apnatube revoke execute on functions from public;

-- One collection as a visitor may see it: name, videos and playlists. Never progress, counts, dates or anything unknown.
create function apnatube.clean_items(c jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x.item order by x.n), '[]'::jsonb) from (
    select n, case
      when i->>'type' = 'video' and i->>'yt' ~ '^[A-Za-z0-9_-]{11}$' then jsonb_build_object('id', i->>'id', 'type', 'video', 'yt', i->>'yt')
      when i->>'type' = 'playlist' and i->>'yt' ~ '^[A-Za-z0-9_-]{10,60}$' and jsonb_typeof(i->'ids') = 'array' then jsonb_build_object('id', i->>'id', 'type', 'playlist', 'yt', i->>'yt',
        'title', left(coalesce(i->>'title', 'Playlist'), 200), 'by', left(coalesce(i->>'by', ''), 100),
        'ids', (select coalesce(jsonb_agg(v order by k), '[]'::jsonb) from jsonb_array_elements_text(i->'ids') with ordinality t(v, k) where v ~ '^[A-Za-z0-9_-]{11}$' and k <= 200))
      end as item
    from jsonb_array_elements(case when jsonb_typeof(c->'items') = 'array' then c->'items' else '[]'::jsonb end) with ordinality q(i, n)
    where n <= 500 and jsonb_typeof(i) = 'object' and i->>'id' ~ '^[A-Za-z0-9_-]{1,40}$'
  ) x where x.item is not null and (x.item->>'type' = 'video' or jsonb_array_length(x.item->'ids') > 0)
$$;
create function apnatube.clean_videos(items jsonb, videos jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(v, jsonb_build_object('title', left(coalesce(videos->v->>'title', ''), 200), 'by', left(coalesce(videos->v->>'by', ''), 100))), '{}'::jsonb)
  from (select distinct v from jsonb_array_elements(items) i, lateral (
      select i->>'yt' as v where i->>'type' = 'video' union all select jsonb_array_elements_text(i->'ids') where i->>'type' = 'playlist') a) d
  where jsonb_typeof(videos->v) = 'object' and coalesce(videos->v->>'title', '') <> ''
$$;

create function apnatube.load(known bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); p apnatube.profiles; l apnatube.libraries;
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  select * into p from apnatube.profiles where id = me; if not found then raise exception 'no profile' using errcode = '28000'; end if;
  select * into l from apnatube.libraries where id = me;
  return jsonb_build_object('username', p.username, 'name', p.name, 'hidden', p.hidden, 'version', coalesce(l.version, 0),
    'data', case when l.version is distinct from known then l.data end);
end $$;

create function apnatube.save(d jsonb, base bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l apnatube.libraries; fresh boolean := true;
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  if not exists (select 1 from apnatube.profiles where id = me) then raise exception 'no profile' using errcode = '28000'; end if;
  if d is null or jsonb_typeof(d) <> 'object' or jsonb_typeof(d->'collections') is distinct from 'array' or jsonb_array_length(d->'collections') > 1000 or octet_length(d::text) > 3000000
    then raise exception 'not a library' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 7)); -- two devices at once take turns
  select * into l from apnatube.libraries where id = me;
  if found and l.version is distinct from base then return jsonb_build_object('ok', false, 'version', l.version, 'data', l.data); end if;
  if l.id is null then insert into apnatube.libraries (id, data) values (me, d) returning * into l;
  else
    fresh := (l.data->'collections') is distinct from (d->'collections') or (l.data->'videos') is distinct from (d->'videos');
    update apnatube.libraries set data = d, version = version + 1, saved = now() where id = me returning * into l;
  end if;
  if fresh then
    delete from apnatube.shown where id = me;
    insert into apnatube.shown (id, collection, place, name, items, videos)
    select me, c->>'id', n, left(btrim(c->>'name'), 80), i, apnatube.clean_videos(i, case when jsonb_typeof(d->'videos') = 'object' then d->'videos' else '{}'::jsonb end)
    from jsonb_array_elements(d->'collections') with ordinality q(c, n), lateral (select apnatube.clean_items(c) as i) z
    where jsonb_typeof(c) = 'object' and c->'pub' = 'true'::jsonb and c->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and btrim(coalesce(c->>'name', '')) <> '' and jsonb_array_length(i) > 0
    order by n limit 100 on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'version', l.version);
end $$;

create function apnatube.set_name(new_name text) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r text;
begin
  if me is null then raise exception 'signed out' using errcode = '28000'; end if;
  update apnatube.profiles set name = left(btrim(regexp_replace(coalesce(new_name, ''), '[[:cntrl:]]', '', 'g')), 40) where id = me returning name into r; return r;
end $$;

-- A page exists only while something is shown on it. So nobody can find out who has an account by trying names here.
create function apnatube.page(who text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', p.username, 'name', p.name, 'collections', s.list)
  from apnatube.profiles p, lateral (select jsonb_agg(jsonb_build_object('id', collection, 'name', name, 'items', items, 'videos', videos) order by place) as list from apnatube.shown where id = p.id) s
  where p.username = lower(who) and not p.hidden and s.list is not null
$$;

-- For the server function only: sign-up, sign-in, recovery words, limits and reports.
create function apnatube.server(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; c int;
begin
  if op = 'hit' then -- true while under the limit
    if random() < 0.02 then delete from apnatube.limits where until < now(); end if;
    insert into apnatube.limits as l (key, n, until) values (p->>'key', 1, now() + make_interval(secs => (p->>'secs')::int))
      on conflict (key) do update set n = case when l.until < now() then 1 else l.n + 1 end, until = case when l.until < now() then excluded.until else l.until end returning n into c;
    return to_jsonb(c <= (p->>'max')::int);
  elsif op = 'taken' then return to_jsonb(exists (select 1 from apnatube.profiles where username = p->>'username'));
  elsif op = 'make' then
    insert into apnatube.profiles (id, username) values ((p->>'id')::uuid, p->>'username');
    insert into apnatube.secrets (id, login, words) values ((p->>'id')::uuid, p->>'login', extensions.crypt(p->>'words', extensions.gen_salt('bf', 11)));
    return 'true'::jsonb;
  elsif op = 'find' then
    select jsonb_build_object('id', f.id, 'login', s.login, 'username', f.username) into r from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username' or f.id = (p->>'id')::uuid; return r;
  elsif op = 'words_right' then
    return to_jsonb(coalesce((select s.words = extensions.crypt(p->>'words', s.words) from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username'), false));
  elsif op = 'words_set' then
    update apnatube.secrets set words = extensions.crypt(p->>'words', extensions.gen_salt('bf', 11)) where id = (p->>'id')::uuid; return 'true'::jsonb;
  elsif op = 'report' then
    insert into apnatube.reports (username, note) select f.username, left(coalesce(p->>'note', ''), 300) from apnatube.profiles f where f.username = p->>'username'; return 'true'::jsonb;
  end if;
  raise exception 'unknown';
end $$;

revoke all on all functions in schema apnatube from public, anon, authenticated, service_role;
grant execute on function apnatube.load(bigint), apnatube.save(jsonb, bigint), apnatube.set_name(text) to authenticated;
grant execute on function apnatube.page(text) to anon, authenticated;
grant execute on function apnatube.server(text, jsonb) to service_role;

create function public.apnatube_load(known bigint default null) returns jsonb language sql stable set search_path = '' as $$ select apnatube.load(known) $$;
create function public.apnatube_save(data jsonb, base bigint) returns jsonb language sql set search_path = '' as $$ select apnatube.save(data, base) $$;
create function public.apnatube_name(name text) returns text language sql set search_path = '' as $$ select apnatube.set_name(name) $$;
create function public.apnatube_page(who text) returns jsonb language sql stable set search_path = '' as $$ select apnatube.page(who) $$;
create function public.apnatube_server(op text, p jsonb) returns jsonb language sql set search_path = '' as $$ select apnatube.server(op, p) $$;
revoke all on function public.apnatube_load(bigint), public.apnatube_save(jsonb, bigint), public.apnatube_name(text), public.apnatube_page(text), public.apnatube_server(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.apnatube_load(bigint), public.apnatube_save(jsonb, bigint), public.apnatube_name(text) to authenticated;
grant execute on function public.apnatube_page(text) to anon, authenticated;
grant execute on function public.apnatube_server(text, jsonb) to service_role;
