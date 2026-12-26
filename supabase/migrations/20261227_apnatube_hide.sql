-- In a collection that is shown, one video or playlist can be kept private: 'hide' on the item. Everything else stays as it was.
-- A private collection hides all that is in it, as before. A title is only sent for what is shown (clean_videos works on what is left).
create or replace function apnatube.clean_items(c jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(x.item order by x.n), '[]'::jsonb) from (
    select n, case
      when i->>'type' = 'video' and i->>'yt' ~ '^[A-Za-z0-9_-]{11}$' then jsonb_build_object('id', i->>'id', 'type', 'video', 'yt', i->>'yt')
      when i->>'type' = 'playlist' and i->>'yt' ~ '^[A-Za-z0-9_-]{10,60}$' and jsonb_typeof(i->'ids') = 'array' then jsonb_build_object('id', i->>'id', 'type', 'playlist', 'yt', i->>'yt',
        'title', left(coalesce(i->>'title', 'Playlist'), 200), 'by', left(coalesce(i->>'by', ''), 100),
        'ids', (select coalesce(jsonb_agg(v order by k), '[]'::jsonb) from jsonb_array_elements_text(i->'ids') with ordinality t(v, k) where v ~ '^[A-Za-z0-9_-]{11}$' and k <= 200))
      end as item
    from jsonb_array_elements(case when jsonb_typeof(c->'items') = 'array' then c->'items' else '[]'::jsonb end) with ordinality q(i, n)
    where n <= 500 and jsonb_typeof(i) = 'object' and i->>'id' ~ '^[A-Za-z0-9_-]{1,40}$' and coalesce(i->'hide', 'false'::jsonb) = 'false'::jsonb
  ) x where x.item is not null and (x.item->>'type' = 'video' or jsonb_array_length(x.item->'ids') > 0)
$$;
