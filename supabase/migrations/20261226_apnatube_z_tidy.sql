-- Nobody has an account yet, so what was tried and dropped goes: the personal question, asking another device, and a display name.
drop table apnatube.asks;
drop function public.apnatube_name(text);
drop function apnatube.set_name(text);
alter table apnatube.profiles drop column name;
alter table apnatube.secrets drop column question;
alter table apnatube.secrets rename column answer to code; -- the access code, hashed
alter table apnatube.secrets alter column code set not null;

create or replace function apnatube.load(known bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := apnatube.me(); l apnatube.libraries;
begin
  select * into l from apnatube.libraries where id = u;
  return jsonb_build_object('version', coalesce(l.version, 0), 'data', case when l.version is distinct from known then l.data end);
end $$;

-- A page exists only while something is shown on it. So nobody can find out who has an account by trying names here.
create or replace function apnatube.page(who text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('username', p.username, 'collections', s.list)
  from apnatube.profiles p, lateral (select jsonb_agg(jsonb_build_object('id', collection, 'name', name, 'items', items, 'videos', videos) order by place) as list from apnatube.shown where id = p.id) s
  where p.username = lower(who) and not p.hidden and s.list is not null
$$;

-- For the server function only: sign up, log in, access codes, limits and reports.
create or replace function apnatube.server(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; c int; u uuid := (p->>'id')::uuid;
begin
  if op = 'hit' then -- true while under the limit
    if random() < 0.02 then delete from apnatube.limits where until < now(); end if;
    insert into apnatube.limits as l (key, n, until) values (p->>'key', 1, now() + make_interval(secs => (p->>'secs')::int))
      on conflict (key) do update set n = case when l.until < now() then 1 else l.n + 1 end, until = case when l.until < now() then excluded.until else l.until end returning n into c;
    return to_jsonb(c <= (p->>'max')::int);
  elsif op = 'clear' then delete from apnatube.limits where key in (select jsonb_array_elements_text(p->'keys')); return 'true'::jsonb;
  elsif op = 'taken' then return to_jsonb(exists (select 1 from apnatube.profiles where username = p->>'username'));
  elsif op = 'make' then
    insert into apnatube.profiles (id, username) values (u, p->>'username');
    insert into apnatube.secrets (id, login, code) values (u, p->>'login', extensions.crypt(p->>'code', extensions.gen_salt('bf', 11)));
    return 'true'::jsonb;
  elsif op = 'find' then
    select jsonb_build_object('id', f.id, 'login', s.login, 'username', f.username) into r from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username' or f.id = u; return r;
  elsif op = 'code_right' then
    return to_jsonb(coalesce((select s.code = extensions.crypt(p->>'code', s.code) from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username'), false));
  elsif op = 'code_set' then
    update apnatube.secrets set code = extensions.crypt(p->>'code', extensions.gen_salt('bf', 11)) where id = u; return to_jsonb(found);
  elsif op = 'report' then
    insert into apnatube.reports (username, note) select f.username, left(coalesce(p->>'note', ''), 300) from apnatube.profiles f where f.username = p->>'username'; return 'true'::jsonb;
  end if;
  raise exception 'unknown';
end $$;
