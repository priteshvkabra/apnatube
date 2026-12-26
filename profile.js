'use strict';
/* A profile is a choice, never needed. It keeps my library on every device I sign in to, and can show chosen collections on a page of my own.
   Nothing of the device is asked for: no email, no phone number, no Face ID.
   The key below is the public one, made to be seen in browsers. What a person may read or change is decided by the database (supabase/migrations). */
const HOST = 'https://inwdtsmdzlohoydfziyw.supabase.co', PUBLIC_KEY = 'sb_publishable_CFBb4fMjNqH5m53QMm3npw_BXOVWVkt', SITE = 'https://apnatube.vercel.app/@';
const NAME = /^[a-z0-9_]{3,20}$/, PASS = /^(?=.*\p{Lu})(?=.*\p{Ll})(?=.*\p{Nd})(?=.*[^\p{L}\p{M}\p{N}\s]).{8,64}$/u, CODE = /^[A-HJ-NP-Z2-9]{12}$/;
const ME = 'apnatube.v1.me', BASE = 'apnatube.v1.base', OF = 'apnatube.v1.of'; // who is signed in, what both sides last agreed on, and whose library this is
let me = null;
function readMe() { try { me = JSON.parse(localStorage.getItem(ME)); } catch { me = null; } if (me && !(me.username && me.refresh)) me = null; }
function keepMe() { try { if (me) { localStorage.setItem(ME, JSON.stringify(me)); localStorage.setItem(OF, me.username); } else { localStorage.removeItem(ME); localStorage.removeItem(BASE); } } catch {} }
const signIn = r => { me = { username: r.username, access: r.session.access, refresh: r.session.refresh, until: r.session.until, version: null, code: r.code || null }; };

/* ---------- talking to the server ---------- */
class Trouble extends Error { constructor(code) { super(code); this.code = code; } }
async function send(url, body, pass) {
  let r; try { r = await fetch(HOST + url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', apikey: PUBLIC_KEY }, pass && { Authorization: 'Bearer ' + pass }), body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); } catch { throw new Trouble('offline'); }
  let j = null; try { j = await r.json(); } catch {}
  if (r.ok) return j; const e = new Trouble(j && typeof j.error === 'string' ? j.error : 'busy'); e.status = r.status; throw e;
}
const alone1 = (name, fn) => navigator.locks ? navigator.locks.request(name, fn) : fn(); // two tabs take turns
// A pass lasts an hour. It is renewed by one tab at a time, always from what is saved, so two tabs never use the same one twice.
const pass = () => alone1(ME, async () => {
  readMe(); if (!me) throw new Trouble('signed out'); if (me.until - 90 > Date.now() / 1000) return me.access;
  try { const r = await send('/auth/v1/token?grant_type=refresh_token', { refresh_token: me.refresh }); me.access = r.access_token; me.refresh = r.refresh_token; me.until = r.expires_at; keepMe(); return me.access; }
  catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { signedOut(); throw new Trouble('signed out'); } throw e; }
});
const ask = async (what, body, signed) => send('/functions/v1/apnatube', Object.assign({ do: what }, body), signed && await pass());
const call = async (name, body) => { try { return await send('/rest/v1/rpc/apnatube_' + name, body, await pass()); } catch (e) { if (e.status === 401 || e.status === 403) { signedOut(); throw new Trouble('signed out'); } throw e; } };
function signedOut() { // the passcode was changed on another device. The library stays here.
  if (!me) return; me = null; keepMe(); toast('Sign in again to keep this device up to date'); if (inSettings(location.hash)) route();
}

/* ---------- one library on every device ---------- */
const canon = x => JSON.stringify(x, (k, v) => isObj(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => a[0] < b[0] ? -1 : 1)) : v); // the server keeps its own order of things
let soon = null, soonAt = 0, syncing = null, oneMore = false;
function later(ms) { if (!me) return; const at = Date.now() + ms; if (soon && soonAt <= at) return; clearTimeout(soon); soonAt = at; soon = setTimeout(() => { soon = null; sync(); }, ms); }
let lastShape = '';
function changed() { // called after every save: a change to collections goes soon, watching progress once a minute
  if (!me) return; const shape = JSON.stringify([db.collections, Object.keys(db.gone).length]); later(shape === lastShape ? 60000 : 1500); lastShape = shape;
}
function sync() {
  if (!me) return Promise.resolve(false); if (syncing) { oneMore = true; return syncing; }
  return syncing = alone1(ME + '.sync', exchange).catch(e => { if (e.code !== 'signed out') later(60000); return false; }).finally(() => { syncing = null; if (oneMore) { oneMore = false; later(500); } });
}
async function exchange() {
  readMe(); if (!me) return false; const who = me.username; let base = blank(); try { base = Object.assign(blank(), JSON.parse(localStorage.getItem(BASE))); } catch {}
  const agree = (d, version) => { base = d; me.version = version; keepMe(); try { localStorage.setItem(BASE, JSON.stringify(d)); } catch {} };
  const take = (data, version) => { // what another device saved, together with what I changed here
    const d = Object.assign(blank(), data); if (!validBackup(d)) return; const was = canon(db.collections); stamp(); db = merge(base, db, d); learnState();
    if (now) { const C = col(now.C.id), it = C && C.items.find(i => i.id === now.it.id); if (it) { now.C = C; now.it = it; } }
    agree(JSON.parse(JSON.stringify(d)), version); store0(); if (was !== canon(db.collections) && !busy()) route();
  };
  const r = await call('load', { known: me.version }); if (!me || me.username !== who) return false;
  if (r.data) take(r.data, r.version); else if (me.version == null) me.version = r.version;
  for (let k = 0; k < 4; k++) {
    if (me.version && canon(db) === canon(base)) return true;
    const mine = JSON.parse(JSON.stringify(db)), s = await call('save', { data: mine, base: me.version || 0 }); if (!me || me.username !== who) return false;
    if (s.ok) agree(mine, s.version); else take(s.data, s.version);
  }
  later(5000); return false;
}
// First time on this device: what is here and what is in the profile come together. Someone else's library is never mixed in.
async function begin(r) {
  let of = null; try { of = localStorage.getItem(OF); } catch {} if (of && of !== r.username) { db = blank(); learnState(); }
  const here1 = new Set(db.collections.map(c => c.id));
  db.gone = {}; try { localStorage.removeItem(BASE); } catch {} signIn(r); keepMe(); store0(); await sync();
  // The same name on both sides is one collection, not two.
  let joined = false; for (const c of db.collections.filter(c => here1.has(c.id))) { const t = db.collections.find(x => x !== c && !here1.has(x.id) && x.name.trim().toLowerCase() === c.name.trim().toLowerCase()); if (!t) continue; for (const i of c.items) if (!holds(t, i)) t.items.push(i); db.collections = db.collections.filter(x => x !== c); joined = true; }
  if (joined) { save(); await sync(); }
}
function store0() { try { const raw = JSON.stringify(db); localStorage.setItem(KEY, raw); lastRaw = raw; } catch {} if (wideScreen.matches) drawMine(); }

