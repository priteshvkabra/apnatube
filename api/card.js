// The preview of a link, as WhatsApp and others show it. It sends the same page as everywhere (index.html), only with the right title and picture written in it.
// WhatsApp does not run the app, so this has to be there before the page opens. If anything here fails, the page is sent as it is and works as always.
const { readFileSync } = require('fs'), { join } = require('path');
const HOST = 'https://inwdtsmdzlohoydfziyw.supabase.co', KEY = 'sb_publishable_CFBb4fMjNqH5m53QMm3npw_BXOVWVkt'; // the same public key as in profile.js
const json = async (url, more) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(1800), ...more }); return r.ok ? await r.json() : null; } catch { return null; } };
const there = async url => { try { return (await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(1200) })).ok; } catch { return false; } };
const clean = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).slice(0, 300);
const about = page => json('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(page));
async function find(kind, id, one) {
  if (kind === 'v') id = id.slice(0, 11); // what follows are the parts
  if (kind === 'v' && /^[\w-]{11}$/.test(id)) {
    const pic = 'https://i.ytimg.com/vi/' + id + '/', [a, big] = await Promise.all([about('https://www.youtube.com/watch?v=' + id), there(pic + 'maxresdefault.jpg')]);
    return { title: a && a.title, text: a && a.author_name && a.author_name + ', shared with ApnaTube', image: pic + (big ? 'maxresdefault.jpg' : 'hqdefault.jpg'), size: big ? [1280, 720] : [480, 360] };
  }
  if (kind === 'p') id = id.split('.')[0];
  if (kind === 'p' && /^[\w-]{10,60}$/.test(id)) { const a = await about('https://www.youtube.com/playlist?list=' + id); return a && { title: a.title, text: 'A playlist, shared with ApnaTube' }; }
  if (kind === 'a' && /^[a-z0-9_]{3,20}$/i.test(id)) {
    const which = one && String(one).split('.').pop(), d = await json(HOST + '/rest/v1/rpc/' + (which ? 'apnatube_collection' : 'apnatube_page'), { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(which ? { who: id, which } : { who: id }) });
    return d && d.collections && { title: which ? d.collections[0].name : d.username + ' on ApnaTube', text: (which ? 'Curated by ' : 'The best of YouTube, curated by ') + d.username };
  }
  return null;
}
module.exports = async (req, res) => {
  let page = readFileSync(join(process.cwd(), 'index.html'), 'utf8'); const { kind, id = '', one = '' } = req.query || {};
  try {
    const c = await find(kind, String(id), String(one));
    if (c) {
      const put = (name, value) => { if (value) page = page.replace(new RegExp(`(<meta (?:property|name)="${name}" content=")[^"]*`), (m, a) => a + clean(value)); };
      if (c.title) { put('og:title', c.title); put('og:image:alt', c.title); page = page.replace(/<title>[^<]*/, () => '<title>' + clean(c.title)); }
      put('og:description', c.text); put('description', c.text);
      if (c.image) { put('og:image', c.image); put('twitter:image', c.image); put('og:image:width', c.size[0]); put('og:image:height', c.size[1]); }
    }
    if (kind !== 'a' || one) page = page.replace('<link rel="canonical"', '<meta name="robots" content="noindex">\n<link rel="canonical"'); // what is sent to someone is not for search engines
    page = page.replace(/<meta property="og:url"[^>]*>\n/, '');
  } catch {}
  res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', kind === 'a' ? 'no-store' : 'public, max-age=0, s-maxage=3600'); // what someone made private is gone at once, also from a preview
  res.status(200).send(page);
};
