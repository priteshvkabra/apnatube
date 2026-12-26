'use strict';
/* ApnaTube: my own library of chosen YouTube videos.
   Collections hold single videos and playlists. Everything is saved on this device. */

/* ---------- saving ---------- */
const KEY = 'apnatube.v1';
/* Two parts that must never mix.
   Could be shared one day: collections, and videos (title and channel only).
   Always private:           seen (progress and counts), at (place in a playlist), habit, last.
   Who sees a collection: nobody, anyone with its link ('link'), or everyone on my page ('pub'), and in it everything but what has 'hide'. The database checks both.
   gone remembers what was deleted and when, so a second device can never bring it back. */
const blank = () => ({ v: 1, collections: [], videos: {}, seen: {}, at: {}, habit: {}, gone: {}, last: null });
let db = blank();
// If the saved library is ever damaged, use yesterday's copy, and keep the damaged one instead of overwriting it.
function load() {
  const read = k => { try { const d = JSON.parse(localStorage.getItem(k)); return validBackup(d) ? d : null; } catch { return null; } };
  let raw = null; try { raw = localStorage.getItem(KEY); } catch {}
  lastRaw = raw;
  const good = read(KEY), d = good || (raw && read(KEY + '.copy'));
  if (d) db = Object.assign(blank(), d);
  learnState();
  try {
    if (raw && !good) localStorage.setItem(KEY + '.damaged', raw);
    const day = new Date().toDateString();
    if (good && localStorage.getItem(KEY + '.day') !== day) { localStorage.setItem(KEY + '.copy', raw); localStorage.setItem(KEY + '.day', day); }
  } catch {}
}
// Every save notes by itself which collection changed, and what was removed. No screen has to remember to do it.
let known = new Map();
const looksOf = c => JSON.stringify([c.name, c.items, !!c.pub, !!c.link, c.from || 0]); // from: playlists that were added as single videos, and what was in them then
function learnState() { known = new Map(); for (const c of db.collections) { known.set(c.id, looksOf(c)); for (const i of c.items) known.set(i.id, ''); } }
function stamp() {
  const t = Date.now(), here = new Set(); delete db.days; // the first release counted minutes a day. Nobody needs that.
  for (const c of db.collections) {
    here.add(c.id); for (const i of c.items) here.add(i.id);
    if (!c.made) c.made = t; if (known.get(c.id) !== looksOf(c)) c.changed = t;
  }
  for (const id of known.keys()) if (!here.has(id)) db.gone[id] = t;
  for (const id of here) delete db.gone[id]; // Undo brings it back
  learnState();
}
/* Two tabs, or an old one waking up after hours, must never undo each other's work.
   Before writing, look whether someone else has written. If so, bring both together. */
