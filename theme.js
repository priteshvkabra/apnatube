// Applies the chosen look before anything is drawn.
try { const t = localStorage.getItem('apnatube.theme'); if (t) document.documentElement.dataset.theme = t; if (localStorage.getItem('apnatube.menu')) document.documentElement.dataset.menu = 'small'; } catch {}
// If the app itself does not arrive, say so. Never an empty page.
addEventListener('load', () => setTimeout(() => {
  const v = document.getElementById('view'), p = document.getElementById('player'); if (!v || v.children.length || !p.hidden) return;
  const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'Try again'; b.onclick = () => location.reload();
  const d = document.createElement('div'); d.className = 'blank'; const t = document.createElement('b'); t.textContent = 'ApnaTube did not load';
  const s = document.createElement('p'); s.textContent = 'Check your internet, or update your browser. Your library is safe.'; d.append(t, s, b); v.append(d);
}, 3000));