/* ---------- pages ---------- */
const WORDS = { offline: 'Connect to the internet and try again', busy: 'Please try again in a moment', wait: 'Please try again in a few minutes', taken: 'That name is taken. Try another one', username: '3 to 20 letters, numbers or _', rule: '8 characters, with a capital, a small letter, a number and a symbol',
  easy: 'Pick a passcode that is harder to guess', wrong: 'That does not match. Check it and try again', 'wrong code': 'That does not match. Check the name and code in your picture', 'signed out': 'Please sign in again' };
const say1 = e => WORDS[e && e.code] || WORDS.busy;
const up = (name, path) => [h('button', { onclick: () => go(path) }, name), icon('next')];
const top1 = (title, ...path) => bar([...path.flat(), h('h1', null, title)]);
// One form for all of it: a line for each answer, one quiet hint, one button.
function form(fields, button, done, ...below) {
  const hint = h('p', { class: 'note tells', 'aria-live': 'polite' }), rows = fields.map(f => {
    const input = h('input', Object.assign({ class: 'bare', type: f.secret ? 'password' : 'text', name: f.name, placeholder: f.label, 'aria-label': f.label, autocomplete: f.auto, autocapitalize: f.caps || 'none', autocorrect: 'off', spellcheck: 'false', maxlength: f.max || 64, passwordrules: f.needs && 'minlength: 12; required: upper; required: lower; required: digit; required: [-];', enterkeyhint: f === fields[fields.length - 1] ? 'done' : 'next' }));
    const see = f.secret && h('button', { type: 'button', class: 'text', hidden: true, onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; see.textContent = on ? 'Hide' : 'Show'; input.focus(); } }, 'Show');
    if (f.value) input.value = f.value;
    input.addEventListener('input', () => { if (f.tidy) { const at = input.selectionEnd === input.value.length, t = f.tidy(input.value); if (t !== input.value) { input.value = t; if (at) input.setSelectionRange(t.length, t.length); } } if (see) see.hidden = !input.value; look(input); });
    input.addEventListener('focus', () => look(input));
    return { f, input, el: h('div', { class: 'line-in' }, input, see) };
  });
  const act = h('button', { class: 'btn save', type: 'submit' }, button), good = r => (r.f.test || (v => v.length > 0))(r.input.value); let wait = false;
  const tell = (t, fine) => { hint.replaceChildren(...(fine ? [icon('check')] : []), h('span', null, t || '')); hint.classList.toggle('good', !!fine); };
  function look(input) { act.disabled = wait || !rows.every(good); const r = rows.find(r => r.input === input); if (!r) return;
    if (r.f.needs) { hint.classList.remove('good'); hint.replaceChildren(...r.f.needs.map(([t, re]) => { const got = re.test(input.value); return h('span', { class: 'need' + (got ? ' got' : '') }, got && icon('check'), t); })); } // each part gets its tick as it is typed
    else tell(r.f.hint || '', r.f.hint && r.f.test && good(r)); }
  const e = h('form', { class: 'form', novalidate: true, onsubmit: async ev => {
    ev.preventDefault(); const next = rows.find(r => !good(r)); if (next) return next.input.focus(); if (wait) return;
    wait = true; act.disabled = true; act.textContent = 'One moment'; const mine = turn;
    try { await done(Object.fromEntries(rows.map(r => [r.f.name, r.input.value]))); } catch (x) { if (mine === turn) { tell(say1(x)); const at = x.code === 'taken' && rows.find(r => r.f.name === 'username'); if (at) { at.input.focus(); tell(say1(x)); } } }
    wait = false; act.textContent = button; act.disabled = !rows.every(good);
  } }, rows.map(r => r.el), hint, act, below);
  look(); requestAnimationFrame(() => { const r = rows.find(r => !r.input.value); if (r && e.isConnected && matchMedia('(pointer:fine)').matches) r.input.focus({ preventScroll: true }); }); return e;
}
const nameField = value => ({ name: 'username', label: 'Profile name', auto: 'username', max: 20, value, test: v => NAME.test(v), tidy: v => v.toLowerCase().replace(/[\s.-]+/g, '_').replace(/[^a-z0-9_]/g, ''), hint: '3 to 20 letters, numbers or _' });
const newField = label => ({ name: 'passcode', label, secret: true, auto: 'new-password', test: v => PASS.test(v), needs: [['8 characters', /.{8}/u], ['Capital letter', /\p{Lu}/u], ['Small letter', /\p{Ll}/u], ['Number', /\p{Nd}/u], ['Symbol', /[^\p{L}\p{M}\p{N}\s]/u]] });
const oldField = label => ({ name: 'old', label, secret: true, auto: 'current-password' });
const spaced = c => c.replace(/(.{4})(?=.)/g, '$1 ');
const link = (text, path) => h('button', { type: 'button', class: 'more', onclick: () => go(path) }, text);
let askedName = ''; // typed on one page, ready on the next

