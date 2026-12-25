// Keeps the app itself on the phone, so it opens with no connection. Bot files are kept by the page (IndexedDB).
const V = 'art2-b20', SHELL = ["index.html", "style.css", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png", "app.js", "crew.js", "match.js", "carry.js", "desk.js", "home.js", "images.js", "card-art.js", "art/manifest.json", "shell.js", "store.js", "table.js", "text.js", "worker.js", "bots/index.json"];
self.addEventListener('install', (e) => e.waitUntil(caches.open('app-' + V).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('app-') && k !== 'app-' + V).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), base = new URL('./', self.location).pathname; if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(base)) return; const p = u.pathname.slice(base.length);
  const kept = (k) => caches.open('app-' + V).then((c) => c.match(k));
  if (p === 'bots/index.json') { // the list of bots: the newest when there is a connection, else the last one seen
    e.respondWith((async () => { const c = await caches.open('list'); try { const r = await fetch(e.request, { cache: 'no-store', signal: AbortSignal.timeout?.(4000) }); if (!r.ok) throw 0; await c.put(p, r.clone()); return r; } catch { return (await c.match(p)) || (await kept(p)) || Response.error(); } })()); return;
  }
  const k = e.request.mode === 'navigate' ? 'index.html' : p; if (SHELL.includes(k)) e.respondWith(kept(k).then((r) => r || fetch(e.request)));
});
