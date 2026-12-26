'use strict';
/* A profile is a choice, never needed. It keeps my library on every device I sign in to, and can show chosen collections on a page of my own.
   Nothing of the device is asked for: no email, no phone number, no Face ID.
   The key below is the public one, made to be seen in browsers. What a person may read or change is decided by the database (supabase/migrations). */
const HOST = 'https://inwdtsmdzlohoydfziyw.supabase.co', PUBLIC_KEY = 'sb_publishable_CFBb4fMjNqH5m53QMm3npw_BXOVWVkt', SITE = 'https://apnatube.vercel.app/@';
const NAME = /^[a-z0-9_]{3,20}$/, PASS = /^.{8,64}$/u, CODE = /^[A-HJ-NP-Z2-9]{12}$/;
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
  if (r.ok) return j; const e = new Trouble(j && typeof j.error === 'string' ? j.error : 'busy'); e.status = r.status; e.ideas = j && Array.isArray(j.ideas) ? j.ideas.filter(x => NAME.test(x)).slice(0, 3) : []; throw e;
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
  if (!me) return; me = null; keepMe(); toast('Your passcode was changed. Log in again'); if (inSettings(location.hash)) route();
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
    reseat();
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
  db.gone = {}; try { localStorage.removeItem(BASE); } catch {} signIn(r); keepMe(); store0(); await sync();
}
function store0() { try { const raw = JSON.stringify(db); localStorage.setItem(KEY, raw); lastRaw = raw; } catch {} if (wideScreen.matches) drawMine(); }

/* ---------- pages ---------- */
const WORDS = { offline: 'Check your internet and try again', busy: 'Please try again in a moment', wait: 'Please try again in a few minutes', taken: 'That username is taken. Try another one', username: '3 to 20 letters, numbers or _', rule: 'Make it a little shorter',
  easy: 'Pick a passcode that is harder to guess', nobody: 'No account has that username', wrong: 'That does not match. Check it and try again', 'wrong code': 'Wrong access code. Use your latest picture', 'signed out': 'Please log in again' };