let lastRaw = null, warned = false;
function theirs() {
  let raw = null; try { raw = localStorage.getItem(KEY); } catch {}
  if (!raw || raw === lastRaw) return null;
  try { const d = JSON.parse(raw); return validBackup(d) ? { raw, d: Object.assign(blank(), d) } : null; } catch { return null; }
}
// One collection, changed on both sides: what was added on either side stays, what was deleted on either side goes, and nothing is there twice.
// base: how it was before both. Without one, the list of deletions (gone) tells what was deleted and what is new.
const same2 = (x, y) => canon(x) === canon(y), sameName = (x, y) => x.name.trim().toLowerCase() === y.name.trim().toLowerCase();
function blend(base, a, b, goneA, goneB) {
  if (base && same2(a, base)) return b; if (base && same2(b, base)) return a;
  const [x, y] = (a.changed || 0) > (b.changed || 0) ? [a, b] : [b, a], out = Object.assign({}, x, { changed: x.changed }), was = new Map(base ? base.items.map(i => [i.id, i]) : []);
  if (base) for (const k of ['name', 'pub', 'link', 'from']) if (same2(x[k], base[k])) { if (y[k] === undefined) delete out[k]; else out[k] = y[k]; } // the side that changed it
  const has = c => new Set(c.items.map(i => i.id)), inA = has(a), inB = has(b), left = i => inA.has(i.id) && inB.has(i.id) || !(base ? was.has(i.id) : (inA.has(i.id) ? goneB : goneA)[i.id]);
  const order = c => c.items.filter(i => was.has(i.id) && inA.has(i.id) && inB.has(i.id)).map(i => i.id).join(), moved = c => !!base && order(c) !== order(base);
  const main = moved(y) && !moved(x) ? y : x, other = main === x ? y : x, inMain = has(main), inOther = has(other);
  const pick = i => { const p = x.items.find(j => j.id === i.id), q = y.items.find(j => j.id === i.id); return !p ? q : !q ? p : was.has(i.id) && same2(p, was.get(i.id)) ? q : p; };
  const list = main.items.filter(left).map(pick); let at = -1;
  for (const i of other.items) { // the other side's additions keep their place: after the one they stood behind
    const k = list.findIndex(j => j.id === i.id); if (k >= 0) { at = k; continue; }
    if (inMain.has(i.id) || !left(i) || list.some(j => j.type === i.type && j.yt === i.yt)) continue;
    do at++; while (at < list.length && !inOther.has(list[at].id)); list.splice(at, 0, i);
  }
  out.items = list; return out;
}
function merge(base, a, b) { // base: what both started from. a: this tab. b: the other one.
  const same = same2, out = Object.assign(blank(), b), gone = Object.assign({}, b.gone);
  for (const k in a.gone) gone[k] = Math.max(gone[k] || 0, a.gone[k]);
  const by = d => new Map(d.collections.map(c => [c.id, c])), B0 = by(base), A = by(a), B = by(b), all = new Map();
  for (const id of [...A.keys(), ...B.keys()]) if (!all.has(id)) all.set(id, A.has(id) && B.has(id) ? blend(B0.get(id), A.get(id), B.get(id), a.gone || {}, b.gone || {}) : A.get(id) || B.get(id));
  for (const [id, c] of all) if (gone[id] > (c.changed || 0)) all.delete(id); // deleted after its last change
  for (const [id, c] of [...all]) if (!B0.has(id) && !B.has(id)) { // the same new name on both sides is one collection, not two
    const t = [...all.values()].find(t => !B0.has(t.id) && !A.has(t.id) && sameName(t, c)); if (!t) continue;
    all.set(t.id, Object.assign(blend(null, t, Object.assign({}, c, { changed: 0 }), {}, {}), { changed: Date.now() })); all.delete(id); gone[id] = Date.now(); // brought together now, so an earlier deletion of one half does not take the other
  }
  out.collections = [...all.values()];
  for (const c of out.collections) { delete gone[c.id]; for (const i of c.items) delete gone[i.id]; } out.gone = gone;
  for (const part of ['videos', 'seen', 'at', 'habit']) { out[part] = Object.assign({}, b[part]); for (const k in a[part]) if (!(k in b[part]) || !same(a[part][k], base[part][k])) out[part][k] = a[part][k]; }
  for (const k of ['last', 'manual', 'rate', 'theatre', 'loop']) if (!same(a[k], base[k])) out[k] = a[k];
  return out;
}
// The library was replaced while something plays: hold on to the same video in the new one.
function reseat() { if (now) { const C = col(now.C.id), it = C && C.items.find(i => i.id === now.it.id); if (it) { now.C = C; now.it = it; } } }
function together(t) {
  let base = blank(); try { if (lastRaw) base = Object.assign(blank(), JSON.parse(lastRaw)); } catch {}
  db = merge(base, db, t.d); lastRaw = t.raw; learnState();
  reseat();
}
function save() {
  stamp(); const t = theirs(); if (t) together(t);
  try { const raw = JSON.stringify(db); localStorage.setItem(KEY, raw); lastRaw = raw; warned = false; if (wideScreen.matches) drawMine(); changed(); return true; }
  catch { if (!warned) toast('This browser is not saving. Save a backup in Settings.'); warned = true; return false; }
}
const busy = () => /^#\/(add|play|v\/|p\/|profile)/.test(location.hash) || sheet.open || (document.activeElement && document.activeElement.tagName === 'INPUT');
function catchUp() { // another tab changed something, or this one has just come back
  const t = theirs(); if (!t) return; stamp(); together(t);
  if (!busy()) route();
}
addEventListener('storage', e => { if (e.key === KEY) catchUp(); if (e.key === ME) { readMe(); if (/^#\/(settings|profile$)/.test(location.hash)) route(); } });
addEventListener('pageshow', e => { if (e.persisted) catchUp(); });
function replaceLibrary(d) { // a restored backup keeps its own dates, and what it does not have counts as deleted
  const had = [...known.keys()]; db = Object.assign(blank(), d); learnState();
  for (const id of had) if (!known.has(id)) db.gone[id] = Date.now(); save();
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const vid = id => db.seen[id] || (db.seen[id] = {}); // my progress: t, d, done, p, rep
const about0 = id => db.videos[id] || (db.videos[id] = {}); // the video itself: title, by, at
const col = id => db.collections.find(c => c.id === id) || guests.find(c => c.id === id); // mine, or from the page I am visiting
const home = (C, rest) => C.guest || 'c/' + C.id + (rest || '');
const idsOf = it => it.type === 'playlist' ? it.ids : [it.yt];

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
const PATHS = {
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', more: 'M5 12h.01M12 12h.01M19 12h.01',
  list: 'M4 7h16M4 12h16M4 17h10', repeat: 'M17 3l3 3-3 3M4 11V9a3 3 0 013-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 01-3 3H4',
  grip: 'M5 9h14M5 15h14', check: 'M5 12.500l4.500 4.500L19 7.500', edit: 'M4 20h4L19 9l-4-4L4 16z', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  move: 'M4 7h6l2 2h8v10H4zM12 12v5M9.500 14.500L12 17l2.500-2.500', fresh: 'M20 11a8 8 0 10-2.300 6M20 5v6h-6', out: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5',
  save: 'M12 4v11M7.500 11L12 15.500 16.500 11M5 20h14', load: 'M12 16V5M7.500 9L12 4.500 16.500 9M5 20h14', sort: 'M8 5v14M4.500 8.500L8 5l3.500 3.500M16 19V5M12.500 15.500L16 19l3.500-3.500',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M6 11H5v9h14v-9h-1', wide: 'M3 6h18v12H3zM7 12H5.500M7 12l-1.500-1.500M7 12l-1.500 1.500M17 12h1.500M17 12l1.500-1.500M17 12l1.500 1.500', close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z', shelves: 'M7 4h10M5 8h14M3.500 12h17v8h-17z',
  light: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M5.600 18.400l1.100-1.100M17.300 6.700l1.100-1.100', dark: 'M20 14.500A8.500 8.500 0 119.500 4 6.500 6.500 0 0020 14.500z',
  system: 'M12 3.500a8.500 8.500 0 100 17 8.500 8.500 0 000-17zM12 3.500v17M13.500 4.500v15M15 5v14M16.500 6v12M18 7.500v9M19.300 9.500v5',
  menu: 'M4 7h16M4 12h16M4 17h16', cut: 'M8.200 8.200L20 19M8.200 15.800L20 5M6 3.800a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400zM6 14.800a2.700 2.700 0 100 5.400 2.700 2.700 0 000-5.400z', minus: 'M6 12h12',
  gear: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4', play: 'M8 5.500v13l11-6.500z', undo: 'M9 7L4 12l5 5M4 12h10a5 5 0 015 5v1'
};
function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', PATHS[name]);
  if (name === 'play') s.setAttribute('data-solid', ''); if (name === 'more') p.setAttribute('stroke-width', '2.800');
  s.append(p); return s;
}
// The app icon without its tile, so it sits quietly beside the name and follows light and dark.
function logo() {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '98 120 316 272'); s.setAttribute('aria-hidden', 'true');
  [['rect', { x: 98, y: 184, width: 26, height: 144, rx: 13, opacity: .42 }], ['rect', { x: 142, y: 154, width: 34, height: 204, rx: 17, opacity: .7 }], ['rect', { x: 194, y: 120, width: 220, height: 272, rx: 46 }], ['path', { d: 'M276 210v92l74-46z' }]]
    .forEach(([t, a]) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); s.append(e); });
  return s;
}
// Text fills its line and breaks where the line is full, like in a book. Only two things are held together: a short first word
// with the next one, and the last two words, so no word is ever left alone at an end.
const flow = t => t.replace(/([.?!]) (\S{1,3}) /g, '$1 $2\u00a0').replace(/ (\S+)$/, '\u00a0$1');
let toastTimer;
let toastAt = 0;
function toast(text, undo, does = 'Undo') { // does: what its button does
  toastAt = Date.now();
  const e = $('toast'), hide = () => e.classList.remove('show'); e.replaceChildren(h('span', null, text), undo ? h('button', { onclick: () => { hide(); undo(); } }, does) : '', undo ? h('button', { 'aria-label': 'Close', onclick: hide }, icon('close')) : '');
  e.classList.toggle('acts', !!undo); e.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(hide, undo ? 7000 : 2600);
}
// Changes happen at once and can be taken back, so nothing has to ask "are you sure?"
function undoable(text, change) {
  if (now) closePlayer();
  const copy = () => JSON.parse(JSON.stringify(db)), before = copy(); change(); save(); const after = copy();
  toast(text, () => { // only this change is taken back. What came in from another device meanwhile stays.
    if (now) closePlayer(); const gone = db.gone; db = merge(after, Object.assign({}, after, { collections: before.collections, habit: before.habit, gone: {} }), Object.assign({}, db, { gone: {} })); db.gone = gone; save(); route(); });
}
// What was just added goes out again, and so does a collection made only for it. Anything done since then stays.
function takeBack(id, put, made) {
  const c = db.collections.find(c => c.id === id); if (!c) return; if (now && put.includes(now.it.id)) closePlayer();
  c.items = c.items.filter(i => !put.includes(i.id)); if (made && !c.items.length) db.collections = db.collections.filter(x => x !== c); save();
}
function download(file) { const a = h('a', { href: URL.createObjectURL(file), download: file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
async function sendLink(title, url, text, copied = 'Link copied') { // a phone shares, a computer copies. false: changed their mind
  if (navigator.share && matchMedia('(pointer:coarse)').matches) try { return await navigator.share(text ? { title, text, url } : { title, url }); } catch (e) { if (e.name === 'AbortError') return false; }
  try { await navigator.clipboard.writeText(url); toast(copied); } catch { toast(url); }
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function clock(s) {
  s = Math.max(0, Math.round(s)); const H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, S = String(s % 60).padStart(2, '0');
  return H ? `${H}:${String(M).padStart(2, '0')}:${S}` : `${M}:${S}`;
}
const titleOf = id => about0(id).title || 'YouTube video';
const kind = v => !v || !v.rep || !v.rep.on ? 'off' : v.rep.m || (v.rep.n ? 'count' : 'always'); // how this one video repeats
const repOf = v => kind(v) === 'count' ? v.rep : null; // switched off keeps its count, so a stray tap loses nothing

/* ---------- reading links ---------- */
const ID = /^[\w-]{11}$/;
function readLink(text) {
  const own = String(text || '').match(/apnatube\.vercel\.app\/(?:#\/)?v\/([\w-]{11})([\w-]*)/i); if (own) return { video: own[1], list: null, cut: readParts(own[2]) }; // shared from ApnaTube: its parts come along
  const own2 = String(text || '').match(/apnatube\.vercel\.app\/(?:#\/)?p\/([\w.-]{10,})/i), P = own2 && readList(own2[1]); if (P) return { video: null, list: P.yt, cuts: P.cut };
  const m = String(text || '').match(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\/[^\s"'<>]*/i);
  if (!m) return null;
  let u; try { u = new URL(/^https?:/i.test(m[0]) ? m[0] : 'https://' + m[0]); } catch { return null; }
  const parts = u.pathname.split('/').filter(Boolean);
  let video = u.searchParams.get('v');
  if (/youtu\.be$/i.test(u.hostname)) video = parts[0];
  else if (['shorts', 'live', 'embed', 'v'].includes(parts[0])) video = parts[1];
  if (!ID.test(video || '')) video = null;
  let list = u.searchParams.get('list'), locked = false;
  if (list && !/^[\w-]{2,}$/.test(list)) list = null;
  // Watch Later, Liked videos and Mixes belong to the signed-in account, so no app can read them.
  if (list && /^(WL|LL|LM|HL$|RD)/.test(list)) { list = null; locked = true; }
  return video || list ? { video, list } : { locked };
}
async function about(kind, id) {
  const page = kind === 'playlist' ? `https://www.youtube.com/playlist?list=${id}` : `https://www.youtube.com/watch?v=${id}`;
  for (const base of ['https://www.youtube.com/oembed?format=json&url=', 'https://noembed.com/embed?url=']) {
    try {
      const r = await fetch(base + encodeURIComponent(page), { signal: AbortSignal.timeout(8000) });
      if (r.status === 404 || r.status === 400) return { missing: true };
      if (r.status === 401 || r.status === 403) return { blocked: true };
      const j = await r.json(); if (j.title) return { title: j.title, by: j.author_name || '' };
    } catch {}
  }
  return {};
}
const MONTH = 30 * 864e5, asking = new Set();
async function learn(id) { // fetch a title once, and refresh it monthly
  const v = about0(id); if (asking.has(id) || (v.title && Date.now() - (v.at || 0) < MONTH)) return;
  asking.add(id); const a = await about('video', id); asking.delete(id);
  if (!a.title) return;
  Object.assign(about0(id), { title: a.title, by: a.by, at: Date.now() }); save();
  document.querySelectorAll(`[data-v="${id}"]`).forEach(e => { e.textContent = a.title; });
  document.querySelectorAll(`[data-o="${id}"]`).forEach(e => e.setAttribute('aria-label', 'Options for ' + a.title));
  document.querySelectorAll(`[data-by="${id}"]`).forEach(e => { e.textContent = a.by; });
  if (now) drawInfo();
}

/* ---------- YouTube player ---------- */
let ytReady;
function loadYT() {
  return ytReady || (ytReady = new Promise((ok, no) => {
    const s = h('script', { src: 'https://www.youtube.com/iframe_api' }), fail = () => { ytReady = null; s.remove(); no(new Error('offline')); }, late = setTimeout(fail, 15000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(late); ok(window.YT); };
    s.onerror = () => { clearTimeout(late); fail(); }; document.head.append(s);
  }));
}
// Reads the video list of a playlist using a normal, visible YouTube player.
async function readPlaylist(list, box) {
  const YT = await loadYT(), slot = h('div'); box.replaceChildren(slot);
  return new Promise((ok, no) => {
    let tries = 0, timer;
    const p = new YT.Player(slot, {
      width: '100%', height: '100%', playerVars: { listType: 'playlist', list, playsinline: 1, rel: 0, origin: location.origin },
      events: { onReady: () => { timer = setInterval(() => {
        // An unavailable first video raises an error, but the list still arrives. So wait for the list, not the error.
        const ids = p.getPlaylist && p.getPlaylist(); tries++;
        if (ids && ids.length) { clearInterval(timer); ok([...new Set(ids)]); }
        else if (tries > 40 || !box.isConnected) { clearInterval(timer); no(new Error('empty')); }
      }, 250); } }
    });
    setTimeout(() => { if (!timer) no(new Error('empty')); }, 15000);
  });
}

/* ---------- screens ---------- */
const view = $('view'), places = {}; let from = '', here = null, turn = 0; // from: the place to go back to
addEventListener('scroll', () => { if (!view.hidden && !/^#\/(play|v\/|p\/|add|settings|profile)/.test(location.hash)) places[from] = scrollY; }, { passive: true });
const inSettings = a => /^#\/(settings|profile)/.test(a || '');
let drawn = null, before = ''; // the address on screen now, and the one Settings was opened from
function route() {
  if (inSettings(location.hash) && !inSettings(drawn)) before = drawn || '';
  drawn = location.hash;
  try { draw(); } catch (e) {
    console.error(e); try { closePlayer(); } catch {}
    view.replaceChildren(h('div', { class: 'blank' }, h('b', null, 'This page stopped working'), h('p', null, 'Your library is safe.'), h('button', { class: 'btn', onclick: () => { location.replace('/'); } }, 'Open Home')));
  }
  const C = now && !mini ? now.C : here; document.title = now && !mini ? titleOf(now.v) + ' - ApnaTube' : C ? C.name + ' - ApnaTube' : /^#\/@/.test(drawn) ? ownerOf(drawn.slice(2)) + ' - ApnaTube' : 'ApnaTube';
}
function draw() {
  const [a, b, c, d] = location.hash.replace(/^#\/?/, '').split('/');
  if (a === 'play' && col(b)) return openPlayer(b, c, d);
  if (a === 'play' && b && b[0] === '@') { turn++; $('tabs').hidden = true; return reopen(b); }
  if (a === 'v' && ID.test((b || '').slice(0, 11))) return openShared(b.slice(0, 11), b.slice(11));
  if (a === 'p' && readList(b)) return openList(b);
  shrink(); peek = false; document.body.classList.remove('peek');
  const C = a === 'c' && col(b); turn++; onStep = false;
  if (a === 'add' || a === 'settings' || a === 'profile') { a === 'add' ? drawAdd() : a === 'settings' ? drawSettings() : drawProfile(b, c); tabs(a); return scrollTo(0, 0); }
  from = location.hash.replace(/^#\/?/, ''); here = C || null;
  if (a && a[0] === '@') { drawPublic(a.slice(1), b); tabs(a); return scrollTo(0, places[from] || 0); }
  const it = C && c && C.items.find(i => i.id === c);
  if (it && it.type === 'playlist') drawPlaylist(C, it); else if (C) drawCollection(C); else if (a === 'collections') drawShelves(); else drawHome();
  tabs(a); scrollTo(0, places[from] || 0);
}
addEventListener('hashchange', () => { if (location.hash !== drawn) route(); renew(); });
// Draws the page within the tap, not a moment later: an iPhone opens its keyboard only for a box selected during the tap itself.
// A message said with this very step stays, an older one goes.
const go = p => { const to = '#/' + p, t = $('toast'); if (!t.classList.contains('acts') && Date.now() - toastAt > 400) t.classList.remove('show'); if (location.hash !== to) { location.hash = to; route(); } };
// One top line for every page, a path that always reads one way: ApnaTube > Movies. Every step before this page opens when tapped,
// so there is no separate back arrow. The page's name is never cut, it wraps.
const brand = short => h('button', { class: 'mark' + (short ? ' short' : ''), 'aria-label': 'ApnaTube, Home', onclick: () => go('') }, logo(), h('span', null, 'ApnaTube'), icon('next'));
// Me: one door in the top right corner of every page, for my profile and settings together. Settings before I log in, my initial after. Someone new sees only "Log in".
// While it is open the same button closes it, and I am back exactly where I was.
const closeSettings = () => go(before.replace(/^#\/?/, ''));
const gear = shut => fresh() && !inSettings(location.hash) ? h('button', { class: 'text login gear', onclick: () => go('profile/in') }, 'Log in') : shut ? h('button', { class: 'icon gear', 'aria-label': 'Close', onclick: closeSettings }, icon('close'))
  : h('button', { class: 'icon gear', 'aria-label': me ? 'Account and settings' : 'Settings', onclick: () => go('settings') }, me ? h('i', { class: 'initial' + (me.code ? ' dot' : '') }, me.username.replace(/_/g, '')[0] || '_') : icon('gear'));
// Where I came from, so one tap on its name goes back there: Movies > Add.
const inside = name => bar([here && [h('button', { onclick: () => go(from) }, here.name), icon('next')], h('h1', null, name)].flat());
const bar = (place, opens, ...right) => h('header', { class: 'bar' }, brand(true), h('div', { class: 'where' + (/^#\/profile/.test(location.hash) ? ' path' : '') }, opens ? h('button', { onclick: () => go(opens) }, place) : place), ...right, gear(inSettings(location.hash)));
/* Parts. An item can hold the parts of a video that I chose: cut = { video: [[start, end], ...] }, in seconds, in order, never touching. An end of 0 is the end of the video.
   Without it the whole video plays. It belongs to the item, so the same video can be whole in one collection and in parts in another. */
const cutOf = (it, id) => (it && it.cut && it.cut[id]) || null;
const span = (it, id) => { // how long what plays is, and how far I am in it
  const v = vid(id), cut = cutOf(it, id), t = v.t || 0, d = v.d || 0; if (!cut) return { t, d }; if (!d && !cut[cut.length - 1][1]) return { t: 0, d: 0 };
  const run = cut.map(([a, z]) => [a, z || d]), end = run[run.length - 1][1];
  return { d: run.reduce((n, [a, z]) => n + z - a, 0), t: t >= end ? 0 : run.reduce((n, [a, z]) => n + Math.max(0, Math.min(t, z) - a), 0) };
};
/* Every Share gives a link of our own, and every link opens the same kind of page. What is smaller has the longer address:
   /@name   /@name/my-talks   /p/PLAYLIST   /v/VIDEO   /v/VIDEOparts (all parts in one link, they play one after another)
   A video's link holds everything itself: nothing is stored, nobody needs an account to send or to open it, and it does not tell which collection it was in. */
// A video's code: YouTube's 11 letters, and right behind them its parts, as short as they go. One word, like any other link, with nothing to read in it.
// Each number is written in steps of 32: a sign from the second half of SIGNS says another one follows. Numbers: start, how long, pause, how long ... Long 0: to the end of the video.
const ROOT = SITE.slice(0, -1), SIGNS = 'abcdefghijkmnpqrstuvwxyz23456789ABCDEFGHIJKLMNOPQRSTUVWXYZ01lo-_';
const coded = cut => { let at = 0; return cut.flatMap(([a, z]) => { const two = [a - at, z ? z - a : 0]; at = z; return two; }).map(n => { let s = ''; for (; n > 31; n = Math.floor(n / 32)) s += SIGNS[32 + n % 32]; return s + SIGNS[n]; }).join(''); };
const partLink = (id, cut) => ROOT + 'v/' + id + (cut ? coded(cut) : '');
function readParts(code) { // a code that makes no sense means the whole video
  const all = [], rows = []; let n = 0, k = 1; if (!code || code.length > 400) return null;
  for (const c of code) { const v = SIGNS.indexOf(c); if (v < 0 || k > 32768) return null; n += (v % 32) * k; if (v > 31) { k *= 32; continue; } all.push(n); n = 0; k = 1; }
  if (k > 1 || !all.length || all.length % 2) return null; let at = 0;
  for (let x = 0; x < all.length; x += 2) { const a = at + all[x], last = x === all.length - 2; if (!all[x + 1] && !last) return null; at = a + all[x + 1]; rows.push({ a, z: all[x + 1] ? at : null }); }
  return at < 1e6 ? tidyParts(rows, 0) : null;
}
// A playlist's link asks YouTube for its videos when it is opened. Parts chosen inside it come behind its code, each with its video: PLAYLIST.VIDEOparts.VIDEOparts
const listLink = it => ROOT + 'p/' + it.yt + Object.entries(it.cut || {}).filter(([y]) => it.ids.includes(y)).map(([y, c]) => '.' + y + coded(c)).join('');
const readList = t => { const [yt, ...own] = (t || '').split('.'), cut = {}; for (const o of own.slice(0, 200)) { const c = ID.test(o.slice(0, 11)) && readParts(o.slice(11)); if (c) cut[o.slice(0, 11)] = c; } return /^[\w-]{10,60}$/.test(yt) ? { yt, cut } : null; };
const shareVideo = (it, id, cut = cutOf(it, id)) => { const t = titleOf(id); return sendLink(t, partLink(id, cut), cut ? `${t} (${said(cut, vid(id).d)})` : t); };
const said = (cut, d) => cut.map(([a, z]) => `${clock(a)} \u2013\u00a0${z ? clock(z) : d ? clock(d) : 'end'}`).join(', ');
const part = (it, id) => { const s = span(it, id); return vid(id).done ? 100 : s.d ? Math.min(100, s.t / s.d * 100) : 0; };
// The app is black and white so the pictures, in full colour, do the talking.
function smaller(img, id) { if (!img.dataset.again) { img.dataset.again = 1; img.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`; } }
function thumb(id, percent, o) {
  o = o || {}; const d = id && span(o.it, id).d;
  if (!id) return h('div', { class: 'thumb empty' }, icon('list'));
  return h('div', { class: 'thumb' }, h('img', { src: `https://i.ytimg.com/vi/${id}/${o.big ? 'hq720' : 'mqdefault'}.jpg`, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false',
      onerror: e => smaller(e.target, id), onload: e => { if (o.big && e.target.naturalWidth === 120) smaller(e.target, id); } }), // 120 wide is YouTube's grey stand-in
    o.badge ? h('span', { class: 'badge' }, o.badge) : d && !o.plain ? h('span', { class: 'badge' }, clock(d)) : null, percent > 1 && h('i', null, h('b', { style: { width: percent + '%' } })));
}
const tally = c => { const ids = c.items.flatMap(idsOf); return { all: ids.length, seen: ids.filter(i => vid(i).done).length }; };

const dots = (id, title, fn) => h('button', { class: 'icon', 'data-o': id, 'aria-label': 'Options for ' + title, onclick: fn }, icon('more'));
// What a thing says about itself, in one short line.
function line(it) {
  if (it.type === 'playlist') { const n = it.ids.filter(i => vid(i).done).length; return n === it.ids.length ? 'Finished' : n ? `${n} of ${it.ids.length} watched` : it.by || 'Playlist'; }
  return about1(it, it.yt);
}
function about1(it, id) { const v = vid(id), R = repOf(v), s = span(it, id); return R && R.n && R.k > 0 && R.k < R.n ? `${R.k} of ${R.n} done` : v.done ? 'Watched' : s.t > 10 && s.d ? `${clock(s.d - s.t)} left` : about0(id).by || ''; }
const byOnly = (it, id) => { const v = vid(id); return !(repOf(v) && repOf(v).k) && !v.done && !(span(it, id).t > 10); };
const startOf = it => it.type === 'playlist' ? (it.ids.includes(db.at[it.id]) ? db.at[it.id] : it.ids[0]) : it.yt;
const playPath = (C, it) => `play/${C.id}/${it.id}/${startOf(it)}`;
function card(C, it, menu) {
  const list = it.type === 'playlist', id = startOf(it); if (!list) learn(id);
  const share = list ? it.ids.filter(i => vid(i).done).length / it.ids.length * 100 : part(it, id), done = share >= 100;
  return h('article', { class: 'card' + (done ? ' done' : '') },
    h('button', { class: 'open', onclick: () => go(playPath(C, it)) },
      h('div', { class: list ? 'stack' : 'solo' }, thumb(list ? it.ids[0] : id, done ? 0 : share, { it, big: true, badge: list ? plural(it.ids.length, 'video') : null })),
      h('div', { class: 'cap' }, h('div', { class: 'name', 'data-v': list ? null : id }, list ? it.title : titleOf(id)), h('div', { class: 'meta', 'data-by': !list && byOnly(it, id) ? id : null }, line(it)))),
    menu && dots(list ? null : id, list ? it.title : titleOf(id), menu));
}

/* The feed. It only reorders what I added, and it ends.
   One entry per video. A playlist gives only its next video, so a long course cannot flood the feed. */
const SLOT = () => { const t = new Date().getHours(); return t < 4 ? 3 : t < 11 ? 0 : t < 17 ? 1 : t < 21 ? 2 : 3; }; // morning, afternoon, evening, night
const ago = t => (Date.now() - (t || 0)) / 864e5;
function feed(only) {
  const slot = SLOT(), out = [];
  for (const C of db.collections) {
    if (only && C !== only) continue;
    const src = {}, used = new Set(); for (const k in C.from || {}) for (const y of C.from[k].ids) src[y] = k; // single videos of one playlist: only the next one, so they cannot flood Home either
    const H = db.habit[C.id] || { s: [0, 0, 0, 0], at: 0 }, total = H.s.reduce((a, b) => a + b, 0), usual = total >= 3 ? H.s[slot] / total : 0;
    for (const it of C.items) {
      const list = it.type === 'playlist', id = list ? it.ids[(Math.max(0, it.ids.indexOf(db.at[it.id])))] : it.yt;
      const next = list ? (vid(id).done ? it.ids.find((x, k) => k > it.ids.indexOf(id) && !vid(x).done) || it.ids.find(x => !vid(x).done) : id) : id;
      if (!next) continue;
      const v = vid(next), S = span(it, next), R = repOf(v), counting = R && R.n && R.k > 0 && R.k < R.n, begun = !v.done && S.t > 10 && S.d, old = ago(it.added);
      if (v.done && !counting && !(v.p >= 2 && usual > .4)) continue; // finished, unless it is something I return to at this hour
      if (!list && src[it.yt] && !counting && !begun) { if (used.has(src[it.yt])) continue; used.add(src[it.yt]); }
      let score = 0, why = '';
      const add = (n, w) => { score += n; if (w && !why) why = w; };
      if (counting) add(45, `${R.k} of ${R.n} done`); else if (begun) add(40, `${clock(S.d - S.t)} left`);
      if (usual > .4) add(30 * usual, 'Usually around now');
      if (list && db.at[it.id]) add(25, `${it.ids.indexOf(next) + 1} of ${it.ids.length}`);
      add(22 * Math.exp(-old / 5), old < 3 ? 'New' : '');
      add(14 * Math.exp(-ago(H.at) / 3)); // what I have been into lately
      if (old > 21) add(Math.min(16, old / 5), `Waiting ${Math.floor(old / 7)} weeks`); // good things should not sink
      out.push({ C, it, id: next, score, why: why || (list ? `${it.ids.indexOf(next) + 1} of ${it.ids.length}` : '') });
    }
  }
  const done = []; // best first, while mixing collections
  while (out.length) {
    const x1 = done[done.length - 1], x2 = done[done.length - 2], c1 = x1 && x1.C, c2 = x2 && x2.C; let best = 0, top = -1e9;
    for (let k = 0; k < out.length; k++) { const x = out[k], n = x.score - ((x.C === c1) + (x.C === c2)) * 14; if (n > top) { top = n; best = k; } }
    done.push(out.splice(best, 1)[0]);
  }
  return done;
}
function feedCard(x, hero) {
  const { C, it, id, why } = x, v = vid(id), R = repOf(v); learn(id);
  const counting = R && R.n && R.k > 0 && R.k < R.n;
  return h('article', { class: 'card' + (hero ? ' hero' : '') }, h('button', { class: 'open', onclick: () => go(`play/${C.id}/${it.id}/${id}`) },
    thumb(id, counting ? R.k / R.n * 100 : v.done ? 0 : part(it, id), { it, big: true }),
    h('div', { class: 'cap' }, h('div', { class: 'txt' }, h('div', { class: 'name', 'data-v': id }, titleOf(id)), h('div', { class: 'meta' }, [C.name, why].filter(Boolean).join(' \u00b7 '))))),
    dots(id, titleOf(id), e => itemMenu(C, it, e.currentTarget, id)));
}
let only = null;
// Safari and the Home Screen app keep separate libraries, and Safari may clear its own after a week. So say it before the first video.
const tabOnIPhone = /iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
function drawHome() {
  if (fresh()) return drawLanding();
  if (listed()) only = null; // the menu on the left lists the collections, so no second list on top
  if (only && !db.collections.includes(only)) only = db.collections.find(c => c.id === only.id) || null;
  const list = feed(only), L = db.last, k = list.findIndex(x => L && x.id === L.v && x.C.id === L.c); // what I was watching comes first
  if (k > 0) list.unshift(list.splice(k, 1)[0]);
  const hero = list.length && L && list[0].id === L.v && !only && !wideScreen.matches, any = db.collections.some(c => c.items.length);
  const pick = c => { only = c; drawHome(); scrollTo(0, 0); };
  view.replaceChildren(
    h('header', { class: 'bar main' }, h('span', { class: 'mark' }, logo(), h('span', null, 'ApnaTube')), h('div', { class: 'where home' }, h('h1', null, 'Home')), gear()),
    any && db.collections.length > 1 ? h('div', { class: 'filter' }, h('button', { class: 'chip', 'aria-pressed': String(!only), onclick: () => pick(null) }, 'All'),
      db.collections.filter(c => c.items.length).map(c => h('button', { class: 'chip', 'aria-pressed': String(only === c), onclick: () => pick(c) }, c.name))) : '',
    hero ? feedCard(list[0], true) : '',
    gradually(h('div', { class: 'grid feed' }), list.slice(hero ? 1 : 0), x => feedCard(x)),
    any ? h('div', { class: 'end' }, h('p', null, 'You\u2019re all caught up.'), h('button', { onclick: () => addTo(only && only.id) }, 'Add something new you love'))
      : h('div', { class: 'blank' }, h('b', null, 'Start with a video you love'), h('p', null, 'A whole playlist works too.'), h('button', { class: 'btn', onclick: () => addTo() }, 'Add a link'), tabOnIPhone && !me && h('p', { class: 'tip' }, flow('On iPhone, first put ApnaTube on your Home Screen, so your videos stay. Tap Share, then Add to Home Screen.'))));
}
function drawShelves() {
  view.replaceChildren(
    h('header', { class: 'bar main' }, brand(), h('div', { class: 'where' }, h('h1', null, 'Collections')), gear()),
    ...db.collections.map(c => h('section', { class: 'shelf' },
      h('button', { class: 'shelf-head', onclick: () => go('c/' + c.id) }, h('h2', null, c.name), icon('next')),
      c.items.length ? h('div', { class: 'rail', tabindex: 0, 'aria-label': c.name }, c.items.map(i => card(c, i, e => itemMenu(c, i, e.currentTarget))))
        : h('button', { class: 'hint', onclick: () => addTo(c.id) }, 'Add the first one'))),
    db.collections.length ? '' : h('div', { class: 'blank' }, h('b', null, 'Make your first collection'), h('p', null, 'Name it, then fill it with what you love.'), h('button', { class: 'btn', onclick: () => { addTo(); $('f-name').focus(); } }, 'New collection')));
}
function tabs(a) {
  const plain = onStep || (fresh() && !(a === 'add' || a === 'play' || a === 'p' || a === 'c' || a === 'collections' || (a && a[0] === '@'))); document.body.classList.toggle('plain', plain); if (plain) return $('tabs').hidden = true; sayMenu(); // someone new, or one step at a time: no menu
  const t = (name, ic, path, on) => h('button', { class: 'tab', 'aria-current': on ? 'page' : null, onclick: () => { if (on && from === path) return scrollTo({ top: 0, behavior: 'smooth' }); go(path); } }, icon(ic), h('span', null, name));
  $('tabs').hidden = false; sayMenu();
  const add = h('button', { class: 'tab plus' + (a === 'add' ? ' on' : ''), 'aria-label': 'Add', onclick: () => addTo(here && here.id) }, h('i', null, icon('plus'))), home1 = t('Home', 'home', '', !a), rest = t('Collections', 'shelves', 'collections', a === 'collections' || (a === 'c' && !listed()));
  $('tabs').replaceChildren(...(wideScreen.matches ? [add, home1] : [home1, add]), rest, h('div', { id: 'mine' })); // a computer has it first, where the main button of a menu is looked for. A phone has it in the middle, under the thumb
  drawMine();
}
// On a computer the menu on the left also lists my collections, the way YouTube lists subscriptions.
const wideScreen = matchMedia('(min-width:960px)');
/* The button with three lines makes that menu small and large again, and the device remembers it, like YouTube.
   While watching there is no menu, so the video has the room. The same button brings it, beside the video and never on it. */
const small = () => document.documentElement.dataset.menu === 'small', listed = () => wideScreen.matches && !small(); let peek = false;
function side() { const on = peek && wideScreen.matches; document.body.classList.toggle('peek', on); if (on) tabs('play'); else $('tabs').hidden = true; sayMenu(); }
const sayMenu = () => $('fold').setAttribute('aria-expanded', String(now && !mini ? peek : !small()));
$('fold').append(icon('menu')); $('fold').onclick = () => {
  if (now && !mini) { peek = !peek; return side(); }
  if (small()) delete document.documentElement.dataset.menu; else document.documentElement.dataset.menu = 'small';
  try { small() ? localStorage.setItem('apnatube.menu', 'small') : localStorage.removeItem('apnatube.menu'); } catch {}
  sayMenu(); const a = location.hash.replace(/^#\/?/, '').split('/')[0]; if (!a) route(); else tabs(a); // nothing half typed is lost
};
wideScreen.addEventListener('change', () => { if (now && !mini) { peek = false; side(); } else if (!$('tabs').hidden) route(); });
function drawMine() {
  const box = $('mine'); if (!box) return; const at = location.hash.split('/'), open = /^(c|play)$/.test(at[1]) && at[2];
  box.replaceChildren(...db.collections.map(c => h('button', { class: 'tab', 'aria-current': c.id === open ? 'page' : null, onclick: () => go('c/' + c.id) }, h('span', null, c.name))));
}

function videoRow(it, id, open, menu) {
  const v = vid(id); learn(id);
  return h('div', { class: 'row' + (v.done ? ' done' : '') },
    h('button', { class: 'open', onclick: open }, thumb(id, v.done ? 0 : part(it, id), { it }),
      h('div', { class: 'txt' }, h('div', { class: 'name', 'data-v': id }, titleOf(id)), h('div', { class: 'meta', 'data-by': byOnly(it, id) ? id : null }, about1(it, id)))),
    menu && dots(id, titleOf(id), menu));
}
function itemRow(C, it, open, menu) {
  if (it.type === 'video') return videoRow(it, it.yt, open, menu);
  const n = it.ids.filter(i => vid(i).done).length;
  return h('div', { class: 'row' + (n === it.ids.length ? ' done' : '') }, h('button', { class: 'open', onclick: open },
    h('div', { class: 'stack' }, thumb(it.ids[0], n / it.ids.length * 100, { badge: String(it.ids.length) })), h('div', { class: 'txt' }, h('div', { class: 'name' }, it.title), h('div', { class: 'meta' }, line(it)))),
    menu && dots(null, it.title, menu));
}
// Long lists: draw rows as you scroll, so titles are only fetched when needed.
// at: where to begin. What stands before it is drawn when someone scrolls up, and the place on the screen stays.
function gradually(box, ids, row, at = 0) {
  let lo = ids.length > 30 ? Math.max(0, at - 2) : 0, hi = lo; const line = () => h('div', { style: { height: '1px' } }), top = line(), end = line();
  const down = () => { const from = hi; hi = Math.min(ids.length, hi + 12); ids.slice(from, hi).forEach((id, k) => end.before(row(id, from + k))); if (hi === ids.length) eye.unobserve(end); };
  const up = () => { const s = box.closest('#p-queue'), was = s && s.scrollHeight, to = lo; lo = Math.max(0, lo - 12); top.after(...ids.slice(lo, to).map((id, k) => row(id, lo + k))); if (s) s.scrollTop += s.scrollHeight - was; if (!lo) top.remove(); };
  const eye = new IntersectionObserver(e => { if (!box.isConnected) return eye.disconnect(); for (const x of e) if (x.isIntersecting) x.target === top ? up() : down(); }, { rootMargin: '400px' });
  if (lo) box.append(top); box.append(end); do down(); while (hi < Math.min(ids.length, at + 8)); if (hi < ids.length) eye.observe(end); if (lo) eye.observe(top); return box; // in a grid a line that stays would take a place
}
// A list in its order, everywhere the same: the number, and the one that is playing marked.
const numbered = (row, k, on) => { row.prepend(h('span', { class: 'n' }, String(k + 1))); if (on) { row.classList.add('now'); row.setAttribute('aria-current', 'true'); } return row; };

function drawCollection(C, sorting) {
  const t = tally(C), sum = !t.all ? '' : t.seen === t.all ? 'All watched' : t.seen ? `${t.seen} of ${t.all} watched` : plural(t.all, 'video');
  $('tabs').hidden = !!sorting;
  view.replaceChildren(
    bar(h('h1', { id: 'title' }, C.name), null,
      sorting ? h('button', { class: 'text', onclick: () => drawCollection(C) }, 'Done') : h('button', { class: 'icon', 'aria-label': 'Collection options', onclick: e => collectionMenu(C, e.currentTarget) }, icon('more'))),
    (sorting || sum) && h('p', { class: 'sub top' }, sorting ? 'Drag to change the order' : sum), h('div', { id: 'fresh' }),
    !C.items.length ? h('div', { class: 'blank' }, h('b', null, 'Nothing here yet'), h('p', null, 'Add a video or a whole playlist.'), h('button', { class: 'btn', onclick: () => addTo(C.id) }, 'Add a link'))
      : sorting ? h('div', { class: 'list' }, C.items.map(it => { const row = itemRow(C, it); row.dataset.id = it.id; row.firstChild.disabled = true; row.append(grip(row, C)); return row; }))
      : gradually(h('div', { class: 'grid' }), C.items, it => card(C, it, e => itemMenu(C, it, e.currentTarget))));
}

function grip(row, C) {
  const keep = () => { const order = [...row.parentNode.children].map(r => r.dataset.id); C.items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); };
  const g = h('button', { class: 'grip', 'aria-label': 'Move. Use the up and down arrow keys.' }, icon('grip'));
  g.addEventListener('pointerdown', e => {
    g.setPointerCapture(e.pointerId); row.classList.add('lift'); let y = e.clientY;
    const move = m => {
      row.style.transform = `translateY(${m.clientY - y}px)`;
      const up = row.previousElementSibling, down = row.nextElementSibling, d = m.clientY - y, size = row.offsetHeight;
      if (up && d < -size / 2) { up.before(row); y -= size; } else if (down && d > size / 2) { down.after(row); y += size; }
      row.style.transform = `translateY(${m.clientY - y}px)`;
      if (m.clientY < 90) scrollBy(0, -12); else if (m.clientY > innerHeight - 90) scrollBy(0, 12);
    };
    const end = () => { g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end); row.classList.remove('lift'); row.style.transform = ''; keep(); };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  });
  g.addEventListener('keydown', e => {
    if (e.key === 'ArrowUp' && row.previousElementSibling) row.previousElementSibling.before(row);
    else if (e.key === 'ArrowDown' && row.nextElementSibling) row.nextElementSibling.after(row); else return;
    e.preventDefault(); keep(); g.focus();
  });
  return g;
}

let after = null; // something to do once the playlist page is showing
function drawPlaylist(C, it) {
  const seen = it.ids.filter(i => vid(i).done).length;
  const at = it.ids.find(i => i === db.at[it.id]) || it.ids[0];
  view.replaceChildren(
    bar(C.name, 'c/' + C.id),
    h('div', { class: 'head' }, h('h1', { id: 'title' }, it.title), h('p', { class: 'sub' }, [it.by, seen ? `${seen} of ${it.ids.length} watched` : plural(it.ids.length, 'video')].filter(Boolean).join(' \u00b7 ')),
      h('div', { class: 'begin' }, h('button', { class: 'btn', onclick: () => go(`play/${C.id}/${it.id}/${at}`) }, icon('play'), db.at[it.id] ? 'Continue' : 'Start'),
        h('button', { class: 'icon', 'aria-label': 'Playlist options', onclick: e => itemMenu(C, it, e.currentTarget) }, icon('more')))),
    h('div', { id: 'fresh' }),
    gradually(h('div', { class: 'list' }), it.ids, (id, k) => numbered(videoRow(it, id, () => go(`play/${C.id}/${it.id}/${id}`), e => videoMenu(C, it, id, e.currentTarget)), k, id === db.at[it.id])));
  const job = after; after = null; if (job) job();
}

/* ---------- menus ---------- */
// A small menu beside the button that was tapped. On phones it comes up from the bottom, near the thumb.
const sheet = $('sheet');
function menu(by, title, ...rows) {
  sheet.replaceChildren(h('p', { class: 'menu-title' }, title), ...rows.flat().filter(Boolean));
  if (!sheet.open) sheet.showModal();
  sheet.style.top = sheet.style.left = '';
  if (!by || innerWidth < 760) return;
  let b = by.getBoundingClientRect(); const w = sheet.offsetWidth, t = sheet.offsetHeight, left = Math.max(12, Math.min(innerWidth - w - 12, b.right - w));
  sheet.style.left = left + 'px';
  const v = now && !mini && $('screen').getBoundingClientRect(), over = v && left < v.right && left + w > v.left; // never on the video: it opens under it, and the page makes room
  if (over && v.bottom + t + 16 > innerHeight) { scrollBy(0, v.bottom + t + 16 - innerHeight); b = by.getBoundingClientRect(); }
  const least = over ? Math.max(12, $('screen').getBoundingClientRect().bottom + 4) : 12;
  sheet.style.top = Math.max(least, b.bottom + t + 12 > innerHeight ? (over ? innerHeight - t - 12 : b.top - t - 4) : b.bottom + 4) + 'px';
}
const closeSheet = () => { if (sheet.open) sheet.close(); };
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
addEventListener('resize', () => { if (innerWidth >= 760) closeSheet(); });
const act = (ic, text, fn) => h('button', { class: 'act', onclick: fn }, icon(ic), text);
const pick = (ic, text, fn) => act(ic, text, () => { closeSheet(); fn(); });
// Deleting asks first, in the menu that is already open. Cancel is under the finger, so a double tap deletes nothing. Undo follows.
const goes = n => !n ? 'It is empty.' : n === 1 ? 'Its 1 video goes with it. It stays on YouTube.' : `Its ${n} videos go with it. They stay on YouTube.`;
function askDelete(by, title, question, what, fn, verb = 'Delete') {
  const stop = h('button', { class: 'btn quiet', onclick: closeSheet }, 'Cancel');
  menu(by, title, h('p', { class: 'ask' }, question), h('p', { class: 'sub' }, flow(what)),
    h('div', { class: 'pair' }, stop, h('button', { class: 'btn', onclick: () => { closeSheet(); fn(); } }, verb)));
  stop.focus();
}

// Names are edited where they stand.
function editTitle(value, done) {
  const e = $('title'), input = h('input', { type: 'text', class: 'title', maxlength: NAMED, 'aria-label': 'Name', enterkeyhint: 'done' }); if (!e) return;
  input.value = value; e.replaceWith(input); input.focus(); input.select(); let over = false;
  const end = keep => { if (over) return; over = true; const t = input.value.trim(); if (keep && t) { done(t); save(); } input.replaceWith(h('h1', { id: 'title' }, keep && t ? t : value)); };
  input.addEventListener('blur', () => end(true));
  input.addEventListener('keydown', k => { if (k.key === 'Enter') end(true); else if (k.key === 'Escape') { k.stopPropagation(); end(false); } });
}
// One quiet line for naming a new collection.
const NAMED = 40; // the longest name a collection can be given
function nameLine(done) {
  const input = h('input', { type: 'text', class: 'bare', maxlength: NAMED, placeholder: 'Name', 'aria-label': 'New collection name', enterkeyhint: 'done' });
  const ok = h('button', { class: 'text', hidden: true, onclick: () => input.value.trim() && done(input.value.trim()) }, 'Save');
  input.addEventListener('input', () => { ok.hidden = !input.value.trim(); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') ok.click(); });
  return h('div', { class: 'line' }, icon('plus'), input, ok);
}
function newLine(done) {
  const b = h('button', { class: 'line', onclick: () => { const n = nameLine(done); b.replaceWith(n); n.querySelector('input').focus(); } }, icon('plus'), 'New collection'); return b;
}

function collectionMenu(C, by) {
  menu(by, C.name, pick('edit', 'Rename', () => editTitle(C.name, t => { C.name = t; })),
    C.from && Object.keys(C.from).length > 0 && pick('fresh', 'Check for new videos', () => refreshAll(C.id)),
    C.items.length > 0 && pick('share', 'Share', () => shareCollection(C)),
    C.items.length > 1 && pick('sort', 'Change order', () => drawCollection(C, true)),
    act('bin', 'Delete collection', () => askDelete(by, C.name, `Delete ${C.name}?`, goes(C.items.flatMap(idsOf).length), () => { undoable('Collection deleted', () => { db.collections = db.collections.filter(c => c !== C); delete db.habit[C.id]; }); go('collections'); })));
}
const mark = (ids, done) => { ids.forEach(i => { const v = vid(i); v.done = done; v.t = 0; }); save(); };
function itemMenu(C, it, by, one) { // one: the video on the card, where a playlist shows only its next one
  const ids = one ? [one] : idsOf(it), done = ids.every(i => vid(i).done), list = it.type === 'playlist', path = `c/${C.id}/${it.id}`, there = location.hash === '#/' + path;
  const onPage = fn => () => { if (there) fn(); else { after = fn; go(path); } };
  menu(by, one ? titleOf(one) : list ? it.title : titleOf(it.yt), ...[
    list && !there && pick('list', 'See all videos', () => go(path)),
    (one || !list) && [pick('cut', 'Choose parts', () => openParts(C, it, one || it.yt)), pick('share', 'Share', () => shareVideo(it, one || it.yt))],
    pick(done ? 'undo' : 'check', done ? 'Mark as not watched' : 'Mark as watched', () => { mark(ids, !done); route(); }),
    list && !one && pick('share', 'Share', () => sendLink(it.title, listLink(it), it.title)),
    list && !one && pick('edit', 'Rename', onPage(() => editTitle(it.title, t => { it.title = t; }))),
    list && !one && pick('fresh', 'Check for new videos', onPage(() => refresh(it))),
    list && !one && act('list', 'Change to single videos', () => { closeSheet(); undoable('Now single videos', () => { const at = C.items.indexOf(it); C.items.splice(at, 1); C.items.splice(at, 0, ...single(C, it.yt, it.title, it.ids).map(i => cutFor(i, it.cut))); }); there ? go('c/' + C.id) : route(); }),
    act('move', one && list ? 'Move playlist to' : 'Move to', () => moveMenu(C, it, by)),
    act('bin', list ? 'Delete playlist' : 'Delete video', () => askDelete(by, list ? it.title : titleOf(it.yt), `Delete this ${list ? 'playlist' : 'video'} from ${C.name}?`, list ? goes(it.ids.length) : 'It stays on YouTube.',
      () => { undoable(list ? 'Playlist deleted' : 'Video deleted', () => C.items.splice(C.items.indexOf(it), 1)); there ? go('c/' + C.id) : route(); }))].flat());
}
function moveMenu(C, it, by) {
  const put = to => { closeSheet();
    if (to.items.some(i => i.type === it.type && i.yt === it.yt)) return toast('Already in ' + to.name);
    undoable('Moved to ' + to.name, () => { C.items.splice(C.items.indexOf(it), 1); to.items.push(it); if (!db.collections.includes(to)) db.collections.push(to); });
    location.hash.startsWith(`#/c/${C.id}/`) ? go('c/' + C.id) : route(); }; // stay where I am, unless its own page is gone
  menu(by, 'Move to', db.collections.filter(c => c !== C).map(c => act('move', c.name, () => put(c))), newLine(t => put({ id: uid(), name: t, items: [] })));
}
function videoMenu(C, it, id, by) { // one video of a playlist, on the playlist's own page
  const done = vid(id).done;
  menu(by, titleOf(id), !C.guest && [pick('cut', 'Choose parts', () => openParts(C, it, id)), pick('share', 'Share', () => shareVideo(it, id))], pick(done ? 'undo' : 'check', done ? 'Mark as not watched' : 'Mark as watched', () => { mark([id], !done); route(); }));
}
// The latest of a playlist, also when it was added as single videos. One that I deleted does not come back: only what was not there before is new.
async function refreshAll(cid) {
  const box = h('div', { class: 'screen' }), note = h('p', { class: 'sub' }, 'Looking for new videos'), mine = turn, got = {}; $('fresh').replaceChildren(box, note);
  try { for (const k in col(cid).from) got[k] = await readPlaylist(k, box); } catch { box.remove(); note.textContent = 'Could not read this playlist right now. Your list is unchanged.'; return; }
  const C = col(cid), put = []; if (!C) return;
  for (const k in got) { const f = C.from && C.from[k]; if (!f) continue; for (const yt of got[k]) if (!f.ids.includes(yt)) { f.ids.push(yt); if (!holds(C, { type: 'video', yt })) put.push({ id: uid(), type: 'video', yt, added: Date.now() }); } }
  C.items.push(...put); save(); if (mine === turn) route();
  put.length ? toast(plural(put.length, 'new video') + ' added', () => { takeBack(cid, put.map(i => i.id)); route(); }) : toast('No new videos');
}
const cutFor = (i, cut) => { const own = cut && idsOf(i).filter(y => cut[y]); if (own && own.length) i.cut = Object.fromEntries(own.map(y => [y, cut[y].map(p => p.slice())])); return i; }; // the parts that belong to this item
const single = (C, yt, title, ids) => { (C.from = C.from || {})[yt] = { title, ids: ids.slice() }; return ids.filter(y => !holds(C, { type: 'video', yt: y })).map(y => ({ id: uid(), type: 'video', yt: y, added: Date.now() })); };
async function refresh(it) {
  const box = h('div', { class: 'screen' }), note = h('p', { class: 'sub' }, 'Looking for new videos'), mine = turn; $('fresh').replaceChildren(box, note);
  try {
    const ids = await readPlaylist(it.yt, box), fresh = ids.filter(i => !it.ids.includes(i)).length;
    it.ids = ids; save(); toast(fresh ? `${plural(fresh, 'new video')} added` : 'No new videos'); if (mine === turn) route();
  } catch { box.remove(); note.textContent = 'Could not read this playlist right now. Your list is unchanged.'; }
}

/* ---------- adding ---------- */
// pack: a whole collection from someone's page. visiting: I came from someone's page, so I go back there after adding.
let into = null, waiting = '', pack = null, visiting = false, parts0 = null; // parts0: the parts chosen on that page
const linkOf = it => it.type === 'playlist' ? 'https://www.youtube.com/playlist?list=' + it.yt : 'https://youtu.be/' + it.yt;
const addGuest = (it, C) => { visiting = !(now && now.C.shared); pack = C || null; parts0 = it && it.cut || null; addTo(null, it ? linkOf(it) : ''); };
function addTo(cid, text) { into = cid || null; waiting = text || ''; if (location.hash !== '#/add') return go('add'); const box = view.querySelector('input[type=url]'); if (waiting || !box) route(); else box.focus(); }
// The same box as on the account pages: its name inside, one button at its end.
const boxed = (input, label, side, set) => h('div', { class: 'field' + (set ? ' set' : '') }, input, h('label', { for: input.id }, label), side);
function drawAdd() {
  let whole = false, each = false, link = null, ready = null, reading = false, stuck = false, wait; // stuck: YouTube does not let this one be added
  const input = h('input', { id: 'f-link', type: 'url', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder: ' ' });
  const name = h('input', { id: 'f-name', type: 'text', maxlength: NAMED, autocomplete: 'off', enterkeyhint: 'done', placeholder: ' ' });
  const side = h('button', { type: 'button', class: 'text' }), found = h('div', { class: 'found', 'aria-live': 'polite' }), reader = h('div', { class: 'reader' }), into2 = into || (here && here.id), all = pack, away = visiting; let cuts = parts0; pack = parts0 = null; visiting = false;
  const canPaste = !!(navigator.clipboard && navigator.clipboard.readText);
  const sideText = () => { side.textContent = input.value ? 'Clear' : 'Paste'; side.hidden = !input.value && !canPaste; };
  side.onclick = async () => { if (input.value) { input.value = ''; input.focus(); check(); } else try { input.value = await navigator.clipboard.readText(); check(); } catch { input.focus(); } };
  // Where it goes: a box with the collection's name, filled already with where I came from, or where I added last. The row below is one choice: a new collection, or one I have. The chosen one is filled, whether tapped or typed.
  // Read from top to bottom: the link, where it goes, what was found, the button. What is found has a place of its own height, so the button never moves.
  const last = C => Math.max(C.made || 0, ...C.items.map(i => i.added || 0)), order = [...db.collections].sort((a, b) => (b.id === into2) - (a.id === into2) || last(b) - last(a)); if (all) name.value = all.name; else if (order[0]) name.value = order[0].name;
  const anew = h('button', { class: 'chip', onclick: () => { name.value = ''; typed(); name.focus(); } }, 'New collection'), tells = h('div', { class: 'tells', 'aria-live': 'polite' }), act = h('button', { class: 'btn save', onclick: press });
  const chips = order.map(C => h('button', { class: 'chip', onclick: () => { name.value = C.name; typed(); } }, C.name));
  const same = () => db.collections.find(c => c.name.trim().toLowerCase() === name.value.trim().toLowerCase()), typed = () => { tells.replaceChildren(); drawAct(); };
  const wanted = () => all ? all.items : !ready ? [] : ready.type === 'playlist' && each ? ready.ids.map(yt => ({ type: 'video', yt })) : [ready];
  function drawAct() { // always there, and always says what it will do
    const C = same(), to = C ? C.name : name.value.trim(), want = wanted(), in_ = C && want.length > 0 && want.every(i => holds(C, i)), some = C && want.length > 1 && want.filter(i => !holds(C, i)).length;
    anew.setAttribute('aria-pressed', String(!C)); order.forEach((o, k) => chips[k].setAttribute('aria-pressed', String(o === C)));
    act.disabled = !!in_ || reading || stuck; act.replaceChildren(...(reading || in_ ? [reading ? 'One moment' : `Already in ${to}`] : [icon('plus'), h('span', null, !all && !input.value.trim() && to && !C ? 'Add collection' : to ? (some && some < want.length ? `Add ${some} new to ${to}` : `Add to ${to}`) : 'Add')]));
  }
  function press() { // something missing: say what, and put the cursor there
    const missing = (box, t) => { tells.replaceChildren(h('span', null, t)); box.focus(); }; let C = same();
    const only = !all && !input.value.trim() && !C && name.value.trim(); if (!all && !only && !input.value.trim()) return missing(input, 'Paste a YouTube link first');
    if (!only && !ready && !all) return input.focus(); // the reason is already on screen
    if (!name.value.trim()) return missing(name, 'Name your collection first');
    const first = !C; if (first) db.collections.unshift(C = { id: uid(), name: name.value.trim(), items: [] });
    const from1 = !all && ready && ready.type === 'playlist' && each && ready.yt, had = from1 && C.from && C.from[from1], put = wanted().filter(i => !holds(C, i)).map(i => cutFor(Object.assign(JSON.parse(JSON.stringify(i)), { id: uid(), added: Date.now() }), cuts)), back = () => { const there = location.hash.split('/')[2] === C.id, c1 = db.collections.find(c => c.id === C.id); if (from1 && c1 && c1.from) { if (had) c1.from[from1] = had; else delete c1.from[from1]; } takeBack(C.id, put.map(i => i.id), first); const to = there ? (db.collections.some(c => c.id === C.id) ? 'c/' + C.id : 'collections') : ''; to && location.hash !== '#/' + to ? go(to) : route(); };
    if (from1) single(C, from1, ready.title, ready.ids); C.items.push(...put); if (save() && (put.length || first)) toast(put.length ? 'Added to ' + C.name : 'Collection added', back); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (away) { location.replace('#/' + from); return route(); }
    location.replace('#/c/' + C.id); route(); const c = [...view.querySelectorAll('.card')].pop(); if (c) c.scrollIntoView({ block: 'nearest' }); // where it went, with it in sight
  }
  const say = t => found.replaceChildren(h('p', { class: 'note' }, flow(t)));
  const out = (text, url) => h('a', { class: 'out', href: url, target: '_blank', rel: 'noopener' }, text);
  const how = () => found.replaceChildren(h('p', { class: 'note' }, 'In YouTube, tap Share, then Copy link.'), out('Open YouTube', 'https://www.youtube.com/'));
  // It can be seen in YouTube and still not be added here. So: what it is, why, and what works instead.
  const cannot = (what, why) => { stuck = true; drawAct(); found.replaceChildren(h('b', null, what), h('p', { class: 'note' }, flow(why)), link.video && link.list ? both() : out('Open in YouTube', link.list ? 'https://www.youtube.com/playlist?list=' + link.list : 'https://www.youtube.com/watch?v=' + link.video)); };
  function offer(title, meta, picture) {
    found.replaceChildren(h('div', { class: 'offer' }, picture, h('div', null, h('div', { class: 'name' }, title), h('div', { class: 'meta' }, meta))), all ? '' : both()); drawAct();
    if (!name.value.trim()) name.focus({ preventScroll: true }); else if (matchMedia('(pointer:coarse)').matches) input.blur(); // the next empty box, or the keyboard goes and the button shows
  }
  // A playlist is one stop that stays together. As single videos each one can be moved, repeated, hidden or deleted. Both can be asked for new videos later.
  const both = () => { if (!link.list) return ''; const is = link.video && !whole ? 0 : each ? 2 : 1;
    return h('div', { class: 'seg' }, ['This video', 'Playlist', 'Single videos'].map((t, k) => (k || link.video) && h('button', { 'aria-pressed': String(k === is), onclick: () => { if (k === is) return; const again = !k || !is && !!link.video; whole = k > 0; each = k === 2; again ? check() : ready ? offerList() : found.lastChild.replaceWith(both()); } }, t))); };
  const offerList = () => offer(ready.title, plural(ready.ids.length, 'video') + (ready.ids.length >= 200 ? ', the most YouTube shares' : ''), h('div', { class: 'stack' }, thumb(ready.ids[0], 0, { plain: true })));
  async function check() {
    const mine = ++turn; ready = null; reading = stuck = false; sideText(); found.replaceChildren(); reader.replaceChildren(); drawAct(); if (!input.value.trim()) return how();
    link = readLink(input.value);
    if (!link) { const words = input.value.trim(); say('That does not look like a YouTube link.'); if (!/^https?:|\.\w+\//i.test(words)) found.append(out(`Search YouTube for "${words}"`, 'https://www.youtube.com/results?search_query=' + encodeURIComponent(words))); return; }
    if (link.cut) cuts = { [link.video]: link.cut }; else if (link.cuts) cuts = link.cuts;
    if (link.locked) return say('Watch Later, Liked videos and Mixes are private to your YouTube account. Use a public or unlisted link.');
    reading = true; drawAct(); const done = () => { reading = false; reader.replaceChildren(); drawAct(); };
    if (link.list && (whole || !link.video)) {
      const box = h('div', { class: 'screen' }), info = about('playlist', link.list); reader.replaceChildren(box); found.replaceChildren(h('p', { class: 'note' }, 'Reading the playlist'), both());
      try {
        // YouTube says at once when a playlist may not play elsewhere. Then its player gets three more seconds, not ten.
        const no = info.then(a => new Promise((_, stop) => { if (a.blocked || a.missing) setTimeout(() => stop(new Error('kept')), 3000); }));
        const ids = await Promise.race([readPlaylist(link.list, box), no]), a = await info; if (mine !== turn) return;
        ready = { type: 'playlist', yt: link.list, title: a.title || 'YouTube playlist', by: a.by || '', ids }; done();
        offerList();
      } catch (e) {
        const a = await info; if (mine !== turn) return; done();
        if (e.message === 'offline') say('Could not reach YouTube. Check your internet and try again.');
        else if (a.missing) cannot('This playlist was not found', 'It may be private or deleted.');
        else if (!a.blocked) cannot('YouTube did not share this playlist', 'It may be empty or private. You can still add its videos one by one.');
        else cannot('This playlist plays only on YouTube', 'Its owner does not share it with other apps. You can still add its videos one by one.');
      }
    } else {
      const a = await about('video', link.video); if (mine !== turn) return; done();
      if (a.missing) return cannot('This video was not found', 'It may be private or deleted.');
      if (a.blocked) return cannot('This video plays only on YouTube', 'Its owner does not share it with other apps.');
      if (a.title) Object.assign(about0(link.video), { title: a.title, by: a.by, at: Date.now() });
      ready = { type: 'video', yt: link.video }; offer(titleOf(link.video), a.by || '', thumb(link.video, 0, { plain: true }));
    }
  }
  // A changed link lets go of the earlier one at once, so a late answer can never show, or add, the wrong video.
  input.addEventListener('input', () => { clearTimeout(wait); turn++; ready = cuts = null; reading = stuck = whole = each = false; tells.replaceChildren(); drawAct(); sideText(); wait = setTimeout(check, 200); }); name.addEventListener('input', typed);
  for (const b of [input, name]) b.addEventListener('keydown', e => { if (e.key === 'Enter' && !act.disabled) press(); });
  const top = away ? bar([h('button', { onclick: () => go(from) }, ownerOf(from)), icon('next'), h('h1', null, 'Add')]) : inside('Add'); if (away) top.querySelector('.where').classList.add('path');
  view.replaceChildren(top, h('div', { class: 'page adding' }, all ? boxed(h('input', { id: 'f-link', readonly: true, tabindex: -1, value: all.name }), 'From ' + ownerOf(all.guest), null, true) : boxed(input, 'YouTube link', side), boxed(name, 'Collection'), h('div', { class: 'under' }, chips.length > 0 && h('div', { class: 'filter' }, anew, chips), tells, found), act, reader)); drawAct();
  into = null; if (all) return offer(all.name, plural(tally(all).all, 'video'), h('div', { class: 'stack' }, thumb(idsOf(all.items[0])[0], 0, { plain: true })));
  if (waiting) { input.value = waiting; waiting = ''; check(); } else { sideText(); how(); scrollTo(0, 0); input.focus({ preventScroll: true }); }
}
// Paste a link anywhere and it is ready to save.
addEventListener('paste', e => {
  if (e.target.closest && e.target.closest('input')) return; const t = e.clipboardData && e.clipboardData.getData('text'), l = readLink(t);
  if (l && (l.video || l.list)) { e.preventDefault(); addTo(here && here.id, t); }
});

/* ---------- settings ---------- */
// A fresh start: collections, progress, counts and settings, and the daily copy too. The numbers in 'gone' stay, so another open tab cannot bring it back.
function resetAll() {
  if (now) closePlayer(); const old = JSON.stringify(db), look = document.documentElement.dataset.theme;
  const paint = t => { try { t ? localStorage.setItem('apnatube.theme', t) : localStorage.removeItem('apnatube.theme'); } catch {} t ? document.documentElement.dataset.theme = t : delete document.documentElement.dataset.theme; paintBar(); };
  const folded = small(), fold1 = on => { on ? document.documentElement.dataset.menu = 'small' : delete document.documentElement.dataset.menu; try { on ? localStorage.setItem('apnatube.menu', 'small') : localStorage.removeItem('apnatube.menu'); } catch {} };
  replaceLibrary(blank()); only = null; paint(); fold1(false); try { for (const k of ['.copy', '.day', '.damaged']) localStorage.removeItem(KEY + k); } catch {}
  toast('Everything reset', () => { if (now) closePlayer(); replaceLibrary(JSON.parse(old)); paint(look); fold1(folded); route(); }); go('');
}
function drawSettings() {
  const cur = document.documentElement.dataset.theme || 'system', row = (name, value, fn, more) => h('button', Object.assign({ class: 'line', onclick: fn }, more), h('span', { class: 'grow' }, name), value);
  const theme = () => {
    const t = { system: 'light', light: 'dark', dark: 'system' }[cur];
    try { t === 'system' ? localStorage.removeItem('apnatube.theme') : localStorage.setItem('apnatube.theme', t); } catch {}
    t === 'system' ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = t; paintBar(); drawSettings(); };
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    try { const d = JSON.parse(await file.files[0].text()); if (!validBackup(d)) throw 0;
      if (now) closePlayer(); const old = JSON.stringify(db); replaceLibrary(d);
      toast('Library restored', () => { if (now) closePlayer(); replaceLibrary(JSON.parse(old)); route(); }); go('');
    } catch { toast('That is not an ApnaTube backup'); }
  } });
  view.replaceChildren(bar(h('h1', null, me ? 'Account' : 'Settings')), h('div', { class: 'page' }, mineFirst(row),
    h('div', { class: 'lines' },
      row('Appearance', [h('span', { class: 'val' }, cur[0].toUpperCase() + cur.slice(1)), icon(cur)], theme),
      row('Play next video by itself', h('i', { class: 'switch' }), () => { db.manual = !db.manual; save(); drawSettings(); }, { role: 'switch', 'aria-checked': String(!db.manual) }),
      row('Save a backup', icon('save'), async () => {
        // Phones, and iPhone Home Screen apps most of all, handle a shared file better than a download.
        const f = new File([JSON.stringify(db)], 'apnatube-backup.json', { type: 'application/json' });
        if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [f] })) try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
        download(f); }),
      row('Restore a backup', icon('load'), () => file.click()),
      row('Reset everything', icon('fresh'), e => askDelete(e.currentTarget, 'Settings', 'Reset everything?', `All your collections, videos, playlists, history and settings are cleared${me ? ', here and in your account' : ''}. ${me ? 'Your username and passcode stay. ' : ''}Save a backup first if you may want them later.`, resetAll, 'Reset')),
      me && row('Log out', icon('out'), leaveProfile), file),
    h('p', { class: 'note' }, flow(me ? 'Your library and your place in each video are saved in your account. Others see only what you share.' : 'Your library stays on this device. A backup moves it to another one. We count visits, never what you watch.')), tabOnIPhone && !me && h('p', { class: 'note', style: { paddingTop: 0 } }, flow('Safari can clear a library after a week without a visit. The Home Screen app keeps it.'))));
}
const TAG = /^[\w-]+$/, isObj = x => x && typeof x === 'object' && !Array.isArray(x);
function validBackup(d) {
  return isObj(d) && d.v === 1 && Array.isArray(d.collections) && isObj(d.videos) && Object.keys(d.videos).every(k => ID.test(k) && isObj(d.videos[k])) &&
    ['seen', 'at', 'days', 'gone'].every(k => d[k] == null || isObj(d[k])) && Object.values(d.seen || {}).every(isObj) && (d.habit == null || isObj(d.habit) && Object.values(d.habit).every(H => H && Array.isArray(H.s) && H.s.length === 4)) &&
    d.collections.every(c => isObj(c) && TAG.test(c.id) && typeof c.name === 'string' && Array.isArray(c.items) && c.items.every(i => isObj(i) && TAG.test(i.id) &&
      (i.cut == null || isObj(i.cut) && Object.entries(i.cut).every(([y, c]) => ID.test(y) && Array.isArray(c) && c.length > 0 && c.every(p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isInteger(n) && n >= 0)))) &&
      (i.type === 'video' ? ID.test(i.yt) : i.type === 'playlist' && TAG.test(i.yt) && typeof i.title === 'string' && Array.isArray(i.ids) && i.ids.length > 0 && i.ids.every(x => ID.test(x)))));
}

/* ---------- watching ---------- */
let spent = 0, now = null, mini = false, playing = false, yt = null, ytOK = false, ticker = null, prev = 0, wall = 0, heard = 0, lastSave = 0;
const pv = $('player');
$('p-prev').append(icon('back')); $('p-next').append(icon('next'));
$('p-top').prepend(brand(true)); $('p-top').append(gear()); $('p-where').onclick = () => go(home(now.C));
const leave = () => go(from); // back to wherever I came from
$('p-share').append(icon('share')); $('p-wide').append(icon('wide')); $('m-close').append(icon('close'));
$('p-share').onclick = () => share(); $('p-wide').onclick = wide; $('m-close').onclick = () => { closePlayer(); if (/^#\/(play|v|p)\b/.test(before)) before = '#/' + from; }; $('m-open').onclick = () => go(now.C.shared ? now.C.guest : `play/${now.C.id}/${now.it.id}/${now.v}`);
$('p-prev').onclick = () => slide(-1); $('p-next').onclick = () => slide(1);

function openPlayer(cid, iid, v, small) {
  const C = col(cid), it = C.items.find(i => i.id === iid);
  if (!it || !idsOf(it).includes(v)) return go(home(C));
  if (parting && !(now.it === it && now.v === v)) endParts(true);
  const same = now && now.it === it && now.v === v; // coming back from the small player: keep playing, no reload
  if (now) keepPlace(); $('p-top').lastChild.replaceWith(gear());
  now = { C, it, v }; mini = !!small; if (!same) choosing = false;
  if (!C.guest) db.last = { c: cid, i: iid, v }; if (it.type === 'playlist') db.at[it.id] = v;
  const R = vid(v).rep; if (!same && R && R.n && R.k >= R.n) { R.k = 0; R.heard = 0; }
  save(); learn(v);
  pv.classList.toggle('mini', mini); pv.classList.toggle('theatre', !!db.theatre); document.body.classList.toggle('has-mini', mini);
  if (!mini) { if (!from && !view.children.length && !C.shared) from = home(C); side(); }
  view.hidden = !mini; pv.hidden = false;
  drawInfo(); arrive(); drawRepeat(); if (wantParts && !mini) { wantParts = false; startParts(); } else drawNext();
  if (!same) { $('endcard').hidden = true; $('screen').hidden = false; start(); }
  if (!mini) scrollTo(0, 0);
}
// Someone sent me a video, or a part of one. It plays at once, for anyone. It is not in my library until I add it.
function openShared(id, parts) {
  const path = 'v/' + id + parts; let C = guests.find(c => c.guest === path);
  if (!C) { const cut = readParts(parts); C = { id: '~v', name: 'Shared with you', guest: path, shared: true, items: [cutFor({ id: 'v', type: 'video', yt: id }, cut && { [id]: cut })] }; C.cut = C.items[0].cut; guests = [...guests.filter(c => !c.shared), C]; if (now && now.C.shared) closePlayer(); }
  turn++; openPlayer(C.id, 'v', id);
}
async function openList(code) { // a playlist someone sent: YouTube tells what is in it, then it plays like any other
  const { yt, cut } = readList(code), path = 'p/' + code, C = guests.find(c => c.guest === path); if (C) { turn++; view.replaceChildren(); return openPlayer(C.id, yt, startOf(C.items[0])); }
  if (now) closePlayer(); const mine = ++turn, box = h('div', { class: 'screen' }), name = h('h1', null, 'Shared with you'), note = h('p', { class: 'note' }, 'Reading the playlist'); from = ''; here = null; tabs('p');
  view.replaceChildren(bar(name), h('div', { class: 'page reader' }, box, note)); scrollTo(0, 0);
  try {
    const [ids, a] = await Promise.all([readPlaylist(yt, box), about('playlist', yt)]); if (mine !== turn) return;
    guests = [...guests.filter(c => !c.shared), { id: '~v', name: 'Shared with you', guest: path, shared: true, items: [cutFor({ id: yt, type: 'playlist', yt, title: a.title || 'YouTube playlist', by: a.by || '', ids }, cut)] }]; openList(code);
  } catch { if (mine === turn) view.lastChild.replaceChildren(h('p', { class: 'note' }, 'YouTube did not share this playlist.'), h('a', { class: 'out', href: 'https://www.youtube.com/playlist?list=' + yt, target: '_blank', rel: 'noopener' }, 'Open in YouTube')); }
}
function wholeOrPart() { const { C, it } = now; if (it.cut) delete it.cut; else it.cut = C.cut; const at = it.cut ? it.cut[now.v][0][0] : 0; heard = 0; drawInfo(); drawNext(); if (!$('endcard').hidden) return again(); if (it.cut && ytOK) { jump(at); yt.playVideo(); } }
function closePlayer() {
  if (now) { if (parting) endParts(true); keepPlace(); now = null; clearInterval(ticker); if (ytOK) yt.stopVideo(); }
  mini = playing = false; pv.classList.remove('mini'); document.body.classList.remove('has-mini'); $('tabs').hidden = false;
  pv.hidden = true; view.hidden = false;
}
// Leaving while something plays keeps it going in a small player. Leaving while paused just closes it.
function shrink() {
  if (!now || !(playing || mini)) return closePlayer(); if (parting) endParts(true);
  mini = true; pv.classList.add('mini'); document.body.classList.add('has-mini'); view.hidden = false; requestAnimationFrame(room);
}
const share = () => shareVideo(now.it, now.v);
function wide() { db.theatre = !db.theatre; save(); pv.classList.toggle('theatre', db.theatre); }

/* Two simple moves. Sideways goes through the collection, where a playlist is one item.
   Inside a playlist, its own small control goes through its videos. */
const beside = n => now && now.C.items[now.C.items.indexOf(now.it) + n];
const within = n => now && now.it.type === 'playlist' ? now.it.ids[now.it.ids.indexOf(now.v) + n] : null;
const playItem = i => location.replace('#/' + playPath(now.C, i));
const playWithin = id => mini || now.C.shared ? openPlayer(now.C.id, now.it.id, id, mini) : location.replace(`#/play/${now.C.id}/${now.it.id}/${id}`);
let enter = 0;
function slide(n) { const i = beside(n); if (i) { enter = n; playItem(i); } }
function round(replay) { // the collection goes round: after the last one, the first. Each playlist from its start.
  const C = now.C, it = beside(1) || C.items[0]; delete db.at[it.id]; const v = startOf(it);
  if (it === now.it && v === now.v) replay(); else if (mini) openPlayer(C.id, it.id, v, true); else { enter = 1; playItem(it); }
}
const onward = () => { const id = within(1); id ? playWithin(id) : slide(1); };

function drawInfo() {
  const v = vid(now.v), it = now.it, items = now.C.items, i = items.indexOf(it);
  $('p-where').textContent = now.C.name; $('m-open').textContent = titleOf(now.v);
  $('p-info').replaceChildren(h('h2', null, titleOf(now.v)), h('p', { class: 'sub' }, about0(now.v).by || ''), cutLine());
  $('p-prev').disabled = !beside(-1); $('p-next').disabled = !beside(1);
  const add = now.C.guest && !(me && me.username === ownerOf(now.C.guest)) ? plus1(now.it) : h('i', { hidden: true }); add.id = 'p-add'; $('p-add').replaceWith(add); // someone else's video can be added while it plays
  $('p-at').textContent = `${i + 1} of ${items.length}`;
  $('p-prev').parentNode.hidden = items.length < 2;
}
// Where I am: the whole collection in its order, numbered. Inside a playlist, its own videos come first.
function drawNext() {
  if (parting) return drawParts();
  const { C, it } = now, box = $('p-queue'); pv.classList.toggle('alone', !!C.shared && it.type === 'video');
  if (C.shared && it.type === 'video') return box.replaceChildren(...(C.cut ? [h('button', { class: 'btn quiet', onclick: wholeOrPart }, it.cut ? 'Play the whole video' : 'Play only the shared part')] : []));
  const dotsNow = !C.guest && (e => itemMenu(C, it, e.currentTarget, it.type === 'playlist' ? now.v : null)), k = it.type === 'playlist' ? it.ids.indexOf(now.v) : 0;
  const rows = (title, spot, open, list) => h('section', null, h('button', { class: 'queue-head', onclick: open }, h('h3', null, title), spot && h('span', null, spot), icon('next')), list);
  box.replaceChildren(...[
    it.type === 'playlist' && rows(it.title, `${k + 1} of ${it.ids.length}`, () => go(home(C, '/' + it.id)), gradually(h('div', { class: 'list' }), it.ids, (id, n) => numbered(videoRow(it, id, () => playWithin(id), id === now.v && dotsNow), n, id === now.v), k)),
    !C.shared && rows(C.name, '', () => go(home(C)), gradually(h('div', { class: 'list' }), C.items, (i, n) => numbered(itemRow(C, i, () => { enter = Math.sign(n - C.items.indexOf(now.it)); playItem(i); }, i === it && it.type === 'video' && dotsNow), n, i === it), C.items.indexOf(it)))
  ].filter(Boolean));
  const on = box.querySelector('.row.now'), head = box.querySelector('.queue-head'); // the one playing on top, the next ones under it, the earlier ones a scroll up
  box.scrollTop = 0; if (on) box.scrollTop = on.getBoundingClientRect().top - head.getBoundingClientRect().bottom;
}
/* Choosing parts. It takes the place of the list, so the video stays in sight and nothing opens on top of anything.
   Play to a moment, tap Start here. Play on, tap End here. One tap on minus or plus is one second, and the time can be typed.
   One part is open at a time, the others are one line each, so the fourth is as easy as the first.
   parting = { rows: [{ a, z }], on: the open one, stop }: a, z in seconds, null while not chosen (a) or the end of the video (z). Everything is kept by itself when I am done or go somewhere else. */
let parting = null, wantParts = false, nudge;
const cutLine = () => { const cut = cutOf(now.it, now.v); if (!cut || parting) return ''; const t = said(cut, vid(now.v).d);
  return now.C.guest ? h('p', { class: 'cuts' }, icon('cut'), h('span', null, t)) : h('button', { class: 'cuts', 'aria-label': 'Change parts: ' + t, onclick: startParts }, icon('cut'), h('span', null, t), icon('next')); };
function openParts(C, it, id) { if (now && !mini && now.it === it && now.v === id) return startParts(); wantParts = true; go(`play/${C.id}/${it.id}/${id}`); }
function startParts() { const cut = cutOf(now.it, now.v); parting = { rows: cut ? cut.map(([a, z]) => ({ a, z: z || null })) : [{ a: 0, z: null }], on: 0, stop: 0, note: '' }; $('toast').classList.remove('show'); pv.classList.add('parting'); drawInfo(); drawParts(); } // the buttons under the video step aside, for room
const long = () => { const v = now && vid(now.v), data = ytOK && yt.getVideoData && yt.getVideoData(); return ytOK && now && (!data || !data.video_id || data.video_id === now.v) && yt.getDuration() || (v && v.d) || 0; }; // how long the video is, once known
function tidyParts(rows, d) { // in order, inside the video, and parts that touch become one
  const out = [];
  for (const { a, z } of rows.filter(r => r.a != null && !(r.z && r.z <= r.a) && (!d || r.a < d - .5)).map(r => ({ a: r.a, z: !r.z || (d && r.z >= d - 1) ? 1e9 : r.z })).sort((p, q) => p.a - q.a)) {
    const last = out[out.length - 1]; if (last && a <= last[1]) last[1] = Math.max(last[1], z); else out.push([a, z]);
  }
  const cut = out.map(([a, z]) => [a, z === 1e9 ? 0 : z]); return !cut.length || (cut.length === 1 && !cut[0][0] && !cut[0][1]) ? null : cut;
}
function endParts(leaving) {
  const { it, v } = now, old = canon(cutOf(it, v)), cut = tidyParts(parting.rows, long()); clearTimeout(nudge); parting = null; pv.classList.remove('parting');
  if (cut) (it.cut = it.cut || {})[v] = cut; else if (it.cut) { delete it.cut[v]; if (!Object.keys(it.cut).length) delete it.cut; }
  const fresh1 = canon(cut) !== old; if (fresh1) { vid(v).t = 0; save(); } if (leaving) return;
  drawInfo(); drawNext(); if (cut && fresh1) toast(cut.length > 1 ? 'Only these parts play now' : 'Only this part plays now', () => shareVideo(it, v), 'Share'); // the next thing people want, right when it is ready
  if (!ytOK || !$('endcard').hidden) return; if (fresh1) { heard = 0; jump(cut ? cut[0][0] : 0); } yt.playVideo(); // and now it plays the way I chose
}
// "130" and "1:30" are both a minute and a half.
const typedTime = t => { const n = t.replace(/\D/g, ''); return n ? (+n.slice(0, -4) || 0) * 3600 + (+n.slice(-4, -2) || 0) * 60 + +n.slice(-2) : null; };
function drawParts() {
  const box = $('p-queue'), P = parting, d = long(), many = P.rows.length > 1; if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const at = () => Math.floor((ytOK && yt.getCurrentTime()) || 0), say = t => { P.note = t; drawParts(); }, ready = ytOK && $('endcard').hidden;
  const show = (r, key) => { clearTimeout(nudge); if (ready) nudge = setTimeout(() => { if (parting !== P) return; const z = r.z || d; P.stop = key === 'z' ? z : 0; jump(key === 'z' ? Math.max(r.a || 0, z - 3) : r.a); yt.playVideo(); }, 350); }; // look and listen: the start plays, the end plays its last three seconds
  const set = (r, key, n, quiet) => { // a start always comes before its end
    P.note = ''; n = Math.max(0, d ? Math.min(d, n) : n);
    if (key === 'a') { r.a = Math.floor(d ? Math.min(n, d - 1) : n); if (r.z && r.z <= r.a) r.z = null; }
    else if (n <= (r.a || 0)) return say(r.a == null ? 'Tap Start here first.' : `Play past ${clock(r.a)} first, then tap End here.`); else r.z = d && n >= d ? null : Math.ceil(n);
    drawParts(); if (!quiet) show(r, key);
  };
  const line = (r, key, label) => {
    const value = key === 'a' ? r.a : r.z || d || null, none = value == null, stepBy = n => set(r, key, (key === 'a' ? r.a : r.z || d) + n);
    const input = h('input', { type: 'text', inputmode: 'numeric', class: 'bare', maxlength: 8, 'aria-label': label === 'Start here' ? 'Start' : 'End', enterkeyhint: 'done', placeholder: key === 'a' ? '0:00' : 'End' });
    input.value = none ? '' : clock(value); let left = false; const done = () => { if (left) return; left = true; const n = typedTime(input.value), same = input.value === (none ? '' : clock(value)); input.blur(); if (n == null || same) drawParts(); else set(r, key, n); };
    input.addEventListener('focus', () => input.select()); input.addEventListener('blur', () => queueMicrotask(done)); input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); else if (e.key === 'Escape') { e.stopPropagation(); input.value = none ? '' : clock(value); input.blur(); } });
    return h('div', { class: 'moment' }, h('button', { class: 'chip', disabled: !ready, onclick: () => set(r, key, at(), true) }, label),
      h('div', { class: 'stepper' }, h('button', { class: 'icon', 'aria-label': label + ', one second earlier', disabled: none, onclick: () => stepBy(-1) }, icon('minus')), input, h('button', { class: 'icon', 'aria-label': label + ', one second later', disabled: none, onclick: () => stepBy(1) }, icon('plus'))));
  };
  const more = () => { const last = P.rows[P.rows.length - 1]; if (last.a == null || !last.z) { P.on = P.rows.length - 1; return say(`Choose where part ${P.rows.length} ${last.a == null ? 'starts' : 'ends'} first.`); } P.note = ''; P.on = P.rows.push({ a: null, z: null }) - 1; drawParts(); };
  const top = box.querySelector('.parts') ? box.scrollTop : 0, was = box.dataset.on;
  box.replaceChildren(h('section', { class: 'parts' }, h('div', { class: 'queue-head' }, h('h3', null, 'Choose parts'), h('button', { class: 'btn', onclick: () => endParts() }, 'Done')),
    h('p', { class: 'sub', 'aria-live': 'polite', hidden: many && !P.note }, P.note || 'Play the video and tap at the moment you want.'),
    P.rows.map((r, k) => { const open = k === P.on, says = r.a == null ? 'New part' : said([[r.a, r.z || 0]], d);
      return h('div', { class: 'span' + (open ? ' on' : '') }, many && h('div', { class: 'span-head' },
        h('button', { class: 'grow', 'aria-expanded': String(open), onclick: () => { P.on = k; P.note = ''; drawParts(); if (r.a != null) show(r, 'a'); } }, h('span', { class: 'n' }, String(k + 1)), h('span', null, says)),
        h('button', { class: 'icon', 'aria-label': `Share part ${k + 1}`, disabled: r.a == null, onclick: () => shareVideo(now.it, now.v, tidyParts([r], d)) }, icon('share')),
        h('button', { class: 'icon', 'aria-label': `Delete part ${k + 1}`, onclick: () => { P.rows.splice(k, 1); P.on = Math.min(P.on > k ? P.on - 1 : P.on, P.rows.length - 1); P.note = ''; drawParts(); } }, icon('bin'))), open && [line(r, 'a', 'Start here'), line(r, 'z', 'End here')]); }),
    h('div', { class: 'part-acts' }, h('button', { class: 'text', onclick: more }, icon('plus'), 'Add a part'), (many || tidyParts(P.rows, d)) && h('button', { class: 'text', onclick: () => { P.rows = [{ a: 0, z: null }]; P.on = 0; P.note = ''; drawParts(); } }, 'Whole video'))));
  box.scrollTop = top; const on = P.on + '/' + P.rows.length; if (was !== on && !many) box.dataset.on = on; else if (was !== on) { box.dataset.on = on; const o = box.querySelector('.span.on'), b = box.getBoundingClientRect(), last = P.on === P.rows.length - 1 ? box.querySelector('.part-acts') : o, low = last.getBoundingClientRect().bottom + 8 - b.bottom, high = o.getBoundingClientRect().top - b.top - 60; box.scrollTop += Math.max(high < 0 ? high : 0, Math.min(low, high)); } // the open one is always in sight, with its buttons
}
function arrive() { // the new item eases in from the side you moved towards
  const n = enter, e = $('p-info'); enter = 0; if (!n || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  e.style.transition = 'none'; e.style.transform = ''; e.style.opacity = 1;
  e.animate([{ transform: `translateX(${n * 44}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
}

/* Repeat. One button, one tap at a time: off, once, the collection, a count, always.
   rep = { on, m: once, count or always, n: how many times, k: how many are done, heard: seconds played in this round }. db.loop = the collection that goes round. */
let choosing = false;
const repeatMode = () => { const m = kind(vid(now.v)); return m === 'off' && db.loop === now.C.id ? 'all' : m; };
function nextRepeat() {
  const v = vid(now.v), all = ['off', 'once', 'all', 'count', 'always'], alone = now.C.items.flatMap(idsOf).length < 2;
  let m = all[(all.indexOf(repeatMode()) + 1) % all.length]; if (m === 'all' && alone) m = 'count'; // a collection of one: nothing to go round
  const R = v.rep = v.rep || { n: 0, k: 0, heard }; R.on = m !== 'off' && m !== 'all'; R.m = m; if (m === 'all') db.loop = now.C.id; else delete db.loop;
  if (m === 'count' && (!R.n || R.k >= R.n)) { R.n = R.n || 11; R.k = 0; }
  choosing = false; save(); drawRepeat();
}
function drawRepeat() { drawCount(); drawPicks(); }
function drawCount() { // it names the play that is on, "4 of 11", so it never says 0
  const m = repeatMode(), r = repOf(vid(now.v)), says = { once: ' once', all: ' collection', always: ' always' }[m] || '';
  $('p-repeat').replaceChildren(h('div', { class: 'rep' },
    h('button', { class: 'pill' + (m === 'off' ? '' : ' on'), 'aria-label': 'Repeat' + (r ? ` ${r.n} times` : says || ' is off'), onclick: nextRepeat }, icon('repeat'), r && r.n > 999 ? null : 'Repeat' + says),
    r && h('button', { class: 'count', onclick: () => { choosing = !choosing; drawRepeat(); }, 'aria-expanded': String(choosing), 'aria-label': `${r.k} of ${r.n} done. Change the count.` }, h('strong', null, String(Math.min(r.k + 1, r.n))), `of ${r.n}`, icon('next'))));
}
function drawPicks() {
  const r = repOf(vid(now.v)); if (!r || !choosing) return $('p-picks').replaceChildren();
  const set = n => { r.n = n; if (r.k >= n) r.k = 0; choosing = false; save(); drawRepeat(); };
  const own = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: 4, class: 'bare', placeholder: 'Other', 'aria-label': 'Any number', enterkeyhint: 'done' });
  if (![11, 21, 51, 108].includes(r.n)) own.value = r.n;
  const mine = () => { const n = parseInt(own.value, 10); if (n > 0 && n !== r.n) set(n); };
  own.addEventListener('keydown', e => { if (e.key === 'Enter') mine(); }); own.addEventListener('change', mine);
  $('p-picks').replaceChildren(h('div', { class: 'picks' }, [11, 21, 51, 108].map(n => h('button', { 'aria-pressed': String(r.n === n), onclick: () => set(n) }, String(n))), own,
    r.k > 0 && h('button', { class: 'zero', onclick: () => { r.k = 0; choosing = false; save(); drawRepeat(); } }, 'Reset')));
}
function remember() { // after a minute of watching, note the time of day for this collection
  if (now.C.guest) return; const H = db.habit[now.C.id] || (db.habit[now.C.id] = { s: [0, 0, 0, 0], at: 0 }); H.s[SLOT()]++; H.at = Date.now();
}
const startAt = (it, id) => { // where to begin: where I left off, and with parts never outside of them
  const v = vid(id), cut = cutOf(it, id); if (!cut) return resumeAt(v);
  const s = span(it, id), t = v.t || 0, d = v.d || 1e9; return !v.done && s.d > 60 && s.t > 10 && s.t < s.d - 5 && cut.some(([a, z]) => t >= a && t < (z || d)) ? Math.floor(t) : cut[0][0];
};
const resumeAt = v => !(v.done && v.d && v.t / v.d >= .95) && v.t > 10 && !(v.d && v.t > v.d - 15) ? Math.floor(v.t) : 0;
async function start() {
  spent = 0;
  const id = now.v, v = vid(id), at = startAt(now.it, id), cut = cutOf(now.it, id); hop = null;
  heard = at && !(cut && at === cut[0][0]) ? (v.rep && v.rep.heard) || 0 : 0; prev = at;
  if (ytOK) return yt.loadVideoById({ videoId: id, startSeconds: at }); // one player for everything, so phones keep sound on
  if (yt) return; // still starting; onReady loads the current video
  let YT; try { YT = await loadYT(); } catch { return problem('Could not reach YouTube', 'Check your internet and try again.', true); }
  if (!now || yt) return;
  const slow = setTimeout(() => { // never leave anyone in front of a black box
    if (ytOK) return; try { yt.destroy(); } catch {} yt = null; $('screen').replaceChildren(h('div', { id: 'yt' }));
    problem('YouTube is not answering', 'Check your internet. An ad blocker can cause this too.', true);
  }, 15000);
  yt = new YT.Player('yt', {
    width: '100%', height: '100%', videoId: now.v,
    playerVars: { autoplay: 1, playsinline: 1, rel: 0, iv_load_policy: 3, start: startAt(now.it, now.v), origin: location.origin },
    events: {
      onReady: () => { clearTimeout(slow); ytOK = true; if (!now) return yt.stopVideo(); if (now.v !== id) return start(); yt.playVideo(); },
      onStateChange: e => { clearInterval(ticker); if (!now) return; if (e.data !== 3) playing = e.data === 1; if (e.data === 1) { if (db.rate && db.rate !== 1 && yt.getPlaybackRate && yt.getPlaybackRate() !== db.rate) yt.setPlaybackRate(db.rate); if (!hop) prev = yt.getCurrentTime(); wall = Date.now(); ticker = setInterval(tick, 250); if (parting) drawParts(); } else if (e.data === 2) keepPlace(); else if (e.data === 0) ended(); },
      onPlaybackRateChange: e => { if (now) { db.rate = e.data; save(); } }, // your speed carries over to the next video
      onError: e => e.data === 100 ? problem('This video was not found', 'It may be private or deleted.') : e.data === 101 || e.data === 150 ? problem('This video plays only on YouTube', 'Its owner may not share it with other apps.') : problem('This video did not start', 'Try again in a moment.', true)
    }
  });
}
// Jumps to a second. YouTube tells the old second for a moment longer, and that must not count as reaching the end again.
let hop = null;
function jump(to) { hop = { from: yt.getCurrentTime() || 0, until: Date.now() + 1500 }; prev = to; yt.seekTo(to, true); }
function tick() {
  if (!now || !ytOK) return;
  const t = yt.getCurrentTime() || 0; if (hop) { if (Date.now() < hop.until && Math.abs(t - hop.from) < .9) return; hop = null; }
  const gap = t - prev, speed = yt.getPlaybackRate ? yt.getPlaybackRate() : 1;
  const real = (Date.now() - wall) / 1000; wall = Date.now();
  const played = gap > 0 && gap <= real * speed + 1.5, was = prev; prev = t; // a jump forward is not listening
  if (played && !parting) { heard += gap; spent += gap; if (spent >= 60 && spent - gap < 60) remember(); }
  // The end of a part, reached by playing: on to the next one. Whoever drags YouTube's own line somewhere else goes there, the whole video stays within reach.
  const passed = z => z && played && was < z && t >= z;
  if (parting) { if (passed(parting.stop)) { parting.stop = 0; yt.pauseVideo(); } }
  else { const cut = cutOf(now.it, now.v), k = cut ? cut.findIndex(p => passed(p[1])) : -1; if (k >= 0) return cut[k + 1] ? jump(cut[k + 1][0]) : ended(true); }
  if (Date.now() - lastSave > 5000) keepPlace();
}
function keepPlace() {
  if (!now || !ytOK || !$('endcard').hidden) return;
  const data = yt.getVideoData && yt.getVideoData(); if (data && data.video_id && data.video_id !== now.v) return; // still switching videos
  const v = vid(now.v), d = yt.getDuration() || 0, t = yt.getCurrentTime() || 0; if (!d || !t) return;
  v.d = d; if (parting) return; v.t = t; const s = span(now.it, now.v); // looking for a part is not watching
  if (!v.done && kind(v) === 'off' && s.d > 60 && s.t / s.d >= .95) { v.done = true; v.p = (v.p || 0) + 1; }
  if (v.rep) v.rep.heard = heard; lastSave = Date.now(); save();
}
function ended(atPart) { // atPart: the last of my parts is over, the video itself goes on
  if (parting) return; const v = vid(now.v), d = yt.getDuration() || v.d || 0, r = repOf(v), tail = d - prev, cut = cutOf(now.it, now.v), begin = cut ? cut[0][0] : 0; hop = null;
  if (!atPart && tail > 0 && tail <= (Date.now() - wall) / 1000 * (yt.getPlaybackRate ? yt.getPlaybackRate() : 1) + 1.5) heard += tail;
  v.d = d; const full = !d || heard >= span(now.it, now.v).d * .9; heard = 0; prev = 0; v.t = 0;
  const replay = () => { save(); drawCount(); jump(begin); yt.playVideo(); }, m = repeatMode();
  if (m === 'always' || m === 'once') { v.rep.on = m === 'always'; v.rep.heard = 0; return replay(); } // once: this is that one more time, then it moves on
  if (r) {
    r.heard = 0; if (full) r.k++;
    if (r.k < r.n) return replay();
    v.done = true; v.p = (v.p || 0) + 1; save(); drawRepeat(); // the count is complete: stop quietly, never jump to another video
    return endCard(`${r.k} of ${r.n} complete`, h('button', { class: 'btn quiet', onclick: again }, 'Start again'), h('button', { class: 'btn', onclick: leave }, 'Finish'));
  }
  v.done = true; v.p = (v.p || 0) + 1; save();
  if (within(1)) return onward(); // a playlist flows on by itself
  if (m === 'all') return round(replay);
  if (!db.manual && beside(1) && !mini) return slide(1); // on to my next pick, and it always ends with the collection
  if (now.C.shared) return endCard(now.it.type === 'playlist' ? now.it.title : titleOf(now.v), now.C.cut ? h('button', { class: 'btn quiet', onclick: wholeOrPart }, now.it.cut ? 'Whole video' : 'Shared part') : '', h('button', { class: 'btn', onclick: again }, 'Play again'));
  const n = beside(1), left = tally(now.C);
  if (n) return endCard(n.type === 'playlist' ? n.title : titleOf(n.yt), h('button', { class: 'btn quiet', onclick: leave }, 'Done for now'), h('button', { class: 'btn', onclick: () => slide(1) }, 'Play next')), now && $('endcard').prepend(h('p', { class: 'sub' }, 'Up next'));
  endCard(left.seen === left.all ? `You finished ${now.C.name}` : `End of ${now.C.name}`, h('button', { class: 'btn quiet', onclick: again }, 'Play again'), h('button', { class: 'btn', onclick: leave }, 'Done'));
}
function again() { const v = vid(now.v); if (v.rep) { v.rep.k = 0; v.rep.heard = 0; } v.t = 0; $('endcard').hidden = true; $('screen').hidden = false; drawRepeat(); start(); }
function endCard(title, ...buttons) { if (mini) { closePlayer(); return route(); } if (ytOK) yt.stopVideo(); playing = false; $('screen').hidden = true; $('endcard').hidden = false; $('endcard').replaceChildren(h('b', null, title), h('div', null, buttons)); }
function problem(title, text, retry) {
  if (!now) return;
  endCard(title, retry ? h('button', { class: 'btn', onclick: again }, 'Try again') : h('a', { class: 'btn quiet', style: { textDecoration: 'none' }, href: `https://www.youtube.com/watch?v=${now.v}`, target: '_blank', rel: 'noopener' }, 'Open in YouTube'),
    !retry && (within(1) || beside(1)) && h('button', { class: 'btn', onclick: onward }, 'Next'));
  if (now) $('endcard').firstChild.after(h('p', { class: 'sub', style: { margin: '-8px 0 0' } }, text));
}
addEventListener('pagehide', keepPlace);
document.addEventListener('visibilitychange', () => { if (document.hidden) { keepPlace(); renew(); } else catchUp(); });
// The same keys people already use on YouTube.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !sheet.open && !e.defaultPrevented && /^#\/(settings|add|profile)/.test(location.hash)) return inSettings(location.hash) ? closeSettings() : go(from);
  if (!now || mini || sheet.open || e.target.closest('input') || e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase(), on = ytOK && $('endcard').hidden;
  if (k === 'arrowright') slide(1); else if (k === 'arrowleft') slide(-1); else if (k === 'escape' && !document.fullscreenElement) parting ? endParts() : leave();
  else if (k === 't') wide();
  else if (!on) return;
  else if (k === 'k' || (k === ' ' && !e.target.closest('button'))) playing ? yt.pauseVideo() : yt.playVideo();
  else if (k === 'j' || k === 'l') yt.seekTo(Math.max(0, yt.getCurrentTime() + (k === 'l' ? 10 : -10)), true);
  else if (k === 'm') yt.isMuted() ? yt.unMute() : yt.mute();
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : $('screen').requestFullscreen && $('screen').requestFullscreen().catch(() => {});
  else if (e.key === '>' || e.key === '<') { const rs = yt.getAvailablePlaybackRates(), n = rs[rs.indexOf(yt.getPlaybackRate()) + (e.key === '>' ? 1 : -1)]; if (n) { yt.setPlaybackRate(n); toast(n + 'x'); } }
  else return;
  e.preventDefault();
});

/* Swipe anywhere below the video: its name, its buttons, the list. The video keeps its own touch controls, as YouTube requires.
   A tap stays a tap, up and down still scrolls: only a clear move sideways is a swipe. */
for (const el of [document.querySelector('.below'), $('p-queue')]) {
  const body = $('p-info'); let x = 0, y = 0, on = false, moved = false;
  el.addEventListener('pointerdown', e => { moved = false; on = !e.button && e.isPrimary && !e.target.closest('.picks,.parts,input'); x = e.clientX; y = e.clientY; });
  el.addEventListener('pointermove', e => {
    if (!on) return; let d = e.clientX - x;
    if (!moved) { if (Math.abs(e.clientY - y) > 12) return on = false; if (Math.abs(d) < 12) return; moved = true; body.style.transition = 'none'; el.setPointerCapture(e.pointerId); }
    if (!beside(d < 0 ? 1 : -1)) d *= .2; body.style.transform = `translateX(${d}px)`; body.style.opacity = 1 - Math.min(.7, Math.abs(d) / 400);
  });
  const end = e => {
    if (!on) return; on = false; if (!moved) return; const d = e.clientX - x, n = d < 0 ? 1 : -1; body.style.opacity = 1; body.style.transition = 'transform .2s, opacity .2s'; body.style.transform = '';
    if (e.type === 'pointerup' && Math.abs(d) > Math.min(90, el.offsetWidth * .22) && beside(n)) slide(n);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true); // the end of a swipe is not a tap
}

// The strip around the clock and the browser's own bar match the app, also when the look is chosen by hand.
function paintBar() { const c = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(); document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = c; }); }
paintBar(); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', paintBar);

/* No scrolling unless there is something to scroll to.
   Extra room under the page is only added when the small player would cover the last item. */
function room() {
  const last = view.lastElementChild, end = last && !view.hidden ? last.getBoundingClientRect().bottom + scrollY : 0;
  document.body.classList.toggle('needs-room', mini && end > innerHeight - 300);
  // On a page with a main button it may never lie on top of it. There it stands under everything, as part of the page.
  pv.classList.remove('under'); pv.style.top = ''; const page = mini && view.querySelector('.adding,.step'); if (!page) return;
  const p = page.getBoundingClientRect(), m = pv.getBoundingClientRect(); if (m.left < p.right && m.top < p.bottom) { pv.classList.add('under'); pv.style.top = Math.round(p.bottom + scrollY + 20) + 'px'; }
}
new ResizeObserver(() => requestAnimationFrame(room)).observe(view); addEventListener('resize', room);

/* ---------- begin ---------- */
load(); readMe();
// Plain addresses: /@name is someone's page, /signin and /signup do what they say.
const DOORS = { signin: 'profile/in', login: 'profile/in', signup: 'profile', profile: 'profile' }, path0 = location.pathname.replace(/%40/g, '@').replace(/^\/+|\/+$/g, ''), door = path0.toLowerCase();
if (/^[vp]\//.test(path0)) history.replaceState(null, '', '/#/' + path0); // a video's own letters keep their capitals
else if (door[0] === '@' || DOORS[door]) history.replaceState(null, '', '/#/' + (door[0] === '@' ? door : DOORS[door]));
const shared = new URLSearchParams(location.search), sharedText = ['url', 'text', 'title'].map(k => shared.get(k)).find(t => t && readLink(t));
if (location.search) history.replaceState(null, '', location.pathname + location.hash);
route();
if (sharedText) addTo(null, sharedText);
sync(); addEventListener('online', sync); addEventListener('visibilitychange', () => { if (!document.hidden || soon) sync(); });
// A new release is picked up quietly: never while something plays or a link is being added.
let newer = false;
function renew() { if (newer && !now && !/^#\/(add|profile)/.test(location.hash) && !sheet.open) location.reload(); }
if ('serviceWorker' in navigator) {
  const before = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (before) { newer = true; if (document.hidden) renew(); } });
  navigator.serviceWorker.register('/sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
}
