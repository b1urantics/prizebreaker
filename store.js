// Keeping things: this phone's own storage first, and the page's private database so nothing is lost if the phone clears it.
const PBAPP = 'app' in document.documentElement.dataset, APPV = document.documentElement.dataset.app || 'claude'; // true in the home-screen app, false on the page in Claude
// An iPhone can drop the connection to its database while another app (Files, for the image zip) is in front. So a failed step opens it
// again and repeats once, and if the database stays shut the browser's cache store takes over.
const store = (() => {
  let p = null, trouble = null, shut = 0; // shut: when the database last refused to open at all
  const alt = () => ls.get('pb.alt') && window.caches, url = (s, k) => `/pb-kept/${s}/${encodeURIComponent(k)}`;
  const open = () => (p ||= new Promise((ok, no) => { const t = setTimeout(() => no(new Error('The database did not open.')), 6000), r = indexedDB.open('prizebreaker', 1); r.onupgradeneeded = () => ['files', 'games', 'pics', 'kv'].forEach((s) => r.result.createObjectStore(s)); r.onsuccess = () => { clearTimeout(t); r.result.onclose = () => { p = null; }; ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); }; }));
  const once = async (s, m, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(s, m), q = f(t.objectStore(s)); let v; if (q) q.onsuccess = () => { v = q.result; }; t.oncomplete = () => ok([v]); t.onerror = t.onabort = () => no(t.error || new Error('stopped')); }); };
  /** [value], or null when it failed twice */
  const tx = async (s, m, f) => {
    if (Date.now() - shut < 20000) return null;
    for (let k = 0; k < 2; k++) { let opened = false; try { await open(); opened = true; return await once(s, m, f); } catch (e) {
      trouble = `${e?.name || ''} ${e?.message || e}`.slice(0, 120); const d = p; p = null; d?.then((x) => x.close()).catch(() => {}); if (/Quota/.test(trouble)) break; if (k && !opened) shut = Date.now(); if (!k) await new Promise((r) => setTimeout(r, 150)); } }
    return null;
  };
  const cache = async (f) => { try { return await f(await caches.open('pb-kept')); } catch (e) { trouble += ` / ${e?.name || e}`; return undefined; } };
  const altKeys = async (s) => (await cache(async (c) => (await c.keys()).map((r) => new URL(r.url).pathname).filter((u) => u.includes(`/pb-kept/${s}/`)).map((u) => decodeURIComponent(u.split('/').pop())))) || [];
  const altGet = (s, k) => cache(async (c) => { const r = await c.match(url(s, k)); return !r ? undefined : r.headers.get('content-type') === 'application/json' ? r.json() : r.headers.get('x-blob') ? r.blob() : r.arrayBuffer(); });
  const altSet = (s, k, v) => cache(async (c) => { const bin = v instanceof ArrayBuffer || v instanceof Blob; await c.put(url(s, k), new Response(bin ? v : JSON.stringify(v), { headers: { 'content-type': bin ? 'application/octet-stream' : 'application/json', ...(v instanceof Blob ? { 'x-blob': '1' } : {}) } })); ls.set('pb.alt', 1); return k; });
  return {
    get: async (s, k) => { const r = await tx(s, 'readonly', (o) => o.get(k)); return r?.[0] ?? (alt() ? await altGet(s, k) : undefined); },
    /** The key when it was kept, undefined when nothing could keep it. */
    set: async (s, k, v, big) => { const r = await tx(s, 'readwrite', (o) => o.put(v, k)); return r ? r[0] : window.caches && !big ? altSet(s, k, v) : undefined; },
    del: async (s, k) => { await tx(s, 'readwrite', (o) => o.delete(k)); if (alt()) await cache((c) => c.delete(url(s, k))); },
    all: async (s) => { const r = (await tx(s, 'readonly', (o) => o.getAll()))?.[0] || []; if (alt()) for (const k of await altKeys(s)) r.push(await altGet(s, k)); return r; },
    keys: async (s) => { const r = (await tx(s, 'readonly', (o) => o.getAllKeys()))?.[0] || []; return alt() ? [...new Set([...r, ...(await altKeys(s))])] : r; },
    clear: async (s) => { await tx(s, 'readwrite', (o) => o.clear()); if (alt()) await cache(async (c) => { for (const k of await altKeys(s)) await c.delete(url(s, k)); }); },
    trouble: () => trouble, _: { drop: async () => (await open()).close() },
  };
})();
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* no storage here */ } } };
let prefs = { h: 'dragapult', b: 'hydrapple', first: 'flip', fast: false, dir: null, ...(ls.get('pb.prefs') || {}) }, games = new Map(), db = null;
const savePrefs = () => { ls.set('pb.prefs', prefs); dbSet('state/prefs', prefs); };
// ---- the page's database (private to its owner; Claude can read it back)
const queue = new Map(); let sending = false;
function dbSet(path, v) { queue.set(path, v); push(); }
async function push() { if (sending || !db) return; sending = true; try { while (queue.size) { const [k, v] = queue.entries().next().value; queue.delete(k); try { if (v === null) await db.doc(k).delete(); else await db.doc(k).set(JSON.parse(JSON.stringify(v))); if (k.startsWith('games/')) { const g = games.get(k.slice(6)); if (g) { g.sent = 1; store.set('games', g.id, g); } } } catch (e) { if (!queue.has(k)) queue.set(k, v); dbTrouble = String(e.message || e); await new Promise((r) => setTimeout(r, 6000)); if (++fails > 5) break; } } } finally { sending = false; } }
let dbTrouble = null, fails = 0;
const clean = (g) => { const { sent, copied, ...r } = g; return r; };
let lastSave = 0, saveT;
/** After every choice: to the phone at once, to the database at most every few seconds. */
function keep() { if (!game) return; memSave = game; ls.set('pb.save', { ...game, saved: Date.now() }); const f = () => { lastSave = Date.now(); if (game) dbSet('state/save', { ...game, saved: Date.now() }); }; clearTimeout(saveT); if (Date.now() - lastSave > 5000) f(); else saveT = setTimeout(f, 5000); }
let memSave = null;
async function dropSave() { clearTimeout(saveT); memSave = null; ls.del('pb.save'); dbSet('state/save', { id: null }); }
function addGame(g) { games.set(g.id, g); store.set('games', g.id, g); const l = ls.get('pb.games') || []; l.push({ ...g, log: undefined }); if (!ls.set('pb.games', l.slice(-60))) ls.set('pb.games', l.slice(-10)); dbSet('games/' + g.id, clean(g)); }
async function openStore(late) {
  (ls.get('pb.games') || []).forEach((g) => games.set(g.id, { ...g, log: g.log || [] })); ((await store.all('games')) || []).forEach((g) => games.set(g.id, g));
  (async () => { try { db = await window.claude?.use?.('db'); if (!db) return; const [p, s, c, mt] = await Promise.all([db.doc('state/prefs').get(), db.doc('state/save').get(), db.collection('games').get(), db.doc('state/match').get()]); c.docs.forEach((d) => { const g = d.data(); if (g?.id && !games.has(g.id)) { games.set(g.id, { ...g, sent: 1 }); store.set('games', g.id, { ...g, sent: 1 }); } else if (g?.id) games.get(g.id).sent = 1; }); games.forEach((g) => { if (!g.sent) dbSet('games/' + g.id, clean(g)); }); Match.late(mt.exists ? mt.data() : null); late?.(p.exists ? p.data() : null, s.exists ? s.data() : null); push(); } catch (e) { dbTrouble = String(e.message || e); } })();
}
