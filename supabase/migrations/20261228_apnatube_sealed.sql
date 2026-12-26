-- The access code can be seen again on a device that is logged in. The database keeps it twice: hashed, to check it, and encrypted, to show it.
-- The key for the encrypted one is never in the database: only the function 'apnatube' has it. A copy of the database alone opens nothing.
-- The code stays the same when the passcode changes. A new one comes after it was used, or when it is asked for.
-- before, before_until: the one before still works for 7 days. So a picture not saved in time, or a stranger on a device left open, locks nobody out.
-- Used itself, it ends at once. More new codes in that time do not move it.
alter table apnatube.secrets add column sealed text, add column before text, add column before_until timestamptz;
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
    insert into apnatube.secrets (id, login, code, sealed) values (u, p->>'login', extensions.crypt(p->>'code', extensions.gen_salt('bf', 11)), p->>'sealed');
    return 'true'::jsonb;
  elsif op = 'find' then
    select jsonb_build_object('id', f.id, 'login', s.login, 'username', f.username) into r from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username' or f.id = u; return r;
  elsif op = 'code_right' then
    return to_jsonb(coalesce((select s.code = extensions.crypt(p->>'code', s.code) or coalesce(s.before_until > now() and s.before = extensions.crypt(p->>'code', s.before), false) from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username'), false));
  elsif op = 'code_set' then
    update apnatube.secrets set code = extensions.crypt(p->>'code', extensions.gen_salt('bf', 11)), sealed = p->>'sealed',
      before = case when p ? 'used' then case when code = extensions.crypt(p->>'used', code) then code end when before_until > now() then before else code end,
      before_until = case when p ? 'used' then case when code = extensions.crypt(p->>'used', code) then now() + interval '7 days' end when before_until > now() then before_until else now() + interval '7 days' end
      where id = u; return to_jsonb(found);
  elsif op = 'code_get' then return to_jsonb((select sealed from apnatube.secrets where id = u));
  elsif op = 'report' then
    insert into apnatube.reports (username, note) select f.username, left(coalesce(p->>'note', ''), 300) from apnatube.profiles f where f.username = p->>'username'; return 'true'::jsonb;
  end if;
  raise exception 'unknown';
end $$;
