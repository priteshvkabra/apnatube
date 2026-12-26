// node release.mjs 2   sets the release number everywhere, so nobody gets a mix of old and new files.
import { readFileSync, writeFileSync } from 'node:fs';
const n = process.argv[2]; if (!/^\d+$/.test(n || '')) throw new Error('Give a number: node release.mjs 2');
const set = (f, a, b) => { const s = readFileSync(f, 'utf8'); if (!a.test(s)) throw new Error('Not found in ' + f); a.lastIndex = 0; writeFileSync(f, s.replace(a, b)); };
set('index.html', /((?:app|landing|profile|theme|visits)\.js|style\.css)\?v=\d+/g, '$1?v=' + n); set('sw.js', /const V = \d+/, 'const V = ' + n);
console.log('Release ' + n);
