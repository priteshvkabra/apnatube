// Visitor count (Vercel Web Analytics, free plan). Only on the public address, no cookies.
// It sends one name from the short list below, once per visit. Never a video, a collection or a link: 'beforeSend' cuts everything after the address.
if (location.hostname === 'apnatube.vercel.app') addEventListener('load', () => {
  const names = { collections: 'collections', c: 'collections', play: 'watch', v: 'shared', p: 'shared', add: 'add', profile: 'profile' }, seen = {};
  window.va = function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', e => { const u = new URL(e.url); e.url = u.origin + u.pathname; return e; });
  const count = p => { if (!seen[p]) { seen[p] = 1; window.va('pageview', { path: '/' + p }); } };
  const look = () => { const k = location.hash.replace(/^#\/?/, '').split('/')[0]; if (Object.hasOwn(names, k)) count(names[k]); };
  count(''); look(); addEventListener('hashchange', look);
  const s = document.createElement('script'); s.src = '/_vercel/insights/script.js'; s.defer = true; s.dataset.disableAutoTrack = '1'; document.head.append(s);
});
