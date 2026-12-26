'use strict';
/* The first page for someone new. One thing to understand, one button to press: no menu, no icons, nothing behind it.
   The film is drawn by the app itself: it weighs almost nothing, starts at once, needs no player, and follows light and dark. */
const SKIP = 'apnatube.v1.skip';
function fresh() { let skip = null; try { skip = localStorage.getItem(SKIP); } catch {} return !me && !skip && !db.collections.length; }
// Little pictures of our own. The only colour on the page, as everywhere in the app.
const ART = {
  dawn: ['#F2A65A', '#C8553D', [['circle', { cx: 80, cy: 58, r: 20, fill: '#FFE3B3' }], ['path', { d: 'M0 72q40-22 80 0t80 0v18H0z', fill: '#7A2E2A' }]]],
  hills: ['#8FB8DE', '#3E5C86', [['path', { d: 'M0 90l44-46 30 30 26-40 60 56z', fill: '#25395A' }], ['circle', { cx: 122, cy: 24, r: 9, fill: '#F4F7FB' }]]],
  leaf: ['#9CC5A1', '#3F7D58', [['path', { d: 'M80 78c-34-6-40-40-6-58 30 14 38 44 6 58z', fill: '#DDF0DD' }], ['path', { d: 'M78 80V34', stroke: '#3F7D58', 'stroke-width': 3 }]]],
  wave: ['#B8A1D9', '#5B4585', [['path', { d: 'M0 50q20-22 40 0t40 0 40 0 40 0v40H0z', fill: '#3C2D5E' }], ['path', { d: 'M0 64q20-16 40 0t40 0 40 0 40 0v26H0z', fill: '#EADFFB', opacity: .5 }]]]
};
let artN = 0;
function art(name, cls) {
  const NS = 'http://www.w3.org/2000/svg', el = (t, a, ...k) => { const e = document.createElementNS(NS, t); for (const x in a) e.setAttribute(x, a[x]); e.append(...k); return e; }, [from, to, shapes] = ART[name], id = 'art' + artN++;
  return el('svg', { viewBox: '0 0 160 90', class: 'art' + (cls ? ' ' + cls : ''), preserveAspectRatio: 'xMidYMid slice' }, el('defs', {}, el('linearGradient', { id, x2: 1, y2: 1 }, el('stop', { 'stop-color': from }), el('stop', { offset: 1, 'stop-color': to }))), el('rect', { width: 160, height: 90, fill: `url(#${id})` }), ...shapes.map(([t, a]) => el(t, a)));
}
// Three scenes, four seconds each: save it, play it, have it everywhere.
function film() {
  const d = (cls, ...k) => h('div', { class: cls }, ...k), screen = (cls, ...names) => d('dev ' + cls, d('devbar'), d('devgrid', names.map(n => art(n))));
  return h('div', { class: 'film', role: 'img', 'aria-label': 'A short film. Add the videos and playlists you love, play them again and again, and find them on every device.' },
    d('scene s1', d('film-pill', icon('play'), h('span', null, 'A video you love')), d('shelf1', h('span', { class: 'shelfname' }, 'Music'), d('slots', art('hills'), d('slot', art('dawn', 'drop')), d('many', art('leaf')))), h('p', null, 'Add the ones you love')),
    d('scene s2', d('tv', d('reel', art('dawn'), art('leaf')), d('line1', h('i'))), d('film-count', icon('repeat'), d('nums', d('film-strip', Array.from({ length: 11 }, (_, i) => h('b', null, String(i + 1))))), h('span', null, 'of 11')), h('p', null, 'Play, swipe and repeat them')),
    d('scene s3', d('devs', screen('mac', 'dawn', 'hills', 'leaf', 'wave'), screen('phone', 'dawn', 'hills')), h('p', null, 'Find them on every device')));
}
function drawLanding() {
  view.replaceChildren(h('header', { class: 'bar main' }, h('span', { class: 'mark' }, logo(), h('span', null, 'ApnaTube')), h('span', { class: 'grow' }), h('button', { class: 'text login', onclick: () => go('profile/in') }, 'Log in')),
    h('div', { class: 'land' }, h('div', { class: 'say' }, h('h1', null, 'Your favourite YouTube videos and playlists, all in one place'), h('button', { class: 'btn start', onclick: () => go('profile') }, 'Get started'), h('p', { class: 'sub' }, 'Free, no email or phone number needed')), film()));
}
const skipIt = () => h('button', { type: 'button', class: 'more', onclick: () => { try { localStorage.setItem(SKIP, '1'); } catch {} go(''); } }, 'Skip for now');
