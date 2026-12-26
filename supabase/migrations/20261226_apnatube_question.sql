-- Forgot passcode: a personal question the owner chose, and its answer (hashed). It replaces the three words, before anyone had an account.
alter table apnatube.secrets rename column words to answer;
alter table apnatube.secrets add column question text not null check (char_length(question) between 5 and 120);

create or replace function apnatube.server(op text, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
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
    insert into apnatube.secrets (id, login, question, answer) values ((p->>'id')::uuid, p->>'login', p->>'question', extensions.crypt(p->>'answer', extensions.gen_salt('bf', 11)));
    return 'true'::jsonb;
  elsif op = 'find' then
    select jsonb_build_object('id', f.id, 'login', s.login, 'username', f.username, 'question', s.question) into r from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username' or f.id = (p->>'id')::uuid; return r;
  elsif op = 'answer_right' then
    return to_jsonb(coalesce((select s.answer = extensions.crypt(p->>'answer', s.answer) from apnatube.profiles f join apnatube.secrets s using (id) where f.username = p->>'username'), false));
  elsif op = 'answer_set' then
    update apnatube.secrets set question = p->>'question', answer = extensions.crypt(p->>'answer', extensions.gen_salt('bf', 11)) where id = (p->>'id')::uuid; return 'true'::jsonb;
  elsif op = 'report' then
    insert into apnatube.reports (username, note) select f.username, left(coalesce(p->>'note', ''), 300) from apnatube.profiles f where f.username = p->>'username'; return 'true'::jsonb;
  end if;
  raise exception 'unknown';
end $$;