const say1 = e => WORDS[e && e.code] || WORDS.busy;
const up = (name, path) => [h('button', { onclick: () => go(path) }, name), icon('next')];
const top1 = (title, ...path) => bar([...path.flat(), h('h1', null, title)]);
// Everything about an account is done in steps: one question on the screen, one box, one button, and the answer checked before the next step.
// No menu there, only the logo and the cross. Every step has the same frame (.room in style.css): heading, one line, username, a second box, help for that box, button. Nothing moves from step to step, and other ways to go are below the button.
let onStep = false; // tabs() keeps the menu away while this is true
function step(title, sub, ...kids) {
  onStep = true; view.replaceChildren(h('header', { class: 'bar main' }, h('button', { class: 'mark', 'aria-label': 'ApnaTube, Home', onclick: () => go('') }, logo(), h('span', null, 'ApnaTube')), h('span', { class: 'grow' }), gear(true)),
    h('div', { class: 'step' }, h('h1', null, title), h('p', { class: 'lead' }, flow(sub)), ...kids));
}
// The cursor is always in the box to fill in. A phone shuts its keyboard when that box goes away, so while a step is checked this unseen one keeps it open.
let keys = null;
const holdKeys = () => { if (!matchMedia('(pointer:coarse)').matches) return; if (!keys) document.body.append(keys = h('input', { class: 'keys', tabindex: -1, 'aria-hidden': 'true', autocomplete: 'off' })); keys.focus({ preventScroll: true }); };
function form(fields, button, done, ...below) {
  const hint = h('div', { class: 'tells', 'aria-live': 'polite' }), rows = fields.map(f => {
    const id = 'f-' + f.name, last = f === fields[fields.length - 1];
    const input = h('input', { id, type: f.secret ? 'password' : 'text', name: f.name, placeholder: ' ', autocomplete: f.auto, autocapitalize: f.caps || 'none', autocorrect: 'off', spellcheck: 'false', maxlength: f.max || 64, readonly: !!f.change, tabindex: f.change ? -1 : null, passwordrules: f.auto === 'new-password' && 'minlength: 12;', enterkeyhint: last ? 'go' : 'next' });
    const side = f.change ? h('button', { type: 'button', class: 'text', onclick: () => go(f.change) }, 'Change') : f.secret && h('button', { type: 'button', class: 'text', hidden: true, onclick: () => { const on = input.type === 'password'; input.type = on ? 'text' : 'password'; side.textContent = on ? 'Hide' : 'Show'; input.focus(); } }, 'Show');
    if (f.value) input.value = f.value;
    input.addEventListener('input', () => { if (f.tidy) { const at = input.selectionEnd === input.value.length, t = f.tidy(input.value); if (t !== input.value) { input.value = t; if (at) input.setSelectionRange(t.length, t.length); } } if (f.secret) side.hidden = !input.value; look(input); });
    input.addEventListener('focus', () => look(input));
    return { f, input, el: boxed(input, f.label, side, f.change) };
  });
  const act = h('button', { class: 'btn save', type: 'submit' }, button), good = r => (r.f.test || (v => v.length > 0))(r.input.value); let wait = false;
  const tell = (t, fine) => { hint.replaceChildren(...(fine ? [icon('check')] : []), h('span', null, t || '')); hint.classList.toggle('good', !!fine); };
  function look(input) {
    act.disabled = wait || !rows.every(good); const r = rows.find(r => r.input === input); if (!r) return;
    const fine = !!r.f.fine && good(r); tell(fine ? r.f.fine(input.value) : r.f.hint, fine);
  }
  const fault = x => {
    const name = x.code === 'taken' && rows.find(r => r.f.name === 'username' && !r.f.change);
    (name || rows[x.code === 'wrong' && rows[0].f.name === 'old' ? 0 : rows.length - 1]).input.focus(); tell(say1(x)); if (name && x.ideas.length) hint.append(h('div', { class: 'ideas' }, x.ideas.map(t => h('button', { type: 'button', class: 'chip', onclick: () => { name.input.value = t; look(name.input); act.focus(); } }, t))));
  };
  const e = h('form', { class: 'form', novalidate: true, onsubmit: async ev => {
    ev.preventDefault(); const next = rows.find(r => !good(r)); if (next) { next.input.focus(); return tell(next.input.value && next.f.short); } if (wait) return;
    wait = true; act.disabled = true; act.textContent = 'One moment'; holdKeys(); const mine = turn;
    try { await done(Object.fromEntries(rows.map(r => [r.f.name, r.input.value]))); } catch (x) { if (mine === turn) fault(x.code ? x : new Trouble('busy')); }
    if (document.activeElement === keys) keys.blur(); wait = false; act.textContent = button; act.disabled = !rows.every(good);
  } }, h('div', { class: 'room' }, rows.map(r => r.el), fields.map(f => f.help), hint), act, below);
  look(); const first = rows.find(r => !r.input.value) || rows[0]; queueMicrotask(() => { if (e.isConnected) first.input.focus({ preventScroll: true }); }); return e; // within the tap, so an iPhone opens its keyboard
}
const nameField = more => Object.assign({ name: 'username', label: 'Username', auto: 'username', max: 20, short: 'Make it 3 or more characters', test: v => NAME.test(v), tidy: v => v.toLowerCase().replace(/[\s.-]+/g, '_').replace(/[^a-z0-9_]/g, '') }, more);
const RULE = 'Use 8 or more characters.';
const newField = label => ({ name: 'passcode', label, secret: true, auto: 'new-password', short: 'Make it 8 or more characters', test: v => PASS.test(v) });
const oldField = (label, name, help) => ({ help, name: name || 'old', label, secret: true, auto: 'current-password' });
const codeField = { name: 'code', label: 'Access code', auto: 'one-time-code', caps: 'characters', max: 16, test: v => CODE.test(v.replace(/ /g, '')), tidy: v => spaced(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)) };
const spaced = c => c.replace(/(.{4})(?=.)/g, '$1 ');
const link = (text, path, cls = 'more') => h('button', { type: 'button', class: cls, onclick: () => go(path) }, text);
let draft = { username: '', code: '' }; // what earlier steps have settled. In memory only: a reload starts at the first step

