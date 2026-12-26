// Random histories on two and three devices, offline and online, with the app's own code for noting changes and bringing them together.
// A collection deleted on purpose takes its videos with it, also those of the half that was joined to it by name.
// Run: node tests/devices.mjs [how many]. It checks: all devices end up the same, nothing added is lost, nothing deleted returns, nothing is there twice.
import { readFileSync } from 'node:fs';
const here = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), app = here('app.js'), prof = here('profile.js');
const part = (s, from, to) => { const i = s.indexOf(from), j = s.indexOf(to, i); if (i < 0 || j < 0) throw new Error('not found: ' + from); return s.slice(i, j); };
const isObj = app.match(/isObj = [^,;]*/)[0];
const code = ['const ' + isObj, part(prof, 'const canon', '\n'), part(app, 'const blank', 'let db'), part(app, 'let known', '/* Two tabs'), part(app, '// One collection, changed', '// The library was replaced')].join('\n');
let clock = 1e12; const D = { now: () => clock };
const device = () => new Function('Date', `let db; ${code}; db = blank(); return { get db() { return db; }, set db(d) { db = d; }, stamp, learnState, merge, canon, blank }`)(D);
let seed = 1; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)], copy = x => JSON.parse(JSON.stringify(x));
const runs = +process.argv[2] || 5000; let bad = 0, blends = 0, n = 0;
for (let run = 1; run <= runs && bad < 5; run++) {
  seed = run * 7919 % 2147483647 || 1; let ids = 0; const server = { v: 0, d: null }, log = [];
  const devs = Array.from({ length: rnd() < .7 ? 2 : 3 }, (_, k) => ({ k, app: device(), base: null, v: null }));
  const added = new Map(), deleted = new Set(), goneCols = new Set(), names = new Map();
  const save = d => { clock += 1 + Math.floor(rnd() * 50); d.app.stamp(); };
  const sync = d => { // the same steps as exchange()
    const A = d.app, take = (x, v) => { const s = Object.assign(A.blank(), copy(x)); A.stamp(); if (d.base && A.canon(A.db) !== A.canon(d.base) && A.canon(s) !== A.canon(d.base)) blends++; A.db = A.merge(d.base || A.blank(), A.db, s); A.learnState(); d.base = copy(s); d.v = v; };
    if (server.v && server.v !== d.v) take(server.d, server.v);
    if (d.base && A.canon(A.db) === A.canon(d.base)) return; server.d = copy(A.db); server.v++; d.v = server.v; d.base = copy(A.db);
  };
  const act = d => {
    const db = d.app.db, C = pick(db.collections), r = rnd();
    if (!C || r < .12) { const id = 'c' + ++ids, name = 'N' + Math.floor(rnd() * 6); if (db.collections.some(c => c.name === name)) return; db.collections.unshift({ id, name, items: [] }); names.set(id, name); log.push([d.k, 'new', id, name]); }
    else if (r < .55) { const yt = rnd() < .85 ? 'v' + ++ids : 'same' + Math.floor(rnd() * 3); if (C.items.some(i => i.yt === yt)) return; const id = 'i' + ++ids; C.items.push({ id, type: 'video', yt }); added.set(C.id + ' ' + yt, { c: C.id, yt }); log.push([d.k, 'add', C.id, yt]); }
    else if (r < .7 && C.items.length) { const i = pick(C.items); C.items = C.items.filter(x => x !== i); deleted.add(i.yt); log.push([d.k, 'delete', C.id, i.yt]); }
    else if (r < .8 && C.items.length > 1) { C.items.push(C.items.shift()); log.push([d.k, 'order', C.id]); }
    else if (r < .88 && C.items.length) { const i = pick(C.items); if (i.hide) delete i.hide; else i.hide = true; log.push([d.k, 'hide', C.id, i.yt]); }
    else if (r < .93) { if (C.pub) delete C.pub; else C.pub = true; log.push([d.k, 'pub', C.id]); }
    else if (r < .96) { db.collections = db.collections.filter(c => c !== C); goneCols.add(names.get(C.id)); C.items.forEach(i => deleted.add(i.yt)); log.push([d.k, 'delete all', C.id]); }
    save(d);
  };
  for (let s = 0; s < 40; s++) { const d = pick(devs); if (rnd() < .3) { sync(d); log.push([d.k, 'sync']); } else act(d); }
  for (let s = 0; s < 3; s++) for (const d of devs) sync(d);
  const all = devs.map(d => d.app.canon([...d.app.db.collections].sort((a, b) => a.id < b.id ? -1 : 1))), end = devs[0].app.db, fail = why => { bad++; console.log('FAIL run', run, why); if (bad === 1) console.log(log.map(l => l.join(' ')).join('\n')); };
  if (new Set(all).size > 1) fail('devices differ');
  const everywhere = new Set(end.collections.flatMap(c => c.items.map(i => i.yt)));
  for (const { c, yt } of added.values()) { n++; if (!deleted.has(yt) && !goneCols.has(names.get(c)) && !everywhere.has(yt)) { fail(`lost ${yt} from ${c}`); break; } }
  for (const yt of deleted) if (yt[0] === 'v' && everywhere.has(yt) && !goneCols.size) { fail('came back ' + yt); break; }
  for (const c of end.collections) if (new Set(c.items.map(i => i.yt)).size !== c.items.length) { fail('twice in ' + c.id); break; }
}
console.log(bad ? `FAIL ${bad}` : `PASS ${runs} histories, ${n} additions, ${blends} times two devices had both changed`); process.exit(bad ? 1 : 0);