// The first screen for someone new. It asks, and never insists: what they save without a profile goes into it later.
const SKIP = 'apnatube.v1.skip';
function fresh() { let skip = null; try { skip = localStorage.getItem(SKIP); } catch {} return !me && !skip && !db.collections.length; }
const welcome = () => h('div', { class: 'blank' }, h('b', null, 'The best of YouTube, curated by you'), h('p', null, 'Your profile keeps it on every device.'),
  h('div', { class: 'doors' }, h('button', { class: 'btn', onclick: () => go('profile') }, 'Create profile'), h('button', { class: 'btn quiet', onclick: () => go('profile/in') }, 'Sign in'),
    h('button', { class: 'more', onclick: () => { try { localStorage.setItem(SKIP, '1'); } catch {} route(); } }, 'Start without one')));
function drawProfile(sub) {
  const page = (bar1, ...kids) => view.replaceChildren(bar1, h('div', { class: 'page' }, ...kids)), S = up('Profile', 'settings'), P = S; // always the same short step back
  if (sub === 'code' && me && me.code) return drawCode(page, P);
  if (!me) {
    if (sub === 'in') return page(top1('Sign in', P), form([Object.assign(nameField(askedName), { hint: '' }), Object.assign(oldField('Passcode'), { name: 'passcode' })], 'Sign in', async v => { askedName = v.username; await begin(await ask('in', v)); toast('Welcome back'); go(''); }, link('Set a new passcode', 'profile/reset')));
    if (sub === 'reset') return page(top1('New passcode', P), form([Object.assign(nameField(askedName), { hint: '' }),
      { name: 'code', label: 'Access code', auto: 'one-time-code', caps: 'characters', max: 16, hint: 'Enter the access code from your saved picture', test: v => CODE.test(v.replace(/ /g, '')), tidy: v => spaced(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)) }, newField('New passcode')], 'Save passcode', async v => { await begin(await ask('reset', v)); go('profile/code'); }));
    return page(top1('Create profile', S), form([nameField(askedName), newField('Passcode')], 'Create profile', async v => { askedName = v.username; await begin(await ask('make', v)); go('profile/code'); }, link('Sign in to my profile', 'profile/in')));
  }
  if (sub === 'passcode') return page(top1('New passcode', P), form([oldField('Your passcode'), newField('New passcode')], 'Save passcode', async v => { const r = await ask('passcode', v, true), keep = me; signIn(r); me.version = keep.version; me.code = keep.code; keepMe(); toast('New passcode saved'); go('settings'); }));
  if (sub === 'new-code') return page(top1('New access code', P), h('p', { class: 'lead' }, lines('You get a new picture. It takes the place of the one you have.')), form([oldField('Your passcode')], 'Get my new code', async v => { const r = await ask('code', v, true); me.code = r.code; keepMe(); go('profile/code'); }));
  if (sub === 'delete') return page(top1('Delete profile', P), h('p', { class: 'lead' }, lines('Your profile and page are deleted. Your collections stay on this device.')), form([oldField('Your passcode')], 'Delete profile', async v => { await ask('delete', v, true); me = null; keepMe(); try { localStorage.removeItem(OF); } catch {} toast('Profile deleted'); go('settings'); }));
  const full = db.collections.filter(c => c.items.length), any = full.some(c => c.pub);
  if (sub === 'page') return page(top1('My page', S), h('p', { class: 'lead' }, lines(full.length ? 'Choose what to show. Everyone with the link can see it.' : 'Your collections appear here once they have a video.')),
    h('div', { class: 'lines' }, full.map(c => mineRow(c.name, h('i', { class: 'switch' }), () => { c.pub = !c.pub; if (!c.pub) delete c.pub; save(); later(200); drawProfile('page'); }, { role: 'switch', 'aria-checked': String(!!c.pub) }))),
    any && [h('p', { class: 'note url' }, SITE.slice(8) + me.username), h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: async () => { await sync(); go('@' + me.username); } }, 'Open'), h('button', { class: 'btn', onclick: () => sharePage(me.username) }, 'Share'))]);
  if (sub === 'access') return page(top1('Passcode', S), h('div', { class: 'lines' }, mineRow('New passcode', icon('next'), () => go('profile/passcode')), mineRow('New access code', icon('next'), () => go('profile/new-code')), mineRow('Delete profile', icon('bin'), () => go('profile/delete'))));
  drawSettings();
}
const mineRow = (name, value, fn, more) => h('button', Object.assign({ class: 'line', onclick: fn }, more), h('span', { class: 'grow' }, name), value);
// The top of the one page about me. The settings follow below it.
function mineFirst() {
  if (!me) return [h('p', { class: 'lead' }, lines('Your collections on every device. And a page of your own to share.')), h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: () => go('profile/in') }, 'Sign in'), h('button', { class: 'btn', onclick: () => go('profile') }, 'Create profile')), h('h2', { class: 'part' }, 'Settings')];
  const n = db.collections.filter(c => c.pub && c.items.length).length;
  return [h('p', { class: 'lead who' }, me.username), h('div', { class: 'lines' }, me.code && mineRow('Save your access code', icon('next'), () => go('profile/code')), mineRow('My page', [h('span', { class: 'val' }, n ? `${n} shown` : 'Private'), icon('next')], () => go('profile/page')), mineRow('Passcode', icon('next'), () => go('profile/access'))), h('h2', { class: 'part' }, 'Settings')];
}
async function sharePage(name) {
  if (me && me.username === name) await sync(); const url = SITE + name;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share({ title: name + ' on ApnaTube', url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { toast(url); }
}
async function leaveProfile() { // only after everything is saved in the profile. Then this device is clean for the next person.
  clearTimeout(soon); soon = null; if (!await sync() || canon(db) !== canon(JSON.parse(localStorage.getItem(BASE) || 'null'))) return toast('Connect to the internet to sign out');
  const p = me && me.access; if (now) closePlayer(); me = null; keepMe(); replaceLibrary(blank()); only = null; try { for (const k of ['.copy', '.day', '.damaged', '.of']) localStorage.removeItem(KEY + k); } catch {}
  send('/auth/v1/logout?scope=local', {}, p).catch(() => {}); toast('Signed out'); go('');
}

/* ---------- the access code, as a picture ---------- */
async function picture(name, code) {
  try { await Promise.all(['500 84px Figtree', '600 60px Figtree', '400 34px Figtree'].map(f => document.fonts.load(f))); } catch {}
  const c = h('canvas', { width: 1080, height: 1080, class: 'picture', role: 'img', 'aria-label': `ApnaTube. Profile name ${name}. Access code ${spaced(code)}` }), x = c.getContext('2d');
  const text = (t, X, Y, size, weight, ink, right) => { x.font = `${weight} ${size}px Figtree, system-ui, sans-serif`; x.fillStyle = ink; x.textAlign = right ? 'right' : 'left'; while (x.measureText(t).width > 888) x.font = `${weight} ${size -= 4}px Figtree, system-ui, sans-serif`; x.fillText(t, X, Y); };
  x.fillStyle = '#0A0A0A'; x.fillRect(0, 0, 1080, 1080); const box = (X, Y, w, t, r, a) => { x.globalAlpha = a; x.fillStyle = '#F5F5F5'; x.beginPath(); x.roundRect(X, Y, w, t, r); x.fill(); x.globalAlpha = 1; };
  x.save(); x.translate(96, 100); x.scale(.23, .23); x.translate(-98, -120); box(98, 184, 26, 144, 13, .42); box(142, 154, 34, 204, 17, .7); box(194, 120, 220, 272, 46, 1);
  const play = new Path2D('M276 210v92l74-46z'); x.fillStyle = x.strokeStyle = '#0A0A0A'; x.lineWidth = 26; x.lineJoin = 'round'; x.fill(play); x.stroke(play); x.restore();
  text('ApnaTube', 194, 153, 60, 600, '#F5F5F5'); text('Profile name', 96, 402, 34, 400, '#9C9C9C'); text(name, 96, 500, 84, 500, '#F5F5F5'); text('Access code', 96, 620, 34, 400, '#9C9C9C'); text(spaced(code), 96, 718, 84, 500, '#F5F5F5');
  text('Use this code to set a new passcode.', 96, 786, 34, 400, '#9C9C9C'); text('apnatube.vercel.app', 96, 975, 34, 400, '#9C9C9C'); text('Keep this safe', 984, 975, 34, 400, '#9C9C9C', true); return c;
}
async function drawCode(page, P) {
  const mine = turn, name = me.username, spot = h('div', { class: 'spot' }), apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const saved = h('button', { class: 'btn save' }, apple ? 'Save or share' : 'Save picture'), give = h('button', { class: 'btn quiet save second', hidden: true }, 'Share'), doneB = h('button', { type: 'button', class: 'more', onclick: () => { if (me && me.code) { if (kept) { me.code = null; keepMe(); } } closeSettings(); } }, 'Done'); let kept = false;
  page(top1('Access code', P), spot, h('p', { class: 'lead' }, lines('Save this picture. It always lets you back in.')), saved, give, doneB);
  const c = await picture(name, me.code); if (mine !== turn) return; spot.replaceChildren(c); const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), f = new File([blob], `apnatube-${name}.png`, { type: 'image/png' }), can = !!(navigator.canShare && navigator.canShare({ files: [f] }));
  const down = () => { const a = h('a', { href: URL.createObjectURL(blob), download: f.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); kept = true; toast('Picture saved'); };
  const share1 = async () => { try { await navigator.share({ files: [f] }); kept = true; } catch (e) { if (e.name !== 'AbortError') down(); } };
  give.hidden = apple || !can; give.onclick = share1; saved.onclick = apple && can ? share1 : down;
}

/* ---------- someone's page ---------- */
/* What I see there stays theirs. Their collections live in 'guests', never in my library, and their ids start with @name, so the two can never be mixed.
   Watching there keeps my place in a video, like anywhere, but never changes what my own Home shows. */
const pages = {}; let guests = [];
const seat = (name, d) => { pages[name] = d; guests = d.collections.map(c => Object.assign({}, c, { id: `@${name}.${c.id}`, guest: '@' + name })); for (const c of d.collections) for (const id in c.videos) { const v = about0(id); if (!v.title) Object.assign(v, { title: c.videos[id].title, by: c.videos[id].by, at: Date.now() }); } };
async function fetchPage(name) { if (!NAME.test(name)) return null; return send('/rest/v1/rpc/apnatube_page', { who: name }); }
// A video on someone's page, opened by its address or after a reload: get the page first, then play.
async function reopen(id) {
  const name = id.slice(1).split('.')[0], at = location.hash; view.replaceChildren(bar(h('h1', null, name))); pv.hidden = true; view.hidden = false;
  try { const d = await fetchPage(name); if (location.hash !== at) return; if (d) seat(name, d); } catch {} if (location.hash === at) guests.some(c => c.id === id) ? route() : location.replace('#/@' + name);
}
const twin = C => db.collections.find(c => c.name.trim().toLowerCase() === C.name.trim().toLowerCase()), holds = (c, i) => c.items.some(x => x.type === i.type && x.yt === i.yt);
async function drawPublic(name) {
  name = name.toLowerCase(); const mine = turn, own = !!me && me.username === name, share2 = h('button', { class: 'icon', 'aria-label': 'Share this page', onclick: () => sharePage(name) }, icon('share')), title = h('h1', null, name);
  const paint = d => {
    seat(name, d);
    // Someone new asks three things: what is this, can I have it, how do I keep it. The page answers them in that order, and videos play without asking anything.
    const next = h('button', null, 'Make your own ApnaTube'); next.onclick = () => go('');
    const keep = () => { if (!me) { next.textContent = 'Create a profile to keep it on every device'; next.onclick = () => go('profile'); } };
    view.replaceChildren(bar(title, null, share2), h('p', { class: 'sub top' }, 'The best of YouTube, curated by ' + name), ...guests.map(C => {
      const add = !own && h('button', { class: 'text' }), look = () => { const t = twin(C); add.disabled = !!t && C.items.every(i => holds(t, i)); add.textContent = add.disabled ? 'Added' : 'Add to mine'; };
      if (add) { look(); add.onclick = () => { addShared(C, look); look(); keep(); }; if (add.disabled) keep(); }
      return h('section', { class: 'shelf' }, h('div', { class: 'shelf-head' }, h('h2', null, C.name), h('span', { class: 'grow' }), add), h('div', { class: 'rail', tabindex: 0, 'aria-label': C.name }, C.items.map(i => card(C, i)))); }),
      !own ? h('div', { class: 'end' }, next, h('br'), h('button', { class: 'soft', onclick: e => { e.currentTarget.disabled = true; ask('report', { username: name }).then(() => toast('Thank you. We will take a look'), x => toast(say1(x))); } }, 'Report this page')) : ''); };
  if (pages[name]) paint(pages[name]); else view.replaceChildren(bar(title));
  let d = null, off = null; try { d = await fetchPage(name); } catch (e) { off = e; } if (mine !== turn) return;
  if (d) { if (canon(d) !== canon(pages[name] || null)) paint(d); return; }
  if (off && pages[name]) return; delete pages[name]; // no internet: what was loaded stays. Switched off by its owner: gone.
  view.replaceChildren(bar(title), h('div', { class: 'blank' }, h('b', null, off ? 'Almost there' : 'Nothing to show yet'), h('p', null, off ? say1(off) : 'This page opens once a collection is shown on it.'), h('button', { class: 'btn', onclick: () => off ? route() : go('') }, off ? 'Try again' : 'Open Home')));
}
function addShared(C, after1) { // a copy of my own. It joins my collection of the same name, without doubles, and Undo takes it out again.
  let to = twin(C); const t = Date.now(), made = !to, put = []; if (made) { to = { id: uid(), name: C.name, items: [] }; db.collections.unshift(to); }
  for (const i of C.items) if (!holds(to, i)) { const n = Object.assign(JSON.parse(JSON.stringify(i)), { id: uid(), added: t }); to.items.push(n); put.push(n.id); }
  const id = to.id; save(); toast('Added to ' + to.name, () => { const c = db.collections.find(c => c.id === id); if (!c) return; c.items = c.items.filter(i => !put.includes(i.id)); if (made && !c.items.length) db.collections = db.collections.filter(x => x !== c); save(); after1(); });
}