// Who sees a collection is one choice of three: only me, who has its link, or everyone on my page. In one that is not private, each video and playlist is shown until it is turned off.
const WHO = ['Private', 'With a link', 'On my page'], whoOf = c => c.pub ? 2 : c.link ? 1 : 0, setWho = (c, k) => { delete c.pub; delete c.link; if (k) c[k === 2 ? 'pub' : 'link'] = true; };
const open1 = c => c.items.filter(i => !i.hide).length, seenOf = c => c.pub ? open1(c) : 0, shows = c => { const n = open1(c), all = c.items.length; return !whoOf(c) ? WHO[0] : !n ? 'Nothing shown' : !c.pub ? WHO[1] : n === all ? 'All shown' : n ? `${n} of ${all} shown` : 'Nothing shown'; };
const flip = (o, key, id) => { if (key === 'pub') setWho(o, o.pub ? 0 : 2); else { o[key] = !o[key]; if (!o[key]) delete o[key]; } save(); later(200); drawProfile('page', id); };
const turn1 = (name, on, fn) => h('button', { class: 'line', role: 'switch', 'aria-checked': String(on), onclick: fn }, h('span', { class: 'grow' }, name), h('i', { class: 'switch' }));
function drawProfile(sub, id) {
  const name = draft.username, first = path => { queueMicrotask(() => { location.replace('#/' + path); route(); }); };
  if (sub === 'code' && me) return drawCode();
  if (!me) {
    if (sub === 'in') return step('Welcome back', 'Your collections are waiting.', form([nameField({ value: name }), oldField('Passcode', 'passcode', link('Forgot passcode?', 'profile/reset', 'more help'))], 'Log in', async v => { draft.username = v.username; await begin(await ask('in', v)); toast('Logged in'); const id = wish; wish = null; go(id && col(id) ? 'c/' + id : ''); }, link('Sign up instead', 'profile')));
    // Forgot passcode: who, then the code, then the new passcode. Each one is checked before the next is asked.
    if (sub === 'reset') return step('Find your account', 'Start with your username.', form([nameField({ value: name })], 'Next', async v => { await ask('who', v); draft = { username: v.username, code: '' }; go('profile/reset-code'); }));
    if (sub === 'reset-code') return !name ? first('profile/reset') : step('Enter your access code', 'It is in the picture you saved.', form([nameField({ value: name, change: 'profile/reset' }), Object.assign({ help: h('p', { class: 'aid' }, flow('No picture? Open Account on a device where you are logged in, then Manage account.')) }, codeField)], 'Next', async v => { await ask('check', v); draft.code = v.code; go('profile/reset-new'); }));
    if (sub === 'reset-new') return !draft.code ? first('profile/reset') : step('Choose a new passcode', RULE, form([nameField({ value: name, change: 'profile/reset' }), newField('New passcode')], 'Save passcode', async v => { const r = await ask('reset', { username: name, code: draft.code, passcode: v.passcode }); draft = { username: name, code: '' }; await begin(r); me.renewed = true; keepMe(); go('profile/code'); }));
    if (sub === 'choose') return !name ? first('profile') : step('Choose a passcode', RULE, form([nameField({ value: name, change: 'profile' }), newField('Passcode')], 'Sign up', async v => { try { await begin(await ask('make', v)); } catch (x) { if (x.code !== 'taken') throw x; toast(WORDS.taken); return go('profile'); } go('profile/code'); }));
    return step('Choose a username', 'Use letters, numbers and underscores.', form([nameField({ value: name, fine: v => SITE.slice(8) + v })], 'Next', async v => { await ask('free', v); draft = { username: v.username, code: '' }; go('profile/choose'); }, link('Log in instead', 'profile/in'), fresh() && skipIt()));
  }
  if (sub === 'passcode') return step('Choose a new passcode', RULE, form([newField('New passcode')], 'Save passcode', async v => { const r = await ask('passcode', v, true), keep = me; signIn(r); me.version = keep.version; me.code = keep.code; me.renewed = keep.renewed; keepMe(); toast('New passcode saved. Your access code stays the same'); go('settings'); })); // the device in my hand is logged in, and that is the proof
  if (sub === 'delete') return step('Delete your account', 'Your page goes too. Your collections stay.', form([oldField('Your passcode', '', link('Forgot passcode?', 'profile/passcode', 'more help'))], 'Delete account', async v => { await ask('delete', v, true); me = null; keepMe(); try { localStorage.removeItem(OF); } catch {} toast('Account deleted'); go('settings'); }));
  const page = (bar1, ...kids) => view.replaceChildren(bar1, h('div', { class: 'page' }, ...kids)), S = up(me ? 'Account' : 'Settings', 'settings');
  const full = db.collections.filter(c => c.items.length), any = full.some(seenOf), C = sub === 'page' && id && full.find(c => c.id === id);
  if (C) return page(top1(C.name, up('My page', 'profile/page')), h('div', { class: 'seg who3', role: 'group', 'aria-label': 'Who can see it' }, WHO.map((t, k) => h('button', { 'aria-pressed': String(k === whoOf(C)), onclick: () => { setWho(C, k); save(); later(200); drawProfile('page', id); } }, t))),
    h('p', { class: 'note' }, flow(['Only you can see this collection.', 'Anyone with its link can see it. It is not on your page.', 'Everyone who opens your page can see it. It has its own link too.'][whoOf(C)])),
    whoOf(C) ? [open1(C) > 0 && h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: async () => { await sync(); go(pathOf(C)); } }, icon('out'), 'Open'), h('button', { class: 'btn', onclick: () => shareCollection(C) }, icon('share'), 'Share')), h('p', { class: 'note' }, 'Turn off what you want to keep to yourself.'), h('div', { class: 'lines' }, C.items.map(i => turn1([i.type === 'playlist' ? i.title : titleOf(i.yt), h('span', { class: 'sub' }, i.type === 'playlist' ? `Playlist, ${plural(i.ids.length, 'video')}` : about0(i.yt).by || 'Video')], !i.hide, () => flip(i, 'hide', id))))] : '');
  if (sub === 'page') return page(top1('My page', S), h('p', { class: 'lead' }, flow(full.length ? 'Choose what to show. Everyone who opens your page can see it.' : 'Your collections appear here once something is in them.')),
    h('div', { class: 'lines' }, full.map(c => h('div', { class: 'line two' }, h('button', { class: 'grow', onclick: () => go('profile/page/' + c.id) }, h('span', null, c.name, icon('next')), h('span', { class: 'sub' }, shows(c))),
      h('button', { class: 'tap', role: 'switch', 'aria-checked': String(!!c.pub), 'aria-label': 'Show ' + c.name, onclick: () => flip(c, 'pub') }, h('i', { class: 'switch' }))))),
    any && [h('p', { class: 'note url' }, SITE.slice(8) + me.username), h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: async () => { await sync(); go('@' + me.username); } }, icon('out'), 'Open'), h('button', { class: 'btn', onclick: () => sharePage(me.username) }, icon('share'), 'Share'))]);
  if (sub === 'access') return page(top1('Manage account', S), h('div', { class: 'lines' }, mineRow('New passcode', icon('next'), () => go('profile/passcode')), mineRow('Access code', icon('next'), () => go('profile/code')), mineRow('Delete account', icon('bin'), () => go('profile/delete'))));
  drawSettings();
}
const mineRow = (name, value, fn, more) => h('button', Object.assign({ class: 'line', onclick: fn }, more), h('span', { class: 'grow' }, name), value);
// The top of the one page about me. The settings follow below it.
function mineFirst() {
  if (!me) return [h('p', { class: 'lead' }, flow('Your collections on every device, and a page of your own to share.')), h('div', { class: 'pair' }, h('button', { class: 'btn quiet', onclick: () => go('profile/in') }, 'Log in'), h('button', { class: 'btn', onclick: () => go('profile') }, 'Sign up'))];
  const n = db.collections.filter(seenOf).length;
  return [h('p', { class: 'lead who' }, me.username), h('div', { class: 'lines' }, me.code && mineRow('Save your access code', icon('next'), () => go('profile/code')), mineRow('My page', [h('span', { class: 'val' }, n ? `${n} shown` : 'Private'), icon('next')], () => go('profile/page')), mineRow('Manage account', icon('next'), () => go('profile/access'))), h('h2', { class: 'part' }, 'Settings')];
}
/* A collection has its own address inside my page. On my page: @name/my-talks, easy to read and to type. Only with a link: @name/my-talks.ID, and that end cannot be guessed.
   Sharing a private one opens it to who has the link, and to nobody else: it does not come on the page. */
