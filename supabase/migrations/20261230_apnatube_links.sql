-- One collection by its own link. 'pub' on a collection: on the page. 'link' on it: only for who has the link. Neither: private.
-- What a visitor can see still lives in one place, 'shown'. Listed says whether the page names it.
alter table apnatube.shown add column if not exists listed boolean not null default true;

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
    insert into apnatube.shown (id, collection, place, name, items, videos, listed)
    select u, c->>'id', n, left(btrim(c->>'name'), 80), i, apnatube.clean_videos(i, case when jsonb_typeof(d->'videos') = 'object' then d->'videos' else '{}'::jsonb end), c->'pub' is not distinct from 'true'::jsonb
    from jsonb_array_elements(d->'collections') with ordinality q(c, n), lateral (select apnatube.clean_items(c) as i) z
    where jsonb_typeof(c) = 'object' and (c->'pub' = 'true'::jsonb or c->'link' = 'true'::jsonb) and c->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and btrim(coalesce(c->>'name', '')) <> '' and jsonb_array_length(i) > 0
    order by n limit 100 on conflict do nothing;
  end if;
  return jsonb_build_object('ok', true, 'version', l.version);
end $$;

-- The page names only what is listed. A page with nothing listed looks like one that does not exist, as before.
create or replace function apnatube.page(who text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', p.username, 'collections', s.list)
  from apnatube.profiles p, lateral (select jsonb_agg(jsonb_build_object('id', collection, 'name', name, 'items', items, 'videos', videos) order by place) as list from apnatube.shown where id = p.id and listed) s
  where p.username = lower(who) and not p.hidden and s.list is not null
$$;
-- The words of a name in an address. The app makes the same ones (slug in profile.js).
create or replace function apnatube.slug(t text) returns text language sql immutable set search_path = '' as $$
  select rtrim(left(btrim(regexp_replace(regexp_replace(normalize(lower(t), NFKD), '[\u0300-\u036f]', '', 'g'), '[^a-z0-9]+', '-', 'g'), '-'), 40), '-')
$$;
-- One collection: by its id for who has the link, or by its name when it is on the page. By name alone nobody finds one that is not on the page.
-- 'more': the page has something else to see.
create or replace function apnatube.page_one(who text, which text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', p.username, 'more', exists (select 1 from apnatube.shown o where o.id = p.id and o.listed and o.collection <> s.collection),
    'collections', jsonb_build_array(jsonb_build_object('id', s.collection, 'name', s.name, 'items', s.items, 'videos', s.videos)))
  from apnatube.profiles p join apnatube.shown s on s.id = p.id and (s.collection = which or (s.listed and which <> '' and apnatube.slug(s.name) = which))
  where p.username = lower(who) and not p.hidden order by s.collection = which desc, s.place limit 1
$$;
create or replace function public.apnatube_collection(who text, which text) returns jsonb language sql stable set search_path = '' as $$ select apnatube.page_one(who, which) $$;
revoke all on function apnatube.slug(text), apnatube.page_one(text, text), public.apnatube_collection(text, text) from public, anon, authenticated, service_role;
grant execute on function apnatube.page_one(text, text), public.apnatube_collection(text, text) to anon, authenticated;
