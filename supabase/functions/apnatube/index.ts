// ApnaTube's log in. Passcodes are kept (hashed) by Supabase Auth, access codes (hashed) by the database. This only decides who may try, and how often.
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
// One rule, the way NIST and GOV.UK advise: 8 or more characters, no forced mix, and the ones everybody tries first are refused.
const PASS = /^.{8,64}$/u, EASY = new Set(('password passcode qwerty qwertyui qwertyuiop asdf asdfgh asdfghjk asdfghjkl zxcvbnm qazwsx qazwsxedc qweasd qweasdzxc abcd abcde abcdef abcdefg abcdefgh abcdefghi admin administrator welcome iloveyou ilovegod letmein changeme default login master secret test testing trustno monkey dragon ' +
  'football baseball basketball cricket princess sunshine superman batman spiderman pokemon starwars computer internet samsung google facebook whatsapp instagram youtube apnatube michael jennifer jordan shadow whatever freedom flower forever ' +
  'india indian mumbai delhi bharat hindustan jaihind jaibharat mahadev harharmahadev jaimahadev omnamahshivaya hanuman jaihanuman jaibajrangbali krishna radhakrishna radheradhe radheshyam harekrishna ganesh ganpati jaiganesh ganpatibappa lakshmi saibaba sairam omsairam jaisairam jaishreeram jaishriram jaimatadi waheguru mummypapa maapapa papamummy').split(' '));