const ownerOf = g => g.replace(/^@/, '').split(/[/.]/)[0], slug = t => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, ''); // the database makes the same words (page_one)
function pathOf(c, name, among) { const words = slug(c.name), listed1 = among || db.collections.filter(x => seenOf(x)); return `@${name || me.username}/` + (words && listed1.some(x => x.id === c.id) && listed1.filter(x => slug(x.name) === words).length === 1 ? words : (words ? words + '.' : '') + c.id.split('.').pop()); }
let wish = null; // a collection someone wanted to share before they had an account
async function shareCollection(C) {
  if (!me) { wish = C.id; toast('Sign up first, then share it'); return go('profile'); }
  if (!open1(C)) return go('profile/page/' + C.id); const was = whoOf(C); if (!was) { setWho(C, 1); save(); }
  const undo = () => { if (was) return; const c = col(C.id); if (c) { setWho(c, 0); save(); } };
  if (!await sync()) { undo(); return toast('Connect to the internet to share it'); }
  C = col(C.id); if (!C) return; // it may have come back from the server as a new copy
  if (await sendLink(C.name, ROOT + pathOf(C), `${C.name}, on ApnaTube`, was ? undefined : 'Link copied. Anyone with it can see this collection') === false) undo();
  if (/^#\/profile\/page\//.test(location.hash)) route();
}
async function sharePage(name) {
  if (me && me.username === name) await sync(); const url = SITE + name;
  sendLink(name + ' on ApnaTube', url);
}
async function leaveProfile() { // only after everything is saved in the profile. Then this device is clean for the next person.
  clearTimeout(soon); soon = null; if (!await sync() || canon(db) !== canon(JSON.parse(localStorage.getItem(BASE) || 'null'))) return toast('Connect to the internet to log out');
  const p = me && me.access; if (now) closePlayer(); me = null; keepMe(); replaceLibrary(blank()); only = null; try { for (const k of ['.copy', '.day', '.damaged', '.of']) localStorage.removeItem(KEY + k); } catch {}
  send('/auth/v1/logout?scope=local', {}, p).catch(() => {}); toast('Logged out'); go('');
}

/* ---------- the access code, as a picture ---------- */
// Phones read the words in a picture: Photos finds it by "ApnaTube", and the full address in it opens with a tap.
async function picture(name, code) {
  try { await Promise.all(['500 72px Figtree', '600 60px Figtree', '400 44px Figtree'].map(f => document.fonts.load(f))); } catch {}
  const c = h('canvas', { width: 1080, height: 681, class: 'picture', role: 'img', 'aria-label': `ApnaTube. Username ${name}. Access code ${spaced(code)}` }), x = c.getContext('2d');
  const text = (t, X, Y, size, weight, ink) => { x.font = `${weight} ${size}px Figtree, system-ui, sans-serif`; x.fillStyle = ink; while (x.measureText(t).width > 888) x.font = `${weight} ${size -= 4}px Figtree, system-ui, sans-serif`; x.fillText(t, X, Y); };
  x.fillStyle = '#0A0A0A'; x.fillRect(0, 0, 1080, 681); const box = (X, Y, w, t, r, a) => { x.globalAlpha = a; x.fillStyle = '#F5F5F5'; x.beginPath(); x.roundRect(X, Y, w, t, r); x.fill(); x.globalAlpha = 1; };
  x.save(); x.translate(96, 66); x.scale(.23, .23); x.translate(-98, -120); box(98, 184, 26, 144, 13, .42); box(142, 154, 34, 204, 17, .7); box(194, 120, 220, 272, 46, 1);
  const play = new Path2D('M276 210v92l74-46z'); x.fillStyle = x.strokeStyle = '#0A0A0A'; x.lineWidth = 26; x.lineJoin = 'round'; x.fill(play); x.stroke(play); x.restore();
  text('ApnaTube', 194, 119, 60, 600, '#F5F5F5'); text('Username', 96, 226, 44, 400, '#B5B5B5'); text(name, 96, 304, 72, 500, '#F5F5F5'); text('Access code', 96, 388, 44, 400, '#B5B5B5'); text(spaced(code), 96, 466, 72, 500, '#F5F5F5');
  text('Forgot passcode? Use access code to reset', 96, 560, 44, 400, '#B5B5B5'); text(SITE.slice(0, -2), 96, 622, 48, 500, '#F5F5F5'); return c;
}
const newOne = (code, mine) => { if (!me) return; me.code = code; me.renewed = true; keepMe(); if (mine === turn) route(); };
async function drawCode() {
  const mine = turn, name = me.username, spot = h('div', { class: 'spot' }), apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const saved = h('button', { class: 'btn' }, icon('save'), 'Save'), give = h('button', { class: 'btn quiet' }, icon('share'), 'Share');
  const kept = () => { if (me && me.code) { me.code = null; delete me.renewed; keepMe(); } }; // once it is saved, the code leaves this device
  // Three moments, three things to know: the first one, a new one in place of it, and looking at it again.
  const words = !me.code ? ['Your access code', 'It helps if you forget your passcode.'] : me.renewed ? ['Save your new access code', 'It replaces the one you had.'] : ['Save your access code', 'It helps if you forget your passcode.'];
  step(...words, h('div', { class: 'room' }, spot), h('div', { class: 'pair' }, give, saved), me.code ? h('button', { type: 'button', class: 'more', onclick: () => { const id = wish; wish = null; id && col(id) ? go('c/' + id) : closeSettings(); } }, 'Continue')
    : h('button', { type: 'button', class: 'more', onclick: async e => { e.currentTarget.disabled = true; try { newOne((await ask('code', { fresh: true }, true)).code, mine); } catch (x) { if (mine === turn) { toast(say1(x)); route(); } } } }, 'Get a new access code')); // for when someone else saw the picture
  // Saved before: the server gives the same code again, to a device that is logged in.
  give.disabled = saved.disabled = true; let code = me.code; if (!code) try { const r = await ask('code', {}, true); if (r.renewed) return newOne(r.code, mine); code = r.code; } catch (e) { if (mine === turn) { toast(say1(e)); go('profile/access'); } return; }
  const c = await picture(name, code); if (mine !== turn) return; give.disabled = saved.disabled = false; spot.replaceChildren(c); const blob = await new Promise(ok => c.toBlob(ok, 'image/png')), f = new File([blob], `ApnaTube access code ${name}.png`, { type: 'image/png' }), can = !!(navigator.canShare && navigator.canShare({ files: [f] }));
  const down = () => { download(f); kept(); toast('Picture saved'); };
  // Where a browser has no share menu, the picture is copied, ready to paste in a chat. An iPhone saves to Photos from its own menu.
  const copy = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); kept(); toast('Picture copied'); } catch { down(); } };
  const share1 = async () => { if (!can) return copy(); try { await navigator.share({ files: [f] }); kept(); } catch (e) { if (e.name !== 'AbortError') copy(); } };
  give.onclick = share1; saved.onclick = apple && can ? share1 : down;
}

