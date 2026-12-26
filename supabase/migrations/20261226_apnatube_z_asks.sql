-- Asking another device. Dropped again in the next step.
-- 'secrets.answer' holds the access code (hashed) and 'question' says so: the personal question was replaced before anyone had a profile.
-- The table 'asks' and the doors ask, ticket, agree, refuse and used belong to an idea that was dropped. Nothing calls them.
create table apnatube.asks (
  id uuid primary key references apnatube.profiles (id) on delete cascade,
  ticket text not null, at timestamptz not null default now(), agreed boolean not null default false
);
alter table apnatube.asks enable row level security;
revoke all on apnatube.asks from public, anon, authenticated, service_role;
alter table apnatube.secrets alter column answer drop not null;

create or replace function apnatube.load(known bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := apnatube.me(); p apnatube.profiles; l apnatube.libraries;
begin
  select * into p from apnatube.profiles where id = u;
  select * into l from apnatube.libraries where id = u;
  return jsonb_build_object('username', p.username, 'name', p.name, 'hidden', p.hidden, 'version', coalesce(l.version, 0),
    'data', case when l.version is distinct from known then l.data end,
    'asking', exists (select 1 from apnatube.asks where id = u and not agreed and at > now() - interval '9 days'),
    'ask', (select answer is null from apnatube.secrets where id = u));
end $$;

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
    insert into apnatube.secrets (id, login, question, answer) values (u, p->>'login', p->>'question', extensions.crypt(p->>'answer', extensions.gen_salt('bf', 11)));
    return 'true'::jsonb;
  elsif op = 'find' then
    select jsonb_build_object('id', f.id, 'login', s.login, 'username', f.username, 'question', s.question, 'off', s.answer is null) into r from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username' or f.id = u; return r;
  elsif op = 'answer_right' then
    return to_jsonb(coalesce((select s.answer = extensions.crypt(p->>'answer', s.answer) from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username'), false));
  elsif op = 'answer_set' then
    update apnatube.secrets set question = p->>'question', answer = extensions.crypt(p->>'answer', extensions.gen_salt('bf', 11)) where id = u;
    delete from apnatube.asks where id = u; return 'true'::jsonb;
  elsif op = 'ask' then -- a second ask never shortens the first one's wait, and never inherits its yes
    insert into apnatube.asks as a (id, ticket, agreed) values (u, p->>'ticket', coalesce((p->>'agreed')::boolean, false))
      on conflict (id) do update set ticket = excluded.ticket, at = now(), agreed = excluded.agreed; return 'true'::jsonb;
  elsif op = 'ticket' then
    select jsonb_build_object('id', a.id, 'username', f.username, 'login', s.login, 'ready', a.agreed or a.at < now() - interval '2 days', 'at', extract(epoch from a.at + interval '2 days')::bigint)
      into r from apnatube.asks a join apnatube.profiles f using (id) join apnatube.secrets s using (id) where a.ticket = p->>'ticket' and a.at > now() - interval '9 days'; return r;
  elsif op = 'agree' then update apnatube.asks set agreed = true, at = now() where id = u; return to_jsonb(found);
  elsif op = 'refuse' then delete from apnatube.asks where id = u; update apnatube.secrets set answer = null where id = u; return 'true'::jsonb;
  elsif op = 'used' then delete from apnatube.asks where id = u; return 'true'::jsonb;
  elsif op = 'report' then
    insert into apnatube.reports (username, note) select f.username, left(coalesce(p->>'note', ''), 300) from apnatube.profiles f where f.username = p->>'username'; return 'true'::jsonb;
  end if;
  raise exception 'unknown';
end $$;
