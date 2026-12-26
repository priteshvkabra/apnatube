-- Parts of a video. A page that is shown carries them too, so a visitor sees what was chosen. Only whole seconds, in order, and only for videos of that item.
create or replace function apnatube.clean_cut(i jsonb, ids jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(i->'cut') = 'object' then i->'cut' else '{}'::jsonb end) e
  where ids ? e.key and jsonb_typeof(e.value) = 'array' and e.value::text ~ '^\[\[\d{1,6}, \d{1,6}\](, \[\d{1,6}, \d{1,6}\]){0,49}\]$'
$$;
create or replace function apnatube.clean_items(c jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x.item || case when x.cut = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('cut', x.cut) end order by x.n), '[]'::jsonb) from (
    select y.n, y.item, apnatube.clean_cut(y.i, case when y.item->>'type' = 'video' then jsonb_build_array(y.item->'yt') else y.item->'ids' end) as cut from (
      select n, i, case
        when i->>'type' = 'video' and i->>'yt' ~ '^[A-Za-z0-9_-]{11}$' then jsonb_build_object('id', i->>'id', 'type', 'video', 'yt', i->>'yt')
        when i->>'type' = 'playlist' and i->>'yt' ~ '^[A-Za-z0-9_-]{10,60}$' and jsonb_typeof(i->'ids') = 'array' then jsonb_build_object('id', i->>'id', 'type', 'playlist', 'yt', i->>'yt',
          'title', left(coalesce(i->>'title', 'Playlist'), 200), 'by', left(coalesce(i->>'by', ''), 100),
          'ids', (select coalesce(jsonb_agg(v order by k), '[]'::jsonb) from jsonb_array_elements_text(i->'ids') with ordinality t(v, k) where v ~ '^[A-Za-z0-9_-]{11}$' and k <= 200))
        end as item
      from jsonb_array_elements(case when jsonb_typeof(c->'items') = 'array' then c->'items' else '[]'::jsonb end) with ordinality q(i, n)
      where n <= 500 and jsonb_typeof(i) = 'object' and i->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and coalesce(i->'hide', 'false'::jsonb) = 'false'::jsonb
    ) y where y.item is not null and (y.item->>'type' = 'video' or jsonb_array_length(y.item->'ids') > 0)
  ) x
$$;
revoke all on function apnatube.clean_cut(jsonb, jsonb) from public, anon, authenticated, service_role;
