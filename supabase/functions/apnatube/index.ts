// ApnaTube's sign-in. Passcodes are kept (hashed) by Supabase Auth, access codes (hashed) by the database. This only decides who may try, and how often.
const HOME = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const APP = 'https://apnatube.vercel.app';
const CORS = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Max-Age': '86400', 'Vary': 'Origin' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
class Stop extends Error { code: string; status: number; constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; } }

async function call(path: string, method: string, body?: unknown, pass = KEY) {
  const r = await fetch(HOME + path, { method, headers: { apikey: KEY, Authorization: 'Bearer ' + pass, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* not json */ }
  return { ok: r.ok, status: r.status, j };
}
async function db(op: string, p: unknown) {
  const r = await call('/rest/v1/rpc/apnatube_server', 'POST', { op, p });
  if (!r.ok) throw new Stop(r.status === 409 ? 'taken' : 'busy', r.status === 409 ? 409 : 503);
  return r.j;
}
async function hash(s: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
async function limit(...all: [string, number, number][]) {
  let fine = true; for (const [key, max, secs] of all) if (!await db('hit', { key, max, secs })) fine = false;
  if (!fine) throw new Stop('wait', 429);
}
const HOUR = 3600, DAY = 86400;

// Names that could pass for the app itself or for someone official.
const KEPT = new Set('admin administrator apnatube apna_tube youtube google support help helpdesk team official owner root system staff security settings profile account login signin signup about privacy terms null undefined'.split(' '));
function username(v: unknown) {
  const s = String(v ?? '').trim().replace(/^@/, '').toLowerCase(); if (!/^[a-z0-9_]{3,20}$/.test(s)) throw new Stop('username'); return s;
}
// The basic rule, the same one the page shows: 8 or more characters, with a capital, a small letter, a number and a symbol.
const PASS = /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[^\p{L}\p{M}\p{N}\s]).{8,64}$/u, EASY = /^(?:p[a@]ss(?:word|code)|qwerty(?:uiop)?|abcd(?:ef(?:gh)?)?|admin|welcome|iloveyou|india|bharat|krishna|ganesh|apnatube|youtube|test|asdf(?:gh)?)[\d@!#._-]*$/i;
function passcode(v: unknown, who: string) {
  const s = String(v ?? ''); if (!PASS.test(s) || new TextEncoder().encode(s).length > 72) throw new Stop('rule');
  if (EASY.test(s) || s.toLowerCase().replace(/[\d@!#._-]+$/, '') === who || new Set(s).size < 4) throw new Stop('easy'); return s;
}
// The access code: 12 signs, about a billion billion possibilities. No I, O, 0 or 1, so nobody mixes them up.
const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE = /^[A-HJ-NP-Z2-9]{12}$/;
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => SIGNS[b % 32]).join('');
const readCode = (v: unknown) => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return CODE.test(s) ? s : null; };
async function open(login: string, pass: string) {
  const r = await call('/auth/v1/token?grant_type=password', 'POST', { email: login, password: pass });
  if (r.ok) return { access: r.j.access_token, refresh: r.j.refresh_token, until: r.j.expires_at };
  if (r.status === 400 || r.status === 401 || r.status === 422) return null; throw new Stop('busy', 503);
}
async function setPass(id: string, pass: string) { const r = await call('/auth/v1/admin/users/' + id, 'PUT', { password: pass }); if (!r.ok) throw new Stop(r.status === 422 ? 'easy' : 'busy', r.status === 422 ? 400 : 503); }
const others = (access: string) => call('/auth/v1/logout?scope=others', 'POST', undefined, access); // every other device has to sign in again
async function signedIn(req: Request) {
  const pass = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''); if (!pass || pass === KEY) throw new Stop('signed out', 401);
  const u = await call('/auth/v1/user', 'GET', undefined, pass); const me = u.ok && u.j?.id ? await db('find', { id: u.j.id }) : null; if (!me) throw new Stop('signed out', 401); return me;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method !== 'POST') throw new Stop('no', 405);
    const raw = await req.text(); if (raw.length > 4000) throw new Stop('no', 413);
    let p; try { p = JSON.parse(raw); } catch { throw new Stop('no'); } if (!p || typeof p !== 'object') throw new Stop('no');
    const ip = (await hash(KEY + (req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') ?? '').split(',').pop()!.trim()))).slice(0, 24); // never the address itself

    if (p.do === 'make') {
      const who = username(p.username); if (KEPT.has(who)) throw new Stop('taken', 409); const pass = passcode(p.passcode, who);
      await limit(['make-try:' + ip, 60, HOUR]); if (await db('taken', { username: who })) throw new Stop('taken', 409);
      await limit(['make:' + ip, 20, HOUR], ['make-all', 400, DAY]);
      const login = crypto.randomUUID() + '@apnatube.invalid', code = newCode();
      const made = await call('/auth/v1/admin/users', 'POST', { email: login, password: pass, email_confirm: true, app_metadata: { app: 'apnatube' } });
      if (!made.ok) throw new Stop(made.status === 422 ? 'easy' : 'busy', made.status === 422 ? 400 : 503);
      try { await db('make', { id: made.j.id, username: who, login, question: 'access code', answer: await hash(code) }); } catch (e) { await call('/auth/v1/admin/users/' + made.j.id, 'DELETE'); throw e; }
      return reply(200, { username: who, code, session: await open(login, pass) });
    }
    if (p.do === 'in') {
      let who = ''; try { who = username(p.username); } catch { throw new Stop('wrong', 401); } const pass = String(p.passcode ?? '').slice(0, 200);
      const mine = `in:${who}:${ip}`, all = 'in:' + who; await limit([mine, 10, 900], [all, 60, DAY], ['in-ip:' + ip, 60, 900]);
      const f = await db('find', { username: who }), s = f && pass ? await open(f.login, pass) : null; if (!s) throw new Stop('wrong', 401);
      await db('clear', { keys: [mine, all] }); return reply(200, { username: who, session: s });
    }
    // The access code sets a new passcode. It works once: a new code comes back with it, and every other device signs in again.
    if (p.do === 'reset') {
      let who = ''; try { who = username(p.username); } catch { throw new Stop('wrong code', 401); } const pass = passcode(p.passcode, who), code = readCode(p.code);
      await limit(['reset:' + ip, 20, HOUR]);
      if (!code || !await db('answer_right', { username: who, answer: await hash(code) })) throw new Stop('wrong code', 401);
      const f = await db('find', { username: who }), next = newCode(); await setPass(f.id, pass); await db('answer_set', { id: f.id, question: 'access code', answer: await hash(next) });
      const s = await open(f.login, pass); if (s) await others(s.access);
      await db('clear', { keys: ['in:' + who, `in:${who}:${ip}`] }); return reply(200, { username: who, code: next, session: s });
    }
    // Someone holding an unlocked phone gets no further without the passcode.
    if (['passcode', 'code', 'delete'].includes(p.do)) {
      const me = await signedIn(req), pass = p.do === 'passcode' ? passcode(p.passcode, me.username) : '';
      await limit(['old:' + me.id, 10, 900], ['old-day:' + me.id, 40, DAY]);
      const old = await open(me.login, String(p.old ?? '').slice(0, 200) || '-'); if (!old) throw new Stop('wrong', 401);
      await db('clear', { keys: ['old:' + me.id, 'old-day:' + me.id] });
      if (p.do === 'delete') { const r = await call('/auth/v1/admin/users/' + me.id, 'DELETE'); if (!r.ok) throw new Stop('busy', 503); return reply(200, { ok: true }); }
      if (p.do === 'code') { await call('/auth/v1/logout?scope=local', 'POST', undefined, old.access); const code = newCode(); await db('answer_set', { id: me.id, question: 'access code', answer: await hash(code) }); return reply(200, { code }); }
      await setPass(me.id, pass); const s = await open(me.login, pass); if (s) await others(s.access); return reply(200, { username: me.username, session: s });
    }
    if (p.do === 'report') {
      const who = username(p.username); await limit(['report:' + ip, 5, DAY], ['report-all', 500, DAY]); await db('report', { username: who, note: String(p.note ?? '').slice(0, 300) }); return reply(200, { ok: true });
    }
    throw new Stop('no');
  } catch (e) {
    if (e instanceof Stop) return reply(e.status, { error: e.code });
    console.error('apnatube', (e as Error).message); return reply(500, { error: 'busy' }); // never a passcode or an answer in the log
  }
});
