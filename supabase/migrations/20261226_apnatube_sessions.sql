-- Who is asking. A signed-out device stops at once, not an hour later when its pass runs out.
create function apnatube.me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (select 1 from auth.sessions where id = (auth.jwt()->>'session_id')::uuid and user_id = u) or not exists (select 1 from apnatube.profiles where id = u)
    then raise exception 'signed out' using errcode = '28000'; end if;
  return u;
end $$;
revoke all on function apnatube.me() from public, anon, authenticated, service_role;

create or replace function apnatube.save(d jsonb, base bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := apnatube.me(); l apnatube.libraries; fresh boolean := true; size int;
begin
  size := octet_length(d::text);
  if d is null or jsonb_typeof(d) <> 'object' or jsonb_typeof(d->'collections') is distinct from 'array' or jsonb_array_length(d->'collections') > 1000 or size > 3000000
    then raise exception 'not a library' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 7)); -- two devices at once take turns
  select * into l from apnatube.libraries where id = u;
  if found and l.version is distinct from base then return jsonb_build_object('ok', false, 'version', l.version, 'data', l.data); end if;
  -- This backend is shared with other apps. ApnaTube may never fill it up.
  if size > coalesce(octet_length(l.data::text), 0) and pg_catalog.pg_total_relation_size('apnatube.libraries') + pg_catalog.pg_total_relation_size('apnatube.shown') > 250000000
    then raise exception 'full' using errcode = '53100'; end if;
  if l.id is null then insert into apnatube.libraries (id, data) values (u, d) returning * into l;
  else
    fresh := (l.data->'collections') is distinct from (d->'collections') or (l.data->'videos') is distinct from (d->'videos');
    update apnatube.libraries set data = d, version = version + 1, saved = now() where id = u returning * into l;
  end if;
  if fresh then
    delete from apnatube.shown where id = u;
    insert into apnatube.shown (id, collection, place, name, items, videos)
    select u, c->>'id', n, left(btrim(c->>'name'), 80), i, apnatube.clean_videos(i, case when jsonb_typeof(d->'videos') = 'object' then d->'videos' else '{}'::jsonb end)
    from jsonb_array_elements(d->'collections') with ordinality q(c, n), lateral (select apnatube.clean_items(c) as i) z
    where jsonb_typeof(c) = 'object' and c->'pub' = 'true'::jsonb and c->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and btrim(coalesce(c->>'name', '')) <> '' and jsonb_array_length(i) > 0
    order by n limit 100 on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'version', l.version);
end $$;

create or replace function apnatube.set_name(new_name text) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := apnatube.me(); r text;
begin
  update apnatube.profiles set name = left(btrim(regexp_replace(coalesce(new_name, ''), '[[:cntrl:]]', '', 'g')), 40) where id = u returning name into r; return r;
end $$;
