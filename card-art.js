// Art for every shipped deck. Paths are relative to the GitHub Pages project.
const CardArt = (() => {
  const urls = new Map(), ready = new Set(), saved = new Set();
  let packs, pending, total = 0, retryTimer, refreshFrame;

  // Keep playing with text cards if the network or device storage is unavailable.
  async function request(path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const r = await fetch(path, { signal: controller.signal });
      if (!r.ok) throw new Error('Could not load ' + path);
      return await r.arrayBuffer();
    } finally { clearTimeout(timer); }
  }
  async function check(buf, pack) {
    if (buf?.byteLength !== pack.bytes) return false;
    if (!window.crypto?.subtle) return true;
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') === pack.sha256;
  }
  async function read(pack) {
    const path = pack.file;
    let buf = await store.get('files', path);
    const cached = await check(buf, pack);
    if (!cached) {
      buf = await request(path);
      if (!await check(buf, pack)) throw new Error('Incomplete download of ' + path);
    }
    if (!ready.has(path)) {
      const zip = await window.Pics._.openZip(new Blob([buf]));
      if (zip.files.length !== pack.cards) throw new Error('Incomplete card set');
      const items = await Promise.all(zip.files.map(async item => {
        const match = /^([a-z0-9-]+)\.(webp|jpg)$/.exec(item.name);
        if (!match) throw new Error('Invalid image name');
        const file = await zip.take(item);
        return [match[1], file.slice(0, file.size, match[2] === 'jpg' ? 'image/jpeg' : 'image/webp')];
      }));
      for (const [id, image] of items) urls.set(id, URL.createObjectURL(image));
      ready.add(path);
      if (!refreshFrame) refreshFrame = requestAnimationFrame(() => {
        refreshFrame = null;
        refreshCardArt();
      });
    }
    if (cached || (await store.set('files', path, buf)) !== undefined) saved.add(path);
    status();
  }
  function status() {
    const note = document.getElementById('art-status');
    const again = document.getElementById('art-retry');
    const missing = !packs || ready.size !== packs.length;
    if (again) again.hidden = !!pending || (!missing && saved.size === packs.length);
    if (!note) return;
    if (!missing) {
      note.textContent = urls.size + ' included images are ready.' + (saved.size === packs.length
        ? ' They’re saved for offline play.' : pending ? ' Saving to this device…' : ' This device couldn’t save every image for offline play.');
    } else {
      note.textContent = (total ? urls.size + ' of ' + total + ' images ready. ' : '') +
        (pending ? 'Loading the included images…' : 'Some images couldn’t load. You can keep playing with text cards.');
    }
  }
  async function prepare() {
    if (!packs) {
      const data = JSON.parse(new TextDecoder().decode(await request('art/manifest.json')));
      if (!Array.isArray(data) || !data.length ||
        !data.every(p => /^art\/[a-z0-9-]+\.zip$/.test(p.file) && p.cards > 0)) throw new Error('Invalid card art list');
      packs = data;
      total = packs.reduce((n, p) => n + p.cards, 0);
      status();
    }
    const queue = packs.filter(p => !saved.has(p.file));
    async function next() {
      while (queue.length) {
        const pack = queue.shift();
        try { await read(pack); }
        catch (e) { console.warn('Card images unavailable', pack.file, e.message); }
      }
    }
    await Promise.all([next(), next(), next(), next()]);
  }
  function load(retry = true) {
    if (pending || (packs && saved.size === packs.length)) return pending;
    clearTimeout(retryTimer);
    pending = prepare().catch(e => console.warn('Card images unavailable', e.message)).finally(() => {
      pending = null;
      status();
      if (retry && (!packs || ready.size < packs.length)) retryTimer = setTimeout(() => load(false), 5000);
    });
    status();
    return pending;
  }
  addEventListener('online', () => load());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (!packs || ready.size < packs.length)) load();
  });
  return { load, status, url: id => urls.get(id), ids: () => urls.keys() };
})();