/* ---------- someone's page ---------- */
/* What I see there stays theirs. Their collections live in 'guests', never in my library, and their ids start with @name, so the two can never be mixed.
   Watching there keeps my place in a video, like anywhere, but never changes what my own Home shows. */
const pages = {}; let guests = [];
const seat = (name, d, one) => { pages[one ? name + '/' + one : name] = d; guests = [...guests.filter(c => c.shared), ...d.collections.map(c => Object.assign({}, c, { id: `@${name}.${c.id}`, guest: '@' + name + (one ? '/' + one : '') }))]; for (const c of d.collections) for (const id in c.videos) { const v = about0(id); if (!v.title) Object.assign(v, { title: c.videos[id].title, by: c.videos[id].by, at: Date.now() }); } };
async function fetchPage(name, one) { if (!NAME.test(name)) return null; const which = one && one.split('.').pop(); return one ? TAG.test(which) ? send('/rest/v1/rpc/apnatube_collection', { who: name, which }) : null : send('/rest/v1/rpc/apnatube_page', { who: name }); }
// A video on someone's page, opened by its address or after a reload: get the page first, then play.
async function reopen(id) {
  const [name, one] = id.slice(1).split('.'), at = location.hash; view.replaceChildren(bar(h('h1', null, name))); pv.hidden = true; view.hidden = false;
  try { let d = await fetchPage(name), only1; if (!d || !d.collections.some(c => c.id === one)) { only1 = await fetchPage(name, one); d = only1 || d; } if (location.hash !== at) return; if (d) seat(name, d, only1 && one); } catch {} if (location.hash === at) guests.some(c => c.id === id) ? route() : location.replace('#/@' + name);
}
const twin = C => db.collections.find(c => sameName(c, C)), holds = (c, i) => c.items.some(x => x.type === i.type && x.yt === i.yt);
async function drawPublic(name, rest) {
  name = name.toLowerCase(); const mine = turn, own = !!me && me.username === name, one = rest || '', key = one ? name + '/' + one : name, share2 = h('button', { class: 'icon', 'aria-label': 'Share this ' + (one ? 'collection' : 'page'), onclick: () => one ? sendLink(guests.find(c => !c.shared).name, SITE + key) : sharePage(name) }, icon('share')), title = h('h1', null, name);
  const paint = d => {
    seat(name, d, one);
    const all = C => { const t = twin(C), have = !!t && C.items.every(i => holds(t, i)); return !own && h('button', { class: 'text', disabled: have, onclick: () => addGuest(null, C) }, icon(have ? 'check' : 'plus'), have ? 'Added' : 'Add all'); }, one1 = (C, i) => { const c = card(C, i); if (!own) c.append(plus1(i)); return c; };
    // The same menu as everywhere, and the same plus: on one video, on a playlist, or on all of a collection. Where it goes is always asked on Add.
    const next = !me && h('button', { onclick: () => go(fresh() ? '' : 'profile') }, fresh() ? 'Make your own ApnaTube' : 'Sign up to keep yours on every device');
    const theirs1 = guests.filter(c => !c.shared), C1 = one && theirs1[0], top = C1 ? top1(C1.name, d.more ? up(name, '@' + name) : []) : bar(title); top.lastChild.before(share2); if (C1) top.querySelector('.where').classList.add('path');
    // One collection looks like my own: its name on top, its videos below. On the page each name opens it.
    view.replaceChildren(top, ...(C1 ? [h('div', { class: 'shelf-head by' }, h('p', { class: 'sub' }, `${plural(tally(C1).all, 'video')}, curated by ${name}`), h('span', { class: 'grow' }), all(C1)), gradually(h('div', { class: 'grid' }), C1.items, i => one1(C1, i))]
      : [h('p', { class: 'lead' }, 'The best of YouTube, curated by ' + name), ...theirs1.map(C => h('section', { class: 'shelf' }, h('div', { class: 'shelf-head' }, h('button', { class: 'shelf-head', onclick: () => go(pathOf(C, name, theirs1)) }, h('h2', null, C.name), icon('next')), h('span', { class: 'grow' }), all(C)),
        h('div', { class: 'rail', tabindex: 0, 'aria-label': C.name }, C.items.map(i => one1(C, i)))))]),
      own ? '' : h('div', { class: 'end' }, next, next && h('br'), h('button', { class: 'soft', onclick: e => { e.currentTarget.disabled = true; ask('report', { username: name }).then(() => toast('Thank you. We will take a look'), x => toast(say1(x))); } }, 'Report this page'))); };
  if (pages[key]) paint(pages[key]); else view.replaceChildren(bar(title));
  let d = null, off = null; try { d = await fetchPage(name, one); } catch (e) { off = e; } if (mine !== turn) return;
  if (d) { if (canon(d) !== canon(pages[key] || null)) paint(d); return; }
  if (off && pages[key]) return; delete pages[key]; if (one && !off) { location.replace('#/@' + name); return route(); } // renamed or private now: the page is still there // no internet: what was loaded stays. Switched off by its owner: gone.
  view.replaceChildren(bar(title), h('div', { class: 'blank' }, h('b', null, off ? 'Almost there' : 'Nothing to show yet'), h('p', null, off ? say1(off) : 'This page opens once a collection is shown on it.'), h('button', { class: 'btn', onclick: () => off ? route() : go('') }, off ? 'Try again' : 'Open Home')));
}
// A plus on what is not mine yet, a tick once it is. The tick still opens Add, for another collection.
function plus1(it) { const mine = db.collections.some(c => holds(c, it)); return h('button', { class: 'icon', 'aria-label': (mine ? 'Added. Add again: ' : 'Add ') + (it.type === 'playlist' ? it.title : titleOf(it.yt)), onclick: () => addGuest(it) }, icon(mine ? 'check' : 'plus')); }