const easy = (s: string, who: string) => {
  const low = s.toLowerCase(), word = low.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''), plain = word.replace(/[@013$5]/g, (c) => ({ '@': 'a', 0: 'o', 1: 'i', 3: 'e', $: 's', 5: 's' } as Record<string, string>)[c]);
  return !word || new Set(low).size < 5 || low.replace(/[\d@!#._-]+$/, '') === who || low === who || [word, plain, plain.replace(/[^a-z]/g, '')].some((w) => EASY.has(w)) || /^(1q2w3e|1qaz2wsx|q1w2e3|zaq12wsx|a1b2c3)/.test(low);
};
function passcode(v: unknown, who: string) {
  const s = String(v ?? ''); if (!PASS.test(s) || new TextEncoder().encode(s).length > 72) throw new Stop('rule'); if (easy(s, who)) throw new Stop('easy'); return s;
}
// The access code: 12 signs, about a billion billion possibilities. No I, O, 0 or 1, so nobody mixes them up.
const SIGNS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', CODE = /^[A-HJ-NP-Z2-9]{12}$/;
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => SIGNS[b % 32]).join('');
const readCode = (v: unknown) => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return CODE.test(s) ? s : null; };
// Kept encrypted, so a device that is logged in can show it again. Bound to its account: moved to another one, it does not open.
const bytes = (s: string) => new TextEncoder().encode(s), box = async () => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes('apnatube access code ' + KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function seal(code: string, id: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(id) }, await box(), bytes(code)));
  return btoa(String.fromCharCode(...iv, ...c));
}
async function unseal(s: string | null, id: string) {
  try { const b = Uint8Array.from(atob(s!), (c) => c.charCodeAt(0)); return readCode(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: bytes(id) }, await box(), b.slice(12)))); } catch { return null; }
}
// The one before still works for 7 days. used: the code that was just typed on 'Forgot passcode?'.
async function setCode(id: string, used?: string) { const code = newCode(); await db('code_set', { id, code: await hash(code), sealed: await seal(code, id), ...(used ? { used: await hash(used) } : {}) }); return code; }
async function open(login: string, pass: string) {
  const r = await call('/auth/v1/token?grant_type=password', 'POST', { email: login, password: pass });
  if (r.ok) return { access: r.j.access_token, refresh: r.j.refresh_token, until: r.j.expires_at };
  if (r.status === 400 || r.status === 401 || r.status === 422) return null; throw new Stop('busy', 503);
}
async function setPass(id: string, pass: string) { const r = await call('/auth/v1/admin/users/' + id, 'PUT', { password: pass }); if (!r.ok) throw new Stop(r.status === 422 ? 'easy' : 'busy', r.status === 422 ? 400 : 503); }
const others = (access: string) => call('/auth/v1/logout?scope=others', 'POST', undefined, access); // every other device has to log in again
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
      try { await db('make', { id: made.j.id, username: who, login, code: await hash(code), sealed: await seal(code, made.j.id) }); } catch (e) { await call('/auth/v1/admin/users/' + made.j.id, 'DELETE'); throw e; }
      return reply(200, { username: who, code, session: await open(login, pass) });
    }
    if (p.do === 'in') {
      let who = ''; try { who = username(p.username); } catch { throw new Stop('wrong', 401); } const pass = String(p.passcode ?? '').slice(0, 200);
      const mine = `in:${who}:${ip}`, all = 'in:' + who; await limit([mine, 10, 900], [all, 60, DAY], ['in-ip:' + ip, 60, 900]);
      const f = await db('find', { username: who }), s = f && pass ? await open(f.login, pass) : null; if (!s) throw new Stop('wrong', 401);
      await db('clear', { keys: [mine, all] }); return reply(200, { username: who, session: s });
    }
    // One step at a time: each answer is checked before the next is asked. Usernames are open anyway, they are the address of a page.
    if (p.do === 'free') {
      const who = username(p.username); await limit(['look:' + ip, 120, HOUR]); if (!KEPT.has(who) && !await db('taken', { username: who })) return reply(200, { free: true });
      const ideas: string[] = [], base = who.slice(0, 16).replace(/_+$/, ''); for (let k = 0; k < 6 && ideas.length < 3; k++) { const n = 10 + crypto.getRandomValues(new Uint8Array(1))[0] % 90, t = base + (k % 2 ? '_' : '') + n; if (!ideas.includes(t) && !await db('taken', { username: t })) ideas.push(t); }
      return reply(409, { error: 'taken', ideas });
    }
    if (p.do === 'who') { const who = username(p.username); await limit(['look:' + ip, 120, HOUR]); if (!await db('taken', { username: who })) throw new Stop('nobody', 404); return reply(200, { ok: true }); }
    if (p.do === 'check') {
      const who = username(p.username), code = readCode(p.code); await limit(['reset:' + ip, 20, HOUR]);
      if (!code || !await db('code_right', { username: who, code: await hash(code) })) throw new Stop('wrong code', 401); return reply(200, { ok: true });
    }
    // The access code sets a new passcode. It works once: a new code comes back with it, and every other device logs in again.
    if (p.do === 'reset') {
      let who = ''; try { who = username(p.username); } catch { throw new Stop('wrong code', 401); } const pass = passcode(p.passcode, who), code = readCode(p.code);
      await limit(['reset:' + ip, 20, HOUR]);
      if (!code || !await db('code_right', { username: who, code: await hash(code) })) throw new Stop('wrong code', 401);
      const f = await db('find', { username: who }); await setPass(f.id, pass); const next = await setCode(f.id, code);
      const s = await open(f.login, pass); if (s) await others(s.access);
      await db('clear', { keys: ['in:' + who, `in:${who}:${ip}`] }); return reply(200, { username: who, code: next, session: s });
    }
    // A device that is logged in is the proof. Asking for the old passcode here left people who forgot it with no way out.
    // The access code stays the same, so the picture someone saved once keeps working. A new one only when asked for, or for an account from before codes were kept.
    if (p.do === 'code') {
      const me = await signedIn(req); await limit(['code:' + me.id, 60, HOUR]); const same = p.fresh === true ? null : await unseal(await db('code_get', { id: me.id }), me.id);
      if (same) return reply(200, { code: same }); await limit(['code-new:' + me.id, 10, DAY]); return reply(200, { code: await setCode(me.id), renewed: true });
    }
    if (p.do === 'passcode') {
      const me = await signedIn(req), pass = passcode(p.passcode, me.username); await limit(['set:' + me.id, 20, DAY]);
      await setPass(me.id, pass); const s = await open(me.login, pass); if (s) await others(s.access);
      await db('clear', { keys: ['in:' + me.username, `in:${me.username}:${ip}`] }); return reply(200, { username: me.username, session: s });
    }
    // Deleting cannot be undone, so this one asks.
    if (p.do === 'delete') {
      const me = await signedIn(req); await limit(['old:' + me.id, 10, 900], ['old-day:' + me.id, 40, DAY]);
      if (!await open(me.login, String(p.old ?? '').slice(0, 200) || '-')) throw new Stop('wrong', 401);
      const r = await call('/auth/v1/admin/users/' + me.id, 'DELETE'); if (!r.ok) throw new Stop('busy', 503); return reply(200, { ok: true });
    }
    if (p.do === 'report') {
      const who = username(p.username); await limit(['report:' + ip, 5, DAY], ['report-all', 500, DAY]); await db('report', { username: who, note: String(p.note ?? '').slice(0, 300) }); return reply(200, { ok: true });
    }
    throw new Stop('no');
  } catch (e) {
    if (e instanceof Stop) return reply(e.status, { error: e.code });
    console.error('apnatube', (e as Error).message); return reply(500, { error: 'busy' }); // never a passcode or a code in the log
  }
});
