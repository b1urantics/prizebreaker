// The person's own card images. They pick their zip in Files; only the cards these decks use are read out of it, shrunk and kept on this phone.
// Nothing is uploaded, and the zip is never read whole: just its index at the end, then one card at a time.
window.Pics = (() => {
  const SETS = { SVI: ['sv1', 'Scarlet & Violet'], TEF: ['sv5', 'Temporal Forces'], TWM: ['sv6', 'Twilight Masquerade'], SFA: ['sv6pt5', 'Shrouded Fable'], SCR: ['sv7', 'Stellar Crown'], SSP: ['sv8', 'Surging Sparks'], PRE: ['sv8pt5', 'Prismatic Evolutions'], JTG: ['sv9', 'Journey Together'], DRI: ['sv10', 'Destined Rivals'], BLK: ['zsv10pt5', 'Black Bolt'], WHT: ['rsv10pt5', 'White Flare'], MEG: ['me1', 'Mega Evolution'], PFL: ['me2', 'Phantasmal Flames'], ASC: ['me2pt5', 'Ascended Heroes'], POR: ['me3', 'Perfect Order'], CRI: ['me4', 'Chaos Rising'], PBL: ['me5', 'Pitch Black'], '30C': ['me55', '30th Celebration'], DLR: ['me6', 'Delta Reign'], MEE: ['mee', 'Mega Evolution Energies'] };
  let list = [], urls = new Map(), have = new Set();
  const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const num = (s) => String(s).split('/')[0].trim().replace(/^0+(?=\d)/, '').toLowerCase();

  // ---- the zip
  async function openZip(f) {
    const read = async (a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer()), tail = Math.min(f.size, 65557 + 20), t = await read(f.size - tail, f.size), d = new DataView(t.buffer); let e = -1;
    for (let i = t.length - 22; i >= 0; i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; } if (e < 0) throw new Error('That isn’t a zip file, or it didn’t finish downloading.');
    let n = d.getUint16(e + 10, true), size = d.getUint32(e + 12, true), at = d.getUint32(e + 16, true);
    if (at === 0xffffffff || n === 0xffff || size === 0xffffffff) { const l = e - 20; if (l < 0 || d.getUint32(l, true) !== 0x07064b50) throw new Error('This kind of zip isn’t supported.'); const o = Number(d.getBigUint64(l + 8, true)), z = new DataView((await read(o, o + 56)).buffer); n = Number(z.getBigUint64(32, true)); size = Number(z.getBigUint64(40, true)); at = Number(z.getBigUint64(48, true)); }
    const c = await read(at, at + size), v = new DataView(c.buffer), u8 = new TextDecoder(), out = []; let p = 0;
    for (let i = 0; i < n && p + 46 <= c.length; i++) { if (v.getUint32(p, true) !== 0x02014b50) break; const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), x = { how: v.getUint16(p + 10, true), locked: v.getUint16(p + 8, true) & 1, size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), at: v.getUint32(p + 42, true), name: u8.decode(c.subarray(p + 46, p + 46 + nl)) };
      for (let q = p + 46 + nl, end = q + xl; q + 4 <= end;) { const id = v.getUint16(q, true), len = v.getUint16(q + 2, true); if (id === 1) { let k = q + 4; for (const key of ['full', 'size', 'at']) if (x[key] === 0xffffffff) { x[key] = Number(v.getBigUint64(k, true)); k += 8; } } q += 4 + len; }
      if (!x.name.endsWith('/')) out.push(x); p += 46 + nl + xl + cl; }
    const take = async (x) => { if (x.locked) throw new Error('This zip has a password.'); const h = new DataView((await read(x.at, x.at + 30)).buffer), s = x.at + 30 + h.getUint16(26, true) + h.getUint16(28, true), b = f instanceof Blob ? f.slice(s, s + x.size) : new Blob([await f.slice(s, s + x.size).arrayBuffer()]); if (x.how === 0) return b; if (x.how === 8 && self.DecompressionStream) return new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob(); throw new Error('This kind of zip isn’t supported.'); };
    return { files: out, take };
  }
  function csv(t) { const rows = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c.replace(/\r$/, '')); rows.push(r); r = []; c = ''; } else c += ch; } if (c || r.length) { r.push(c); rows.push(r); } return rows; }

  // ---- which picture belongs to which card
  const isPic = (n) => /\.(webp|png|jpe?g|gif|avif)$/i.test(n) && !/(^|\/)(__MACOSX|\._)/.test(n), base = (n) => n.split('/').pop();
  async function catalog(z) {
    const pics = z.files.filter((x) => isPic(x.name)), byName = new Map(); pics.forEach((x) => { byName.set(plain(base(x.name)), x); byName.set(plain(x.name), x); });
    const idx = z.files.find((x) => /card[ _-]*index[^/]*\.csv$/i.test(x.name)) || z.files.find((x) => /index[^/]*\.csv$/i.test(x.name)); let out = [];
    if (idx) { const rows = csv((await (await z.take(idx)).text()).replace(/^\ufeff/, '')), h = rows[0].map(plain), col = (...w) => { for (const k of w) { const i = h.findIndex((x) => x === k); if (i >= 0) return i; } for (const k of w) { const i = h.findIndex((x) => x.split(' ').includes(k)); if (i >= 0) return i; } return -1; };
      const cn = col('name', 'card name', 'card'), cu = col('collector number', 'number', 'no'), cf = col('filename', 'file name', 'file', 'path', 'image'); if (cf >= 0) rows.slice(1).forEach((r) => { const x = byName.get(plain(r[cf] || '')) || byName.get(plain(base(r[cf] || ''))); if (x) out.push({ x, name: cn >= 0 ? plain(r[cn]) : null, num: cu >= 0 ? num(r[cu]) : null, hay: ' ' + plain(r.filter((_, i) => i !== cn).join(' ') + ' ' + x.name) + ' ' }); }); }
    if (!out.length) out = pics.map((x) => ({ x, name: null, num: null, hay: ' ' + plain(x.name) + ' ', file: plain(base(x.name).replace(/\.\w+$/, '')) }));
    return out;
  }
  function match(cat) {
    const found = new Map(), named = new Map(); cat.forEach((r) => { if (r.name) (named.get(r.name) || named.set(r.name, []).get(r.name)).push(r); });
    for (const c of list) {
      const n = plain(c.name), alt = [n, 'basic ' + n, n.replace(/^basic /, '')], mon = c.supertype === 'Pokémon', pr = c.prints.map((p) => { const i = p.lastIndexOf('-'), code = p.slice(0, i), s = SETS[code] ? code : Object.keys(SETS).find((k) => SETS[k][0] === code) || code; return { num: num(p.slice(i + 1)), words: [s, ...(SETS[s] || [])].map(plain) }; });
      const pool = named.size ? alt.flatMap((a) => named.get(a) || []) : cat.filter((r) => r.hay.includes(` ${n} `) || r.hay.replace(/ /g, '').includes(n.replace(/ /g, ''))); let best = null, bs = 0;
      for (const r of pool) { const hasNum = (k) => (r.num !== null ? r.num === k : new RegExp(` 0*${k} `).test(r.hay)), inSet = (p) => p.words.some((w) => r.hay.includes(` ${w} `)); let s = pr.some((p) => hasNum(p.num) && inSet(p)) ? 4 : pr.some((p) => hasNum(p.num)) && mon && named.size ? 2 : !mon ? 1 : 0;
        if (s && /(^|\/)01/.test(r.x.name)) s += 0.5; if (s && !named.size && !mon && r.file !== n && !r.file.startsWith(n + ' ') && !r.file.endsWith(' ' + n)) s -= 0.4; if (s > bs) { bs = s; best = r; } }
      if (best) found.set(c.id, best.x);
    }
    return found;
  }
  const SMALL = 330, BIG = 740; // for the table, and for reading up close
  async function shrink(blob) {
    let im; try { im = await createImageBitmap(blob); } catch { const u = URL.createObjectURL(blob); im = new Image(); im.src = u; await im.decode(); URL.revokeObjectURL(u); }
    const at = async (max, q) => { const w = Math.min(max, im.width), h = Math.round((im.height * w) / im.width), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); c.width = c.height = 0; if (!b) throw new Error('This phone couldn’t shrink the image.'); return b.arrayBuffer(); };
    const r = [await at(SMALL, 0.85), blob.size < 260e3 ? await blob.arrayBuffer() : await at(BIG, 0.88)]; im.close?.(); return r; // most are small enough to keep as they are, at full sharpness
  }
  const show = (id, buf) => { if (urls.has(id)) URL.revokeObjectURL(urls.get(id)); urls.set(id, URL.createObjectURL(new Blob([buf], { type: 'image/jpeg' }))); have.add(id); };
  let loaded = null, bigs = new Set(), sharp = [];
  /** The sharp version of a card's picture, ready to draw. The last few stay in memory. */
  async function big(id) { if (!bigs.has(id)) return null; let s = sharp.find((x) => x[0] === id); if (!s) { const b = await store.get('pics', 'big/' + id); if (!b) return null; s = [id, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))]; sharp.push(s); if (sharp.length > 12) URL.revokeObjectURL(sharp.shift()[1]); const im = new Image(); im.src = s[1]; await im.decode?.().catch(() => {}); } return s[1]; }
  /** Swaps the small picture on a reading sheet for the sharp one. */
  async function sharpen(im) { const id = cards[+im.dataset.big]?.id; im.onclick = () => fill(im.src, im.alt); const u = await big(id); if (u) im.src = u; }
  function fill(src, alt) { const v = el('<button id="fill" aria-label="Close"><img></button>'); v.firstChild.src = src; v.firstChild.alt = alt; v.onclick = () => v.remove(); document.body.append(v); }
  /** Gets the pictures of the two decks ready to draw, so none of them pops in late. */
  let warmed = []; const warm = (...ks) => { warmed = [...new Set(ks.flatMap((k) => (decks[k]?.cards || []).map(([id]) => urls.get(id))).filter(Boolean))].map((u) => { const im = new Image(); im.src = u; im.decode?.().catch(() => {}); return im; }); };
  // cards that came with a newer bot and were never looked for in the zip
  const count = () => { const t = new Set(ls.get('pb.pictried') || []), was = ls.get('pb.picneed') || 0, now = have.size ? list.filter((c) => !have.has(c.id) && !t.has(c.id)).length : 0; ls.set('pb.picneed', now); if (now && PBAPP) topUp(); if ((now !== was || (have.size && !bigs.size)) && !$('#home').hidden && $('#sheet').hidden) home(); };
  const use = (c) => { list = c; if (loaded) loaded.then(count); loaded ||= (async () => { const ks = (await store.keys('pics')) || []; for (const k of ks) { if (k.startsWith('big/')) { bigs.add(k.slice(4)); continue; } const b = await store.get('pics', k); if (b) show(k, b); } count(); if (ks.length && V && !busy) { draw(); resume(); } })(); return loaded; };

  // ---- the home-screen app keeps a copy of the zip, so cards from later bots need no second visit to Files
  const ZIP = 'zip'; let topping = false;
  // kept whole when the phone's database takes files, else in pieces of 4 MB
  const PIECE = 4 << 20, pieces = (m) => { let last = [-1]; const at = async (k) => { if (last[0] !== k) last = [k, await store.get('kv', 'zip/' + k)]; if (!last[1]) throw new Error('A piece is missing.'); return new Uint8Array(last[1]); }; return { size: m.size, slice: (a, b = m.size) => ({ arrayBuffer: async () => { const out = new Uint8Array(b - a); for (let p = a; p < b;) { const k = Math.floor(p / PIECE), x = (await at(k)).subarray(p - k * PIECE, Math.min(PIECE, b - k * PIECE)); if (!x.length) break; out.set(x, p - a); p += x.length; } return out.buffer; } }) }; };
  const dropZip = async () => { for (const k of (await store.keys('kv')) || []) if (k === ZIP || String(k).startsWith('zip/')) await store.del('kv', k); };
  const getZip = async () => { const z = await store.get('kv', ZIP); return z?.pieces ? pieces(z) : z; };
  async function keepZip(f, say = () => {}) {
    await dropZip(); const good = async () => { try { const k = await getZip(); if (k.size !== f.size) return false; await openZip(k); return true; } catch { return false; } };
    if ((await store.set('kv', ZIP, f, true)) !== undefined && (await good())) return true; await dropZip();
    for (let k = 0; k * PIECE < f.size; k++) { if ((await store.set('kv', 'zip/' + k, await f.slice(k * PIECE, Math.min(f.size, (k + 1) * PIECE)).arrayBuffer(), true)) === undefined) { await dropZip(); return false; } say((k * PIECE) / f.size); }
    await store.set('kv', ZIP, { pieces: 1, size: f.size }, true); if (await good()) return true; await dropZip(); return false;
  }
  async function topUp() { if (topping || game) return; topping = true; try { const f = await getZip(); if (!f) return; const was = have.size; await load(f, () => {}); if (have.size > was) { prefs.pics = have.size; savePrefs(); toast(`Added ${plural(have.size - was, 'new card image')}.`, 2600); if (!$('#home').hidden && $('#sheet').hidden) home(); } } catch { /* the note on the start screen stays */ } finally { topping = false; } }
  // ---- the screen for it
  let stop = false;
  async function load(f, say) {
    stop = false; say('Reading the zip’s list of files…', 0); // cards that only a newer bot's decks use are taken too, so an update never asks for the zip again
    const nw = index?.versions?.at(-1); if (nw && nw.dir !== prefs.dir) try { const j = await (await fetch(nw.dir + '/cards.json')).json(), s = new Set(list.map((c) => c.id)); list = [...list, ...Object.keys(j.cards).filter((id) => !s.has(id)).map((id) => ({ id, ...j.cards[id] }))]; } catch {}
    const z = await openZip(f), cat = await catalog(z); if (!cat.length) throw new Error('No card images found in that zip.'); const m = match(cat); if (!m.size) throw new Error('None of the images in that zip match the cards in these decks.');
    navigator.storage?.persist?.().catch(() => {}); let n = 0, bad = 0, kept = true; let todo = [...m].filter(([id]) => !bigs.has(id)); if (!todo.length) todo = [...m];
    for (const [id, x] of todo) { if (stop) break; try { const [b, B] = await shrink(await z.take(x)); show(id, b); if ((await store.set('pics', id, b)) === undefined) kept = false; if ((await store.set('pics', 'big/' + id, B)) !== undefined) bigs.add(id); } catch (e) { if (/zip/.test(e.message)) throw e; bad++; } n++; say(`${n} of ${todo.length} cards`, n / todo.length); }
    if (!stop) ls.set('pb.pictried', [...new Set([...(ls.get('pb.pictried') || []), ...list.map((c) => c.id)])]); count();
    return { n: n - bad, bad, total: list.length, missing: list.filter((c) => !have.has(c.id)).map((c) => c.name), kept, stopped: stop };
  }
  /** One tap: Files opens, the images load, and you are back where you were. */
  let input = null;
  function pick(done) {
    input?.remove(); input = el('<input type="file" id="zip" accept=".zip,application/zip" hidden>'); document.body.append(input);
    input.onchange = async () => {
      const f = input.files[0]; if (!f) return; const pr = el('<progress max="1" value="0"></progress>'), tx = el('<p>Opening…</p>'), t0 = performance.now(); sheet({ title: 'Loading your images', sub: `${f.name}, ${Math.round(f.size / 1e6)} MB`, close: false, body: [tx, pr, el('<p class="note">Keep this page open. Only the cards the decks use are read, and nothing is uploaded.</p>')], foot: [btn('Stop', () => { stop = true; }, 'line')] });
      try {
        if (!list.length) await loadBot(entry(prefs.dir), 'none', () => {}); await use(list); const r = await load(f, (t, v) => { tx.textContent = t; pr.value = v; }), use1 = await navigator.storage?.estimate?.().catch(() => null), kept = await navigator.storage?.persist?.().catch(() => false);
        if (PBAPP) { tx.textContent = 'Keeping a copy for cards that come later…'; pr.removeAttribute('value'); r.zip = await keepZip(f, (v) => { pr.value = v; }); }
        const back = ((await store.keys('pics')) || []).filter((k) => !k.startsWith('big/')).length; if (back < have.size) r.kept = false; // asked back, not assumed
        const info = { zip: !!r.zip, back, err: r.kept ? undefined : store.trouble(), cards: have.size, of: r.total, seconds: +((performance.now() - t0) / 1000).toFixed(1), mb: Math.round((use1?.usage || 0) / 1e6), kept: !!kept, stored: r.kept }; ls.set('pb.zip', info); prefs.pics = have.size; savePrefs(); shut(1); home(); (done || (() => {}))();
        if (r.missing.length || !r.kept || r.stopped) sheet({ title: r.stopped ? 'Stopped' : 'Images loaded', sub: `${have.size} of ${r.total} cards have an image now`, body: `${r.kept ? '' : '<p>They show now, but this browser didn’t let the page keep them, so they’re gone when it closes or reloads.</p>'}${r.missing.length ? `<p>These keep the plain card: ${esc(r.missing.slice(0, 40).join(', '))}${r.missing.length > 40 ? ' and others' : ''}.</p>` : ''}`, foot: [btn('Done', () => shut(), 'go')] }); else toast(`All ${r.total} cards have an image now.`, 3000);
      } catch (e) { sheet({ title: 'That didn’t work', sub: String(e.message || e), body: '<p>Nothing was changed. If the zip is still in iCloud, open Files and download it first.</p>', foot: [btn('Try again', () => pick(done), 'go')] }); }
    };
    input.click();
  }
  /** What the start screen should say about images, if anything. The page's own storage remembers that there were some, so it can tell when the phone threw them away. */
  const notice = () => { if (!have.size && !checked) return null; if (!have.size) return prefs.pics ? ['Your phone cleared the card images.', PBAPP ? 'One tap brings them back from your zip.' : 'Browsers can throw away what a page inside Claude keeps once they are closed. One tap brings them back.'] : null; if (!bigs.size) return ['Your card images can be sharper.', 'Load the zip once more to read cards up close.']; const n = ls.get('pb.picneed') || 0; return n ? [`${plural(n, 'card')} in this version ${n === 1 ? 'has' : 'have'} no image yet.`, 'Load the zip once more. Only the new ones are read.'] : null; };
  async function kept() { const z = await store.get('kv', ZIP).catch(() => null), e = await navigator.storage?.estimate?.().catch(() => null), p = await navigator.storage?.persisted?.().catch(() => false); return `<p>${z ? `A copy of your zip (${Math.round(z.size / 1e6)} MB) stays in this app, so new cards get their images by themselves. ` : ''}${e?.usage ? `Everything here takes ${Math.round(e.usage / 1e6)} MB. ` : ''}${p ? 'This phone has agreed to keep it.' : ''}</p>`; }
  let checked = false; const peek = async () => { const ks = (await store.keys('pics')) || []; checked = true; if (!ks.length && prefs.pics && !$('#home').hidden && $('#sheet').hidden) home(); };
  async function panel() {
    if (!list.length && !(await withLoad('Opening the card list', (p) => loadBot(entry(prefs.dir), 'none', p)))) return; await use(list);
    const foot = [btn(have.size ? 'Load images again' : 'Load my card images', () => pick(), 'go')]; if (have.size) foot.unshift(btn('Remove images', async () => { await store.clear('pics'); await dropZip(); urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); have.clear(); bigs.clear(); warmed = []; ls.del('pb.pictried'); prefs.pics = 0; savePrefs(); count(); panel(); toast('Images removed.'); }, 'line'));
    sheet({ title: 'Card images', body: `<p><b>${have.size} of ${list.length}</b> cards in these decks have an image on this device.</p><p>Pick your card image zip from Files. Only the cards these decks use are read out of it and kept on this device. Nothing is uploaded, and the table works without images.</p>${PBAPP ? await kept() : ''}`, foot });
  }
  return { pick, notice, peek, sharp: big, sharpen, warm, use, url: (i) => urls.get(cards[i]?.id) || null, panel, load, have, _: { openZip, catalog, match, keepZip, getZip, dropZip } };
})();
