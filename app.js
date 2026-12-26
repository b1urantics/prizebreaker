// The table. Rules and bot live in worker.js; saved games and versions are at the bottom of this file.
const APP = 'Prizebreaker';          // the app's name; the bot's name comes from bots/index.json
const $ = (s) => document.querySelector(s);
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let BOT = 'Prizebreaker', index = null, cards = [], decks = {}, ver = null, V = null, game = null, busy = false, aim = null, sheetClose = null, lastEst = null;
const speed = () => window.pbSpeed ?? (prefs.fast ? 0.35 : 1);

// ------------------------------------------------------------------------------------------ worker
const W = { w: null, n: 0, open: new Map(), dir: null, spec: undefined, page: false, quiet: 0, patience: 10, naps: 0 };
/** Stops the bot at once, whatever it is doing: the person left the game. The next game starts a new worker. */
function halt() { W.w?.terminate?.(); Crew.end(); W.w = null; W.dir = null; W.open.clear(); self.PBInPage = null; }
// The bot has no time limit, so a worker the phone has shut down must not look like one that is thinking. A live one is heard from several times a second. After 10 seconds
// of silence with the page awake (a sleeping page counts nothing), a new worker takes the game up at the same choice, with the same numbers, so it picks the same. Each time it waits twice as long.
setInterval(() => { if (!game || W.page || !W.open.size) { W.quiet = 0; return; } if (++W.quiet >= W.patience) { W.quiet = 0; W.patience *= 2; const g = clone(game); halt(); game = null; resumeGame(g); } }, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) W.naps++; });
/** How far the bot is with its choice, 0 to 1. The line under "is thinking" only shows once a choice takes longer than a second. */
let mullSince = 0, mullAt = 0;
function thinking(f) { mullAt = f ? Math.max(mullAt, f) : 0; if (!f) mullSince = performance.now(); const b = $('#mid .mull'); if (!b) return; b.classList.toggle('on', !!f && performance.now() - mullSince > 1000); b.firstChild.style.transform = `scaleX(${mullAt.toFixed(3)})`; }
async function startWorker() {
  halt(); const src = W.src = await (await fetch('worker.js')).text();
  try {
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    await new Promise((ok, no) => { const t = setTimeout(ok, 400); w.onerror = (e) => { clearTimeout(t); no(e); }; });
    w.onmessage = (e) => { if (W.w !== w) return; W.quiet = 0; if (e.data.at !== undefined) return thinking(e.data.at); const p = W.open.get(e.data.id); W.open.delete(e.data.id); if (p) (e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.r)); };
    W.w = w; W.page = false;
  } catch (e) { // no background workers here: run on the page itself
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'worker.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    W.page = true; W.w = { postMessage: async (d) => { await wait(20); const a = await self.PBInPage?.(d); if (!a) return; const p = W.open.get(a.id); W.open.delete(a.id); if (p) (a.err ? p[1](new Error(a.err)) : p[0](a.r)); }, terminate() {} };
  }
  W.dir = null; W.spec = undefined;
}
const ask = (d, tr = []) => new Promise((ok, no) => { if (!W.w) return; const id = ++W.n; W.open.set(id, [ok, no]); W.w.postMessage({ ...d, id }, tr); });
const call = (m) => ask({ op: 'call', m });

// ------------------------------------------------------------------------------------------ bot versions
async function fileBytes(dir, name, size, onBytes) {
  const key = name.includes('/') ? name : `${dir}/${name}`; // a player that didn't change is read from the older version's folder
  const kept = await store.get('files', key); if (kept) { onBytes?.(size); return kept; }
  const r = await fetch(key); if (!r.ok) throw new Error(`Couldn't load ${name} (${r.status}).`);
  const rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes?.(value.length); }
  if (name.endsWith('.bin') && n !== size) throw new Error(`${name} came through short.`); // never keep half a player
  const b = new Uint8Array(n); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
  store.set('files', key, b.buffer); return b.buffer;
}
const entry = (dir) => index.versions.find((v) => v.dir === dir) || index.versions.find((v) => v.v === index.latest);
/** Loads a bot version's rules, cards and general player, then the player for its deck. */
async function loadBot(v, deck, progress) {
  const spec = v.players[deck] || null, key = v.packs ? `${spec} ${deck}` : spec, want = [];
  if (W.dir !== v.dir) want.push(['engine.wasm', v.bytes['engine.wasm']], ['cards.json', v.bytes['cards.json']], [(v.players.base || 'base') + '.bin', v.bytes.net]);
  if (spec) want.push([spec + '.bin', v.bytes.net]); const fix = spec && v.fix?.[deck]; // from 1.8 on: what corrects the bot's own win estimate with this deck
  if (fix) want.push([fix[0] + '.bin', fix[1]]);
  const total = want.reduce((a, x) => a + x[1], 0); let got = 0; const add = (n) => { got += n; progress?.(Math.min(1, got / total)); };
  const files = await Promise.all(want.map(([n, s]) => fileBytes(v.dir, n, s, add))); const f = Object.fromEntries(want.map(([n], i) => [n, files[i]]));
  if (W.dir !== v.dir) {
    if (!W.w || W.dir) await startWorker();
    readCards(new TextDecoder().decode(f['cards.json'])); await ask({ op: 'boot', wasm: f['engine.wasm'].slice(0), cards: f['cards.json'].slice(0) }); await ask({ op: 'net', which: 0, buf: f[(v.players.base || 'base') + '.bin'].slice(0) });
    W.dir = v.dir; W.spec = undefined; ver = v; Theirs.clear(); if (v.think.crew) await Crew.hire(W.src, f['engine.wasm'], f['cards.json'], f[(v.players.base || 'base') + '.bin']);
  }
  if (v.think.crew && await Crew.again()) { W.spec = undefined; Theirs.clear(); }
  if (W.spec !== key) { if (v.packs) Theirs.clear(); await Promise.all([ask({ op: 'net', which: 1, buf: spec ? f[spec + '.bin'].slice(0) : null }), Crew.net(spec ? f[spec + '.bin'] : null)]); if (fix) await both({ op: 'fix', buf: f[fix[0] + '.bin'] }); W.spec = key; }
}
// From 1.5 on the bot expects the other side to play its deck well, so its tries use the player trained for the deck it seems to face. From 1.6 on there are also
// players that practised a single matchup: small files with what that changed, one per pair of decks, for both sides. The bot goes by the cards it has seen, never by
// the deck you picked. Files are fetched once the guess is likely; until then, or with no connection, the deck's own player and the general one stand in.
const Theirs = { deck: null, met: new Set(), busy: new Map(), no: new Map(), clear() { this.deck = null; this.met.clear(); this.busy.clear(); } };
/** The file with deck a's matchup player against b: [file, bytes, a's is the second half]. From 1.8 on a few near copies of a list (`twins`) are met with the player for that list. */
const pairOf = (v, a, b) => { for (const o of [b, v.twins?.[b]]) { const p = o && (o === b || o !== a || v.think.race) && v.packs?.[[a, o].sort().join('__')]; if (p) return [p[0], p[1], a > o]; } }, way = (buf, second) => { const k = new DataView(buf).getUint32(4, true), b = second ? buf.slice(8 + k) : buf.slice(8, 8 + k); return b.byteLength ? b : null; };
async function theirs() {
  if (!ver.think.own) return; const { deck, meets } = await call({ op: 'lean' }), v = ver, me = game?.b, fresh = [];
  const get = (f) => { if (!f) return { bad: true }; if (Date.now() < (Theirs.no.get(f[0]) || 0)) return { bad: true }; let x = Theirs.busy.get(f[0]);
    if (!x) { x = { got: null }; Theirs.busy.set(f[0], x); fresh.push(x); fileBytes(v.dir, f[0] + '.bin', f[1]).then((b) => { x.got = b; }).catch(() => { x.bad = true; Theirs.no.set(f[0], Date.now() + 20000); Theirs.busy.delete(f[0]); }); } return x; };
  const at = meets && pairOf(v, me, meets), to = deck && pairOf(v, deck, me), mine = at && !Theirs.met.has(meets) ? get(at) : null, net = deck && v.players[deck] && Theirs.deck !== deck ? get([v.players[deck], v.bytes.net]) : null, pair = net && get(to), fix = net && v.think.mf && v.fix?.[deck] ? get(v.fix[deck]) : null; // from 2.0 on: the other deck's correction too
  for (let i = 0; i < 30 && fresh.some((x) => !x.got && !x.bad); i++) await wait(20); // waits 0.6 seconds at most, once a file; a slow download finishes while the game goes on
  if (ver !== v || game?.b !== me) return;
  if (mine?.got) { const b = way(mine.got, at[2]); Theirs.met.add(meets); if (b) await both({ op: 'vs', deck: meets, buf: b }); }
  if (net?.got && (pair.got || pair.bad) && (!fix || fix.got || fix.bad)) { await both({ op: 'theirs', deck, buf: net.got, fix: fix?.got || null, vs: pair.got ? way(pair.got, to[2]) : null }); Theirs.deck = deck; Theirs.busy.delete(v.players[deck]); }
}
/** From 1.8 on: does the bot go second when the choice is its own? In general by its own deck, and by both decks once an earlier game of the match has shown yours. */
const second = (v, b, know) => (v.second || []).some((l) => { const [x, y] = l.split(' '); return know ? !!y && ((x === b && y === know) || (x === know && y === b)) : !y && x === b; });
/** For the next game of a match: which deck the cards you showed point to, and how many cards that was. */
async function shown(g) { if (g?.match && g.think?.know && W.w && W.dir === g.dir) g.shown = await call({ op: 'shown' }); }
const both = (d) => Promise.all([ask({ ...d, buf: d.buf.slice(0) }), Crew.give(d)]);
function readCards(t) { const j = JSON.parse(t); decks = j.decks; cards = Object.keys(j.cards).sort().map((id) => ({ id, ...j.cards[id] })); cards.forEach((c, i) => { c.i = i; }); window.Pics?.use(cards); }

// ------------------------------------------------------------------------------------------ card faces
const isMon = (c) => c.supertype === 'Pokémon', typeOf = (c) => (c.types || [])[0] || (c.supertype === 'Energy' ? 'Colorless' : null);
const tint = (c) => (isSpecial(c) && ICONS[c.id]?.[1] === '#fff' && ICONS[c.id][0][0] === '#' ? ['', ICONS[c.id][0]] : isMon(c) || c.supertype === 'Energy' ? TYPES[typeOf(c)] || TYPES.Colorless : ['', { Supporter: '#8a4a12', Stadium: '#2d6a4f', Item: '#26557a', 'Pokémon Tool': '#4a4f7a' }[(c.subtypes || []).find((s) => /Supporter|Stadium|Tool|Item/.test(s))] || '#26557a'])[1];
const kind = (c) => (isMon(c) ? (c.subtypes || []).filter((s) => /Basic|Stage/.test(s)).join(' ') || 'Basic' : c.supertype === 'Energy' ? ((c.subtypes || []).includes('Basic') ? 'Basic Energy' : 'Special Energy') : (c.subtypes || []).filter((s) => s !== 'ACE SPEC').join(', '));
const pip = (t) => { const x = TYPES[t] || TYPES.Colorless; return `<i class="pip" style="--t:${x[1]}" title="${t}">${x[0][0]}</i>`; };
const nm = (i) => (i >= 0 && cards[i] ? cards[i].name : 'a card');

const art = (i) => { const u = window.Pics?.url(i); return u ? `<span class="art" style="background-image:url(${u})"></span>` : ''; };
/** The card's own design, for when there is no image: colour by type, HP, what it does and what that costs. Plain shapes of our own. */
const GLYPH = { Item: '<path d="M4 9l8-5 8 5v8l-8 4-8-4z"/><path d="M4 9l8 4 8-4M12 13v8"/>', Supporter: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>', Stadium: '<path d="M3 20h18M5 20V9m14 11V9M3 9l9-5 9 5z"/><path d="M10 20v-6h4v6"/>', 'Pokémon Tool': '<path d="M9.5 14.5l5-5M8 11l-3 3a3.5 3.5 0 0 0 5 5l3-3M16 13l3-3a3.5 3.5 0 0 0-5-5l-3 3"/>' };
const dots = (l) => (l.length ? l.map((t) => { const x = TYPES[t] || TYPES.Colorless; return `<i style="--t:${x[1]}">${x[0][0]}</i>`; }).join('') : '<i class="z">0</i>');
const gives = (c) => typeOf(c), sort = (c) => (c.subtypes || []).find((s) => GLYPH[s]) || 'Item';
function plate(c) {
  if (isMon(c)) return `<span class="plate m"><span class="hp"><small>${esc(kind(c))}</small><b>${c.hp}</b></span>${(c.abilities || []).slice(0, 1).map((x) => `<span class="ab"><em>Ability</em> ${esc(x.name)}</span>`).join('')}${(c.attacks || []).map((x) => `<span class="at1"><span class="co">${dots(x.cost || [])}</span><span class="an">${esc(x.name)}</span><b>${esc(x.damage || '')}</b></span>`).join('')}</span>`;
  const text = (c.rules || []).find((r) => !/^You may play/.test(r)) || ''; if (c.supertype === 'Energy') { const x = TYPES[gives(c)] || TYPES.Colorless, basic = (c.subtypes || []).includes('Basic'); return `<span class="plate e">${basic ? `<span class="disc" style="--t:${x[1]}">${x[0][0]}</span>` : `<span class="disc sq" style="--t:${(ICONS[c.id] || ['#e9e4d6'])[0]};--k:${(ICONS[c.id] || [0, '#33302a'])[1]}">${picture(c)}</span>`}${basic ? '' : `<span class="tx">${esc(text)}</span>`}<small>${esc(kind(c))}</small></span>`; }
  return `<span class="plate r"><span class="kd"><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[sort(c)]}</svg>${esc(kind(c))}</span><span class="tx">${esc(text)}</span></span>`;
}
const face = (c) => `<span class="nm" style="${snug(c.name, 13, 74)}">${esc(c.name)}</span>${art(c.i) ? `${art(c.i)}<span class="sub">${isMon(c) ? `${kind(c)}, ${c.hp} HP` : esc(kind(c))}</span>` : plate(c)}`;
function tile(i, n, at) { const c = cards[i], b = el(`<button data-face="${i}" class="tile${window.Pics?.url(i) ? ' pic' : ''}" style="--t:${tint(c)}">${face(c)}${n > 1 ? `<span class="n">×${n}</span>` : ''}${at ? `<span class="at">${esc(at)}</span>` : ''}</button>`); b._c = i; b.setAttribute('aria-label', c.name + (n > 1 ? `, ${n} copies` : '') + (at ? `, ${at}` : '')); return b; }
/** Attached cards by name, each with the badge it has on the table. */
const has = (l) => [...new Set(l)].map((i) => { const c = cards[i], n = l.filter((x) => x === i).length; return `<span class="has">${c.supertype !== 'Energy' ? toolBadge(c) : isSpecial(c) ? badge(c) : pip(typeOf(c))}${n > 1 ? n + ' ' : ''}${esc(c.name)}</span>`; }).join('');
function fullCard(i, s) {
  const c = cards[i], u = window.Pics?.url(i), cost = (a) => (a.cost || []).map(pip).join('') || '<span class="k">Free</span>';
  const rules = (c.rules || []).filter((r) => !/^You may play (any number of|only 1)|^As long as this Pokémon is on your Bench, prevent all damage/.test(r) || !isMon(c) && !/^You may play/.test(r));
  const body = [
    isMon(c) ? `<div class="k">${esc(kind(c))}${c.evolvesFrom ? `, evolves from ${esc(c.evolvesFrom)}` : ''}${(c.types || []).length ? `, ${c.types[0]}` : ''}${(c.subtypes || []).includes('Tera') ? ', Tera' : ''}</div>` : `<div class="k">${esc(kind(c))}${(c.subtypes || []).includes('ACE SPEC') ? ', ACE SPEC' : ''}</div>`,
    ...(c.abilities || []).map((a) => `<div><h4>Ability: ${esc(a.name)}</h4>${esc(a.text)}</div>`), ...(c.attacks || []).map((a) => `<div><h4>${cost(a)}<span>${esc(a.name)}</span><span>${esc(a.damage || '')}</span></h4>${esc(a.text || '')}</div>`),
    ...rules.map((r) => `<div>${esc(r)}</div>`),
    isMon(c) ? `<div class="k">Weakness: ${(c.weaknesses || []).map((w) => `${w.type} ${esc(w.value || '×2')}`).join(', ') || 'none'}. Resistance: ${(c.resistances || []).map((w) => `${w.type} ${esc(w.value)}`).join(', ') || 'none'}. Retreat: ${(c.retreatCost || []).length || 'free'}.</div>` : ''];
  let on = '';
  if (s) { const fx = { cant_attack: 'Can’t attack this turn or next.', cant_use: 'One of its attacks is locked.', cant_retreat: 'Can’t retreat.', prevent_damage: 'Protected from attack damage and effects.', damage_reduce: 'Takes less damage.', atk_minus: 'Its attacks do less damage.' };
    on = `<div class="full now"><div class="in"><div><b class="hpl">${s.hp - s.dmg}</b> of ${s.hp} HP left${s.dmg ? `, <b>${s.dmg} damage</b>` : ''}</div>${s.energy.length ? `<div>Energy: ${has(s.energy)}</div>` : ''}${s.tools.length ? `<div>Tool: ${has(s.tools)}</div>` : ''}${s.stack.length > 1 ? `<div>Evolved from: ${esc(s.stack.slice(0, -1).map(nm).join(', '))}</div>` : ''}${s.fx.map((f) => `<div>${fx[f[0]] || ''}</div>`).join('')}</div></div>`; }
  return on + (u ? `<img class="shot" src="${u}" data-big="${i}" alt="${esc(c.name)}. Tap to fill the screen.">` : `<img hidden class="shot" data-wait="${i}" alt="${esc(c.name)}. Tap to fill the screen.">`) + `<div class="full" style="--t:${tint(c)}"><div class="top"><b>${esc(c.name)}</b><span>${isMon(c) ? `${c.hp} HP ${pip(typeOf(c))}` : c.supertype === 'Trainer' ? `<svg viewBox="0 0 24 24" class="gl" aria-hidden="true">${GLYPH[sort(c)]}</svg>` : isSpecial(c) ? badge(c) : pip(typeOf(c))}</span></div><div class="in">${body.join('')}</div></div>`;
}

// Only fill in artwork. A download must never restart a choice, move a card or dismiss a sheet.
function refreshCardArt() {
  if (!cards.length) return;
  const pics = window.Pics;
  for (const tile of document.querySelectorAll('.tile[data-face]:not(.pic)')) {
    const i = +tile.dataset.face;
    if (!pics.url(i)) continue;
    tile.querySelector('.nm')?.remove();
    tile.querySelector('.plate')?.remove();
    tile.insertAdjacentHTML('afterbegin', face(cards[i]));
    tile.classList.add('pic');
  }
  for (const im of document.querySelectorAll('img[data-wait]')) {
    const url = pics.url(+im.dataset.wait);
    if (!url) continue;
    im.dataset.big = im.dataset.wait;
    delete im.dataset.wait;
    im.src = url; im.hidden = false;
    pics.sharpen(im);
  }
  if (!V || $('#table').hidden) return;
  for (const el of document.querySelectorAll('#table .hc, #table .mon')) {
    const url = pics.url(el._x?.c ?? el._m?.c);
    if (!url || el._u === url || !el.art) continue;
    if (el._m) paintMon(el, el._q, el._m);
    else { el.art.style.backgroundImage = 'url(' + url + ')'; el._u = url; }
    el.classList.add('pic');
  }
}

// ------------------------------------------------------------------------------------------ sheets, toasts, the centre stage
function sheet({ title, sub, body, foot = [], close = true, onClose }) {
  drawPeek(false);
  const s = $('#sheet'); s.innerHTML = ''; const h = el(`<header><h3>${esc(title)}${sub ? `<p>${esc(sub)}</p>` : ''}</h3></header>`);
  if (close) { const x = el('<button class="x" aria-label="Close">✕</button>'); x.onclick = () => shut(); h.append(x); } else if (V && !$('#table').hidden && V.over === null) { const x = el('<button class="btn">See table</button>'); x.onclick = () => { $('#sheet').hidden = true; $('#shade').hidden = true; drawPeek(true); }; h.append(x); }
  const b = el('<div class="body"></div>'); if (typeof body === 'string') b.innerHTML = body; else if (body) b.append(...[].concat(body));
  const f = el('<footer></footer>'); f.append(...foot); s.append(h, b, f); b.querySelectorAll('img[data-big]').forEach((im) => window.Pics.sharpen(im)); s.hidden = false; $('#shade').hidden = false; sheetClose = close ? onClose || (() => {}) : null; s.scrollTop = 0; return s;
}
function shut(silent) { const s = $('#sheet'); if (s.hidden) return; s.hidden = true; s.innerHTML = ''; $('#shade').hidden = true; const f = sheetClose; sheetClose = null; if (!silent && f) f(); }
$('#shade').addEventListener('click', () => { if (sheetClose) shut(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetClose) { shut(); e.preventDefault(); } });
/** Full screen exists only where the browser lets a page have it. iPhones allow it for videos only, so there the button never shows. */
const canFill = () => !window.Shell?.standalone && !!(document.fullscreenEnabled && document.documentElement.requestFullscreen) && !ls.get('pb.nofull');
async function fillScreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { ls.set('pb.nofull', 1); toast('This browser doesn’t let the page fill the screen.'); } }
const btn = (t, f, cls = '') => { const b = el(`<button class="btn ${cls}">${esc(t)}</button>`); b.onclick = f; return b; };
/** While a choice is open the person may look at the table and come back. */
function drawPeek(on) { if (!V || !on) return; midButton('Look around, then go back.', btn('Back to choice', () => resume(), 'go')); }
function midButton(say, b) { drawMid(say); const r = $('#mid').children[2]; r.innerHTML = ''; r._k = null; if (b) r.append(b); }
let toastT; function toast(t, ms = 2200) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms); }
let stageT, stageEnd = null;
/** Something happening in the middle of the table. A tap anywhere moves on at once; one after another they swap without blinking. */
async function stage(html, ms) {
  const s = $('#stage'); clearTimeout(stageT); s.innerHTML = `<div class="in">${html}</div>`; s.classList.add('on'); if (!still()) move(s.firstChild, { transform: 'translateY(16px) scale(.95)', opacity: 0 }, { transform: 'none', opacity: 1 }, 170);
  await new Promise((r) => { const t = setTimeout(r, ms * speed()); stageEnd = () => { clearTimeout(t); r(); }; }); stageEnd = null; stageT = setTimeout(() => s.classList.remove('on'), 130 * speed());
}
document.addEventListener('pointerdown', () => stageEnd?.(), true);
const bigCard = (i) => { const c = cards[i]; return `<span data-face="${i}" class="tile big${window.Pics?.url(i) ? ' pic' : ''}" style="--t:${tint(c)}">${face(c)}</span>`; };
/** Press and hold: read a card anywhere. */
function hold(e, f) { let t, x, y; e.addEventListener('pointerdown', (v) => { if (v.button) return; x = v.clientX; y = v.clientY; clearTimeout(t); t = setTimeout(() => { e.dataset.held = '1'; f(); }, 430); }); const c = () => clearTimeout(t); e.addEventListener('pointermove', (v) => { if (Math.hypot(v.clientX - x, v.clientY - y) > 9) c(); }); e.addEventListener('pointerup', c); e.addEventListener('pointercancel', c); e.addEventListener('pointerleave', c); e.addEventListener('contextmenu', (v) => { v.preventDefault(); if (matchMedia('(pointer: fine)').matches) f(); }); e.addEventListener('click', (v) => { if (e.dataset.held) { delete e.dataset.held; v.stopImmediatePropagation(); v.preventDefault(); } }, true); }

// ------------------------------------------------------------------------------------------ reading cards
const slotOf = (q, s) => { const p = q ? V.bot : V.me; return s === 0 ? p.active : p.bench[s - 1]; };
function readCard(i, foot) { sheet({ title: cards[i].name, body: fullCard(i), foot, onClose: resume }); }
function readMon(q, s) { const m = slotOf(q, s); if (m) sheet({ title: `${q ? 'The bot’s' : 'Your'} ${nm(m.c)}`, body: fullCard(m.c, m), onClose: resume }); }
function readStadium() { const o = free() ? V.ask.opts.findIndex((x) => x.k === 'stadium') : -1; sheet({ title: nm(V.stadium.c), sub: `Played by ${V.stadium.q ? 'the bot' : 'you'}`, body: fullCard(V.stadium.c), foot: o >= 0 ? [btn('Use it', () => { shut(1); act(o); }, 'go')] : [], onClose: resume }); }
const group = (a) => { const m = new Map(); a.forEach((c) => m.set(c, (m.get(c) || 0) + 1)); return [...m]; };
function gridOf(list, tap) { const g = el('<div class="grid"></div>'); list.forEach(([c, n, at]) => { const t = tile(c, n, at); t.onclick = () => tap(c, t); g.append(t); }); return g; }
function showPile(q) { const d = q ? V.bot.discard : V.me.discard; sheet({ title: `${q ? 'The bot’s' : 'Your'} discard pile`, sub: plural(d.length, 'card'), body: d.length ? gridOf(group([...d].reverse()), (c) => readCard(c, [btn('Back to the pile', () => showPile(q))])) : '<p class="note">Nothing here yet.</p>', onClose: resume }); }
function showUnseen() { sheet({ title: 'Cards you haven’t seen', sub: `Your deck (${V.me.deck}) and your Prizes (${V.me.prizes}) together`, body: gridOf(group(V.unseen), (c) => readCard(c, [btn('Back', showUnseen)])), onClose: resume }); }

// ------------------------------------------------------------------------------------------ playing from the hand
const handOpts = (c) => V.ask.opts.map((o, i) => ({ ...o, i })).filter((o) => o.c === c && ['bench', 'evolve', 'attach', 'tool', 'play', 'handability'].includes(o.k));
function tapHand(x) {
  if (busy) return readCard(x.c); if (!free()) { const j = V.ask ? V.ask.opts.findIndex((o) => o.k === 'card' && o.z === 'hand' && o.c === x.c) : -1; if (V.turn === 0 && j >= 0) return act(j); return readCard(x.c); }
  const o = handOpts(x.c), foot = [], t = o.filter((y) => y.s !== undefined && ['evolve', 'attach', 'tool'].includes(y.k));
  if (t.length) foot.push(btn({ evolve: 'Evolve', attach: 'Attach', tool: 'Attach' }[t[0].k], () => { shut(1); aimHand(x.c, t); }, 'go'));
  o.filter((y) => y.k === 'bench').forEach((y) => foot.push(btn('Put on Bench', () => { shut(1); act(y.i); }, 'go'))); o.filter((y) => y.k === 'play').forEach((y) => foot.push(btn('Play', () => { shut(1); act(y.i); }, 'go'))); o.filter((y) => y.k === 'handability').forEach((y) => foot.push(btn('Use its Ability', () => { shut(1); act(y.i); }, 'go')));
  sheet({ title: cards[x.c].name, sub: x.ok ? '' : x.why, body: fullCard(x.c), foot, onClose: resume });
}
function aimHand(c, t) { if (t.length === 1 && t[0].k !== 'attach') return act(t[0].i); setAim({ say: `${t[0].k === 'evolve' ? 'Evolve' : 'Attach to'} which Pokémon?<small>${esc(nm(c))}</small>`, has: (q, s) => (q ? undefined : t.find((o) => o.s === s)?.i), stop: () => setAim(null) }); }
function setAim(a) { aim = a; draw(); }
// ------------------------------------------------------------------------------------------ Pokémon in play
function tapMon(q, s) {
  if (plan) return plan.lit(q, s) || slotOf(q, s) && plan.look(q, s) ? plan.tap(q, s) : readMon(q, s);
  if (aim) { const i = aim.has(q, s); if (i !== undefined) { const a = aim; aim = null; return a.pick ? a.pick(i) : act(i); } return readMon(q, s); }
  if (q || !free()) return readMon(q, s); const m = slotOf(0, s), c = cards[m.c], acts = el('<div class="acts"></div>');
  (c.abilities || []).forEach((a) => { const i = V.ask.opts.findIndex((o) => o.k === 'ability' && o.s === s), b = el(`<button class="act${i < 0 ? ' off' : ''}"><span class="k">Ability</span><b>${esc(a.name)}</b><span></span><small>${esc(a.text)}</small>${i < 0 ? `<small class="why">${esc(m.abwhy)}</small>` : ''}</button>`); b.disabled = i < 0; b.onclick = () => { shut(1); act(i); }; acts.append(b); });
  if (s === 0) {
    V.ask.attacks.forEach((k) => { const a = c.attacks[k.a], i = V.ask.opts.findIndex((o) => o.k === 'attack' && o.a === k.a && o.b === undefined), b = el(`<button class="act${k.ok ? '' : ' off'}"><span class="c">${k.cost.map(pip).join('') || 'Free'}</span><b>${esc(a.name)}</b><span class="d">${esc(a.damage || '')}</span>${a.text ? `<small>${esc(a.text)}</small>` : ''}${k.ok ? '' : `<small class="why">${esc(c.id === 'team-rockets-mewtwo-ex' && [V.me.active, ...V.me.bench].filter((y) => y && /^Team Rocket/.test(nm(y.c))).length < 4 ? 'Needs 4 or more Team Rocket’s Pokémon in play.' : k.why)}</small>`}</button>`); b.disabled = !k.ok; b.onclick = () => { shut(1); act(i); }; acts.append(b); });
    V.ask.opts.forEach((o, i) => { if (o.k !== 'attack' || o.b === undefined) return; const a = cards[o.c].attacks[o.a], b = el(`<button class="act"><span class="c">${(a.cost || []).map(pip).join('')}</span><b>${esc(a.name)}</b><span class="d">${esc(a.damage || '')}</span><small>From ${esc(nm(o.c))} on your Bench. ${esc(a.text || '')}</small></button>`); b.onclick = () => { shut(1); act(i); }; acts.append(b); });
    const r = V.ask.retreat, b = el(`<button class="act${r.ok ? '' : ' off'}"><span class="c">${r.cost ? Array(r.cost).fill(pip('Colorless')).join('') : 'Free'}</span><b>Retreat</b><span></span>${r.ok ? '' : `<small class="why">${esc(r.why)}</small>`}</button>`); b.disabled = !r.ok; b.onclick = () => { shut(1); const o = V.ask.opts.map((y, i) => ({ ...y, i })).filter((y) => y.k === 'retreat'); setAim({ say: 'Switch in which Benched Pokémon?<small>Retreat</small>', has: (p, z) => (p ? undefined : o.find((y) => y.s === z)?.i), stop: () => setAim(null) }); }; acts.append(b);
  }
  acts.append(...[...acts.children].sort((x, y) => x.disabled - y.disabled)); // what you can do comes first; the rest only says why not
  sheet({ title: `Your ${c.name}`, sub: `${m.hp - m.dmg} of ${m.hp} HP`, body: [acts, el('<p class="note">The whole card</p>'), ...el(`<div>${fullCard(m.c, m)}</div>`).children], onClose: resume });
}
function leftToDo() {
  const o = V.ask.opts, r = []; if (o.some((x) => x.k === 'attack')) r.push('You can still attack.'); if (o.some((x) => x.k === 'attach')) r.push('You haven’t attached Energy this turn.');
  if (o.some((x) => x.k === 'evolve')) r.push('You can still evolve a Pokémon.'); if (!V.flags.supporter && o.some((x) => x.k === 'play' && (cards[x.c].subtypes || []).includes('Supporter'))) r.push('You can still play a Supporter.'); if (o.some((x) => x.k === 'ability')) r.push('You can still use an Ability.'); return r;
}
function endTurn() { if (!free() || busy) return; const i = V.ask.opts.findIndex((o) => o.k === 'end'), l = leftToDo(); if (!l.length) return act(i); sheet({ title: 'End your turn?', body: `<p>${l.map(esc).join('<br>')}</p>`, foot: [btn('Keep playing', () => shut(), 'line'), btn('End turn', () => { shut(1); act(i); }, 'go')], onClose: resume }); }

// ------------------------------------------------------------------------------------------ choices in the middle of an effect
function promptText() {
  const a = V.ask, src = a.src >= 0 ? nm(a.src) : a.l, f = ASK[a.l] && ASK[a.l](a.np, a); let [t, s] = f || [null, null];
  if (!s) { const k = a.opts.find((o) => o.k !== 'done'), z = k?.z, done = a.opts.some((o) => o.k === 'done');
    s = k?.k === 'mine' ? 'Choose one of your Pokémon.' : k?.k === 'opp' ? 'Choose one of the bot’s Pokémon.' : z === 'deck' ? 'Choose a card from your deck.' : z === 'discard' ? 'Choose a card from the discard pile.' : z === 'hand' ? 'Choose a card from your hand.' : z === 'play' ? (k.q ? 'Choose a card on the bot’s side.' : 'Choose a card attached to your Pokémon.') : 'Choose one.'; if (done) s = s.replace(/\.$/, a.np ? ' or finish.' : ' or take none.'); }
  return [t || a.l.split(': ')[0], s];
}
function resume() { if (busy || !V || V.over !== null || !myTurn() || V.ask.l === 'main' || aim || plan || !$('#sheet').hidden) return; prompt(); }
function prompt() {
  const a = V.ask, o = a.opts.map((x, i) => ({ ...x, i })), done = o.find((x) => x.k === 'done'), real = o.filter((x) => x.k !== 'done'), [title, sub] = promptText(), k = real[0]?.k;
  const finish = done ? btn(DONEWORD[a.l] || (a.np ? 'Done' : 'Take none'), () => { shut(1); aim = null; act(done.i); }) : null, src = a.src >= 0 ? btn('Read the card', () => readCard(a.src, [btn('Back', () => shut())]), 'line') : null;
  if ((k === 'mine' || k === 'opp') && SPREAD[a.l]) return planSpread(a, title);
  if ((a.l === 'Adrena-Brain' || a.l === 'Strange Hacking' && !a.np) && real.length) return planMove(a, title);
  if (k === 'mine' || k === 'opp') { // tap a glowing Pokémon on the table
    const stay = a.l === 'Teleportation Burst'; return setAim({ foe: k === 'opp', say: `${esc(sub)}<small>${esc(title)}</small>`, cancel: done ? DONEWORD[a.l] || (a.np ? 'Done' : 'Take none') : null, stop: done ? () => { aim = null; act(done.i); } : null, has: (q, s) => real.find((x) => x.s === s && (x.k === 'opp') === !!q && !(stay && 0))?.i }); }
  if (k === 'num') {
    const n = NUM[a.l]; let ql = n ? n[0] : 'Choose a number.', word = n ? n[1] : (x) => String(x); if (a.l === 'Torment') { const at = cards[V.bot.active.c].attacks; ql = 'Which attack can’t it use next turn?'; word = (x) => at[x].name; }
    return sheet({ title, sub: ql, close: false, body: [el('<div class="acts"></div>')].map((d) => { real.sort((x, y) => (n && n[1](1) !== undefined && real.length === 2 && x.n < 2 && y.n < 2 ? y.n - x.n : x.n - y.n)).forEach((x) => d.append(btn(word(x.n), () => { shut(1); act(x.i); }, 'wide'))); return d; }), foot: [src].filter(Boolean) }); }
  if (k === 'atk') return sheet({ title, sub, close: false, body: [el('<div class="acts"></div>')].map((d) => { real.forEach((x) => { const t = cards[x.c].attacks[x.a], b = el(`<button class="act"><span class="c">${(t.cost || []).map(pip).join('')}</span><b>${esc(t.name)}</b><span class="d">${esc(t.damage || '')}</span><small>${esc(nm(x.c))}. ${esc(t.text || '')}</small></button>`); b.onclick = () => { shut(1); act(x.i); }; d.append(b); }); return d; }), foot: [src].filter(Boolean) });
  if (V.turn === 0) { aim = null; midButton(`${a.extra ? `Bench any of your ${plural(a.extra, 'extra card')}?` : esc(sub)}<small>${a.l === 'setup active' ? 'Tap a card or drag it up' : 'Tap or drag up as many as you like'}</small>`, done ? btn('Done', () => act(done.i), 'go') : null); live.hand.forEach((h) => { if (real.some((x) => x.c === h._x.c)) cls(h, h._c + ' hot'); }); return; }
  return pickCards(a, title, sub, src);
}

// ------------------------------------------------------------------------------------------ choosing cards: tap all of them, then Done once
let pk = null; // the open choice: what may be taken and what is chosen so far
const cardKey = (o) => (o.k === 'done' ? 'done' : [o.c, o.z, o.q ?? '', o.s ?? ''].join(':'));
const moves = () => ({ h: game.h, b: game.b, seed: game.seed, first: game.first, know: game.know, ch: game.ch });
async function pickCards(a, title, sub, src) {
  const at = game.id + ':' + game.ch.length, pair = PAIR[a.l];
  if (pk?.at !== at) {
    let r; try { r = await ask({ op: 'peek', g: moves(), wants: [], full: 1, pair: !!pair }); } catch (e) { return crash(e); }
    if (!game || game.id + ':' + game.ch.length !== at || V.ask?.l !== a.l || !$('#sheet').hidden) return; pk = { at, ...r, sel: [], swap: false, extra: [], n: 0 }; if (TOTAL[a.l] > a.np && !pk.roles) pk.max = TOTAL[a.l] - a.np;
  }
  const p = pk, many = !p.roles && p.max > 1, sels = p.sel; // sel: tile ids in the order they were tapped, or one per kind
  const where = (x) => (x.z === 'play' ? `On ${x.q ? 'the bot’s ' : ''}${nm(slotOf(x.q, x.s).c)}${x.s === 0 ? ' (Active)' : ''}` : x.z === 'stadium' ? 'Stadium' : '');
  const pool = a.search || a.look || a.theirhand || null, had = (a.picked || []).filter((x) => x && x.k === 'card');
  const stock = (x) => { if (x.z === 'stadium') return 1; if (x.z === 'play') { const m = slotOf(x.q, x.s); return Math.max(1, [...m.energy, ...m.tools].filter((c) => c === x.c).length); } const l = pool || (x.z === 'hand' && !x.q ? V.hand.map((h) => h.c) : x.z === 'discard' ? (x.q ? V.bot : V.me).discard : []); return Math.max(1, l.filter((c) => c === x.c).length - had.filter((y) => y.c === x.c).length); };
  const all = [], body = [], note = (t) => el(`<p class="note">${esc(t)}</p>`); if (had.length) body.push(note(`Chosen so far: ${listed(had.map((x) => nm(x.c)))}`));
  const ok = btn('Done', () => { if (ok.disabled) return; const key = (id) => all.find((t) => t.id === id).key, w = p.roles ? p.roles.map((r, i) => [sels[i] ? key(sels[i]) : 'done', r.np]) : sels.map((id, i) => [key(id), a.np + i]), end = !p.roles && (many || !sels.length) && p.next && p.next.opts.some((o) => o.k === 'done'); if (end) w.push(['done', a.np + w.length]); else if (pair && w.length === 2) w.push([p.swap ? 1 : 0, 2]); shut(1); pk = null; take(w); }, 'go');
  const swap = pair ? btn('Swap', () => { p.swap = !p.swap; mark(); }) : null, g0 = el('<div class="grid"></div>');
  const put = (g, x, role) => { const n = stock(x), key = cardKey(x); const single = !many || a.l === 'Crispin'; for (let j = 0; j < (single ? 1 : Math.min(n, p.max)); j++) { const t = { id: `${role ?? ''}/${key}#${j}`, key, c: x.c, role, b: tile(x.c, single ? n : 1, where(x)) }; if (all.some((y) => y.id === t.id)) continue; all.push(t); t.b.onclick = () => { if (!t.b.dataset.held) tap(t); }; hold(t.b, () => readCard(x.c, [btn('Back', () => shut())])); g.append(t.b); } };
  const count = () => sels.filter(Boolean).length;
  /** Which tiles are chosen, which can still be, and what Done would do. */
  function mark() {
    const free = p.roles || !many ? null : new Set(p.next ? p.next.opts.filter((o) => o.k !== 'done').map(cardKey) : []), n = count();
    for (const t of all) { const i = sels.indexOf(t.id), on = i >= 0; t.b.className = `tile${window.Pics?.url(t.c) ? ' pic' : ''}${on ? ' sel' : !free || free.has(t.key) ? '' : ' no'}`; t.b.setAttribute('aria-pressed', on); t.b.querySelector('.tick')?.remove(); if (on && (many || p.roles)) t.b.append(el(`<span class="tick${pair && many ? ' job' : ''}">${esc(pair && many ? pair[(i + (p.swap ? 1 : 0)) % 2] : '✓')}</span>`)); }
    const h = $('#sheet header h3 .cnt'); if (h) h.textContent = `${n} of ${p.max}`;
    const more = !p.roles && p.next && !p.next.opts.some((o) => o.k === 'done') && (many || !n); ok.disabled = more; ok.className = `btn ${n || more ? 'go' : 'line'}`;
    ok.textContent = !n && !more ? DONEWORD[a.l] || 'Take none' : more && many ? `Choose ${p.exact ? p.max - n : 1} more` : many || p.roles ? 'Done' : n ? `Choose ${nm(all.find((t) => t.id === sels[0]).c)}` : 'Choose';
    if (swap) swap.hidden = !(many && n === 2);
  }
  async function tap(t) {
    if (pk !== p) return; const i = sels.indexOf(t.id);
    if (p.roles) { sels[t.role] = i >= 0 ? null : t.id; return mark(); }
    if (!many) { sels.length = 0; if (i < 0) sels.push(t.id); return mark(); }
    if (i < 0 && t.b.classList.contains('no')) return toast(p.next ? 'That one doesn’t go with what you chose.' : 'To change it, tap a chosen card again first.');
    if (p.wait) return; if (i >= 0) sels.splice(i, 1); else sels.push(t.id); p.wait = true; if (i < 0) t.b.classList.add('sel'); else t.b.classList.remove('sel');
    try { const w = sels.map((id) => all.find((x) => x.id === id).key), r = w.length ? await ask({ op: 'peek', g: moves(), wants: w, pair: !!pair }) : { kept: [], next: a }; if (pk !== p) return; p.next = r.next; sels.length = r.kept.length; if (!r.next && p.exact) for (const x of all) if (sels.length < p.max && !sels.includes(x.id)) sels.push(x.id); /* only one answer left: the rules take it */ if (r.next) r.next.opts.forEach((o) => { if (o.k !== 'done') { if (!p.extra.some((x) => cardKey(x) === cardKey(o))) p.extra.push(o); put(g0, o); } }); mark(); } catch (e) { return crash(e); } finally { p.wait = false; }
  }
  if (p.roles) p.roles.forEach((r, i) => { const o = r.opts.filter((x) => x.k !== 'done'), g = el('<div class="grid"></div>'), t = ASK[a.l]?.(r.np, r)?.[1] || 'Take a card.'; body.push(el(`<h4 class="part">${esc(t.replace(/, or none\.$/, '.'))}</h4>`)); if (!o.length) return body.push(note('None in your deck.')); o.forEach((x) => put(g, x, i)); body.push(g); });
  else { a.opts.filter((o) => o.k !== 'done').forEach((x) => put(g0, x)); p.extra.forEach((x) => put(g0, x)); if (!all.length && pool) body.push(note('There’s nothing here you can take.')); body.push(g0); }
  const rest = (pool || []).filter((c) => !all.some((x) => x.c === c)); if (rest.length) body.push(note(a.look ? 'The other cards you looked at' : a.theirhand ? 'The rest of the bot’s hand' : 'The rest of your deck'), dimmed(rest, (c) => readCard(c, [btn('Back', () => shut())])));
  if (a.prized) body.push(note(a.prized.length ? `Not in your deck, so in your Prizes: ${listed(a.prized.map(nm))}` : ''));
  if (many) { const w = MANY[a.l]; sub = typeof w === 'function' ? w(p.max) : w || `Choose ${p.exact ? plural(p.max, 'card') : `up to ${plural(p.max, 'card')}`} ${a.search || a.look ? 'from your deck' : a.theirhand ? 'from the bot’s hand' : { hand: 'from your hand', discard: 'from the discard pile' }[a.opts.find((o) => o.k !== 'done')?.z] || 'to discard'}.`; } else if (p.roles) sub = p.max === 2 ? 'Take one of each, or fewer.' : `Take up to ${p.max}, one of each kind.`;
  const s = sheet({ title, sub, close: false, body, foot: [src, swap, ok].filter(Boolean) }); if (many || p.roles) s.querySelector('header h3').prepend(el('<span class="cnt"></span>')); mark();
}
const dimmed = (list, f) => { const g = gridOf(group(list), f); g.classList.add('fade'); return g; };
/** A search that found nothing to take still shows the deck, as it would across a real table. */
async function seen(ev) {
  const e = ev.find((x) => x.t === 'saw'); if (!e || !game || !V || V.over !== null) return;
  await new Promise((ok) => { const open = () => sheet({ title: nm(e.src), sub: !e.none ? 'What’s left in your deck.' : e.look ? 'Nothing here you can take.' : 'There’s nothing in your deck you can take. This is what’s left in it.', body: [dimmed(e.c, (c) => sheet({ title: nm(c), body: fullCard(c), foot: [btn('Back', () => shut())], onClose: open })), ...(e.prized.length ? [el(`<p class="note">Not in your deck, so in your Prizes: ${esc(listed(e.prized.map(nm)))}</p>`)] : [])], foot: [btn('Done', () => shut(), 'go')], onClose: ok }); open(); });
}

// ------------------------------------------------------------------------------------------ a game from deal to end
const cap = (t) => t[0].toUpperCase() + t.slice(1), who = (p) => (p ? BOT : 'You'), own = (p) => (p ? 'its' : 'your');
/** Turns the engine's events into lines for the log. Cards the person can't know arrive as -1 and stay "a card". */
function lines(ev, acts) {
  const out = [], say = (t) => out.push([acts, t]), kos = ev.filter((e) => e.t === 'ko'), evo = ev.filter((e) => e.t === 'evo'), turn = ev.find((e) => e.t === 'turn'), did = ev.find((e) => e.t === 'do')?.o; let drawn = null;
  if (turn) for (let i = ev.length - 1; i >= 0; i--) { const e = ev[i]; if (e.t === 'mv' && e.f === 'deck' && e.to === 'hand' && e.q === turn.p) { drawn = e.c[e.c.length - 1]; ev = ev.slice(); ev[i] = { ...e, c: e.c.slice(0, -1) }; break; } }
  ev = [...ev].sort((a, b) => (a.t === 'mv' && b.t === 'mv' ? (b.to === 'discard') - (a.to === 'discard') : 0)); // costs before what they paid for
  const pz = (e) => e.t === 'mv' && e.f === 'prize'; ev = [...ev.filter((e) => !pz(e) && e.t !== 'front'), ...ev.filter(pz), ...ev.filter((e) => e.t === 'front')]; // the card you took comes after the Knock Out that earned it
  for (const e of ev) {
    const p = who(e.p);
    if (e.t === 'do') { const o = e.o; if (o.k === 'play') say(`${p} played ${nm(o.c)}.`); if (o.k === 'attack') say(`${p} attacked with ${nm(o.c)}: ${cards[o.c].attacks[o.a].name}.`); if (o.k === 'ability') say(`${p} used ${(cards[o.c].abilities || [{ name: 'an Ability' }])[0].name} (${nm(o.c)}).`); if (o.k === 'retreat') say(`${p} retreated.`); if (o.k === 'stadium') say(`${p} used ${nm(o.c)}.`); if (o.k === 'handability') say(`${p} put ${nm(o.c)} on the Bench with its Ability.`); }
    if (e.t === 'num' && NUM[e.l]) say(`${p} chose: ${NUM[e.l][1](e.n)}.`);
    if (e.t === 'atk') say(`${p} used the attack ${cards[e.c].attacks[e.a].name} from ${nm(e.c)}.`);
    if (e.t === 'coin') say(`Coin: ${e.f.map((x) => (x ? 'heads' : 'tails')).join(', ')}.`);
    if (e.t === 'confused') say('Confused: tails, 30 damage to itself.');
    if (e.t === 'evo') say(`${nm(e.from)} evolved into ${nm(e.c)}.`);
    if (e.t === 'mv' && e.c.length) {
      const c = e.c.filter((x) => x >= 0), hid = e.c.length - c.length, q = who(e.q), t = c.length ? listed(c.map(nm)) + (hid ? ` and ${plural(hid, 'card')}` : '') : plural(hid, 'card'), r = e.f + '>' + e.to, onto = e.on >= 0 ? nm(e.on) : null, ko = kos.some((k) => k.q === e.q);
      if (e.to === 'table' || e.f === 'table' || e.to === 'stadium' || (did?.k === 'play' && r === 'hand>discard' && c.length === 1 && c[0] === did.c)) continue;
      if (e.to === 'play') { if (onto) say(e.f === 'play' ? `${t} moved to ${onto}.` : `${q} attached ${t} to ${onto}${e.f === 'hand' ? '' : ` from the ${e.f === 'discard' ? 'discard pile' : e.f}`}.`); else { const fresh = c.filter((x) => !evo.some((v) => v.c === x)); if (fresh.length) say(`${q} put ${listed(fresh.map(nm))} on the Bench${e.f === 'hand' ? '' : ` from ${own(e.q)} ${e.f === 'discard' ? 'discard pile' : e.f}`}.`); } }
      else if (e.f === 'play') { if (!ko || e.to !== 'discard') say(e.to === 'discard' ? `${t} went to the discard pile.` : `${t} went back to ${own(e.q)} ${e.to}.`); }
      else if (r === 'hand>discard') say(`${q} discarded ${t}.`); else if (r === 'deck>discard') say(`${q} discarded ${t} from ${own(e.q)} deck.`);
      else if (r === 'deck>hand') say(c.length && e.q ? `${q} took ${t}.` : `${q} drew ${t}.`); else if (r === 'discard>hand') say(`${q} took back ${t}.`); else if (r === 'discard>deck') say(`${q} put ${t} back into ${own(e.q)} deck.`); else if (r === 'hand>deck') say(`${q} put ${t} into ${own(e.q)} deck.`);
      else if (r === 'prize>hand') { if (!e.q) say(`Your Prize: ${t}.`); }
    }
    const whose = e.q ? 'The bot’s' : 'Your'; if (e.t === 'hit' && kos.some((k) => k.c === e.c && k.q === e.q) && !ev.some((k) => k.t === 'hp' && k.q === e.q && k.c === e.c && k.n === e.n)) say(`${whose} ${nm(e.c)} took ${e.n} damage.`);
    if (e.t === 'hp') say(e.n > 0 ? `${whose} ${nm(e.c)} took ${e.n} damage.` : `${whose} ${nm(e.c)} healed ${-e.n}.`);
    if (e.t === 'ko') say(`${e.q ? 'The bot’s' : 'Your'} ${nm(e.c)} was Knocked Out.`);
    if (e.t === 'prize') say(`${p} took ${plural(e.n, 'Prize card')}.`);
    if (e.t === 'front') say(`${nm(e.c)} is ${e.q ? 'the bot’s' : 'your'} Active Pokémon now.`);
    if (e.t === 'cond') say(e.is.length ? `${e.q ? 'The bot’s' : 'Your'} Active Pokémon is ${e.is.join(' and ')}.` : `${e.q ? 'The bot’s' : 'Your'} Active Pokémon has no Special Conditions now.`);
    if (e.t === 'stadium') say(e.c >= 0 ? `Stadium in play: ${nm(e.c)}.` : 'The Stadium left play.');
    if (e.t === 'extra') say(`${who(e.q)} drew ${e.c.length ? listed(e.c.map(nm)) : plural(e.n, 'extra card')} for the other side’s new hand${e.n > 1 ? 's' : ''}.`);
    if (e.t === 'saw' && e.none) say(e.look ? `${who(0)} looked at ${plural(e.c.length, 'card')} and took nothing.` : `${who(0)} looked through your deck and took nothing.`);
    if (e.t === 'deckout') say(`${p} can’t draw a card at the start of the turn.`);
  }
  if (turn) { out.push([2, `Turn ${turn.n}: ${turn.p ? BOT : 'you'}`]); if (drawn !== null) out.push([turn.p, turn.p ? `${BOT} drew a card.` : `You drew ${nm(drawn)}.`]); }
  return out;
}
const extras = async (ev) => { const x = ev.find((e) => e.t === 'extra' && e.q === 0); if (x) await stage(`${bigCard(x.c[0])}<span class="cap">You drew ${esc(listed(x.c.map(nm)))} extra.</span>`, 1200); };
async function show(ev, p) {
  if (V.turn === 0) ev = ev.filter((e) => e.t !== 'mv' || e.to !== 'play');
  const add = lines(ev, p); game.log.push(...add); keep(); const sp = speed(), coin = ev.find((e) => e.t === 'coin'), d = ev.find((e) => e.t === 'do')?.o, before = V;
  if (p && d) {
    if (['play', 'ability', 'stadium', 'handability'].includes(d.k)) await stage(`${bigCard(d.c)}<span class="cap">${esc(add[0]?.[1] || '')}</span>`, 800);
    else if (d.k === 'attack') await stage(`<span class="cap">${esc(add[0]?.[1] || '')}</span>`, 700);
    else if (d.k === 'retreat') await stage(`<span class="cap">${esc(BOT)} retreats.</span>`, 450);
  } else if (p) { const m = ev.find((e) => e.t === 'aim' && e.q !== undefined); if (m && before.turn > 0) await stage(`<span class="cap">${esc(nm(m.c))}<br><small>${esc(m.l)}</small></span>`, 380); const got = ev.filter((e) => e.t === 'mv' && e.f === 'deck' && e.to === 'hand' && e.q === 1).flatMap((e) => e.c.filter((c) => c >= 0)); if (got.length) await stage(`${bigCard(got[0])}<span class="cap">${esc(BOT)} took ${esc(listed(got.map(nm)))}.</span>`, 750); }
  await extras(ev);
  if (coin) await stage(`<span class="coins">${coin.f.map((x) => `<span class="coin ${x ? '' : 't'}">${x ? 'Heads' : 'Tails'}</span>`).join('')}</span>`, 900);
  if (d?.k === 'attack' || ev.some((e) => e.t === 'atk')) await lunge(p);
  fallen(ev); V = await call({ op: 'view' }); if (before.turn === 0 && V.turn > 0) { opening(add.length); keep(); } draw();
  ev.filter((e) => e.t === 'hp').forEach((e) => floatOn(e.q, e.s, e.n > 0 ? `−${e.n}` : `+${-e.n}`, e.n > 0 ? '' : 'heal'));
  const ko = ev.filter((e) => e.t === 'ko'); if (ko.length) { const pz = ev.filter((e) => e.t === 'prize').map((e) => `${who(e.p)} took ${plural(e.n, 'Prize')}.`).join(' '); await stage(`<span class="cap">${ko.map((e) => `${e.q ? 'The bot’s' : 'Your'} ${esc(nm(e.c))} is Knocked Out.`).join('<br>')}${pz ? `<br>${esc(pz)}` : ''}</span>`, 1000); }
  const t = ev.find((e) => e.t === 'turn'); if (t && t.p === 0) stage('<span class="cap">Your turn</span>', 600); else if (p) await wait(140 * sp);
}
/** Both sides turn their starting Pokémon face up. */
function opening(back = 0) { const line = (s, w) => `${w} ${w === 'You' ? 'start' : 'starts'} with ${nm(s.active.c)}${s.bench.length ? `. On the Bench: ${listed(s.bench.map((m) => nm(m.c)))}` : ''}.`; game.log.splice(game.log.length - back, 0, [0, line(V.me, 'You')], [1, line(V.bot, BOT)]); if (!back) game.log.push([2, `Turn 1: ${V.cur ? BOT : 'you'}`]); }
const act = (i) => (i >= 0 ? take([[i]]) : undefined);
/** Makes the person's choices in order, each [an option's number or a card's key, how many came before it]. What happened is shown once, after the last. */
async function take(list) {
  if (busy || !game) return; busy = true; aim = null; plan = null; pk = null; const g = game, ev = [];
  sample(); try {
    const l0 = V.ask.l; for (const [k, np] of list) {
      const a = np === undefined ? null : (await call({ op: 'view' })).ask; if (np !== undefined && (a?.l !== l0 || a.np > np)) continue; // the rules already took it: it was the only answer
      const i = typeof k === 'number' ? k : a.opts.findIndex((o) => cardKey(o) === k); if (i < 0) throw new Error(`that choice is gone: ${k}`); const r = await call({ op: 'step', i }); g.ch.push(i); ev.push(...r.ev); }
    keep(); await show(ev, 0); await seen(ev); await loop();
  } catch (e) { crash(e); } finally { busy = false; }
}
const baseFor = (g) => String((BigInt(g.seed) ^ (BigInt(g.ch.length + 1) * 0x9E3779B97F4A7C15n)) & 0xFFFFFFFFFFFFFFFFn);
async function loop() {
  const g = game;
  for (;;) {
    V = await call({ op: 'view' }); if (game !== g) return;
    if (V.over !== null) { await shown(g); if (game !== g) return; busy = false; draw(); return finish(); }
    if (V.who === 0) { busy = false; draw(); if (V.ask.l !== 'main') prompt(); return; }
    draw(); sample(); await shown(g); await theirs(); if (game !== g) return; const naps = W.naps; thinking(0); const d = await Crew.decide({ base: baseFor(g), cfg: ver.think, game: moves() }); if (game !== g) return; if (d.tries && naps === W.naps) { think.n++; think.ms += d.ms; }
    const at = g.ch.length, r = await call({ op: 'step', i: d.i }); g.ch.push(d.i); if (d.est !== undefined) g.est.push([at, V.turn, Math.round((d.est + 1) * 500) / 10]); keep(); await show(r.ev, 1); if (game !== g) return;
  }
}
const think = { n: 0, ms: 0 };
function crash(e) {
  console.error(e); W.dir = null; V = null; const g = game; game = null;
  sheet({ title: 'The rules engine stopped', sub: 'Your game is saved up to the last move.', body: `<p>${PBAPP ? 'Copy this and send it to whoever gave you the app' : 'Copy this for Claude in the chat'}: it says exactly where it stopped.</p><p class="note">${esc(e.message || e)}</p>`, close: false, foot: [btn('Copy', () => copy(JSON.stringify({ stopped: String(e.message || e), game: { ...g, log: undefined } }))), btn('Try again', () => { shut(1); resumeGame(g); }, 'go'), btn('Drop this game', async () => { shut(1); await dropSave(); home(); }, 'line')] });
}
const newSeed = () => { const a = new BigUint64Array(1); crypto.getRandomValues(a); return String(a[0]); };
async function withLoad(title, f) { const p = el('<progress max="1" value="0"></progress>'); sheet({ title, sub: 'Game files are saved on this device. Card images load separately in the background.', body: [p], close: false }); try { await f((x) => { p.value = x; }); shut(1); return true; } catch (e) { sheet({ title: 'That didn’t load', sub: String(e.message || e), body: '<p>Check the connection and try again.</p>', foot: [btn('Close', () => shut())] }); return false; } }
/** The first lines of a game's log: decks, who goes first, mulligans. */
function dealt(h, b, v, d, how, f, r, m) { // from 1.4 on the hands are drawn after the coin choice, and only the difference in restarts gives extra cards, after setup
  game.log.push([2, `${deckName(h)} (you) against ${deckName(b)} (${BOT} ${v})${m ? `, game ${m.n} of a match` : ''}`], [2, m && m.by !== null ? `${m.by ? BOT : 'You'} lost the last game, so ${m.by ? 'it' : 'you'} chose. ${f ? BOT + ' goes' : 'You go'} first.` : how === 'flip' ? `${d.coin ? BOT : 'You'} won the coin flip. ${f ? BOT + ' goes' : 'You go'} first.` : `${f ? BOT + ' goes' : 'You go'} first.`]);
  (r.mull || d.mull).forEach((m, p) => m.forEach((hand) => game.log.push([p, `${who(p)} had no Basic Pokémon and shuffled back: ${listed(hand.map(nm))}.${r.mull ? '' : ` ${p ? 'You drew' : BOT + ' drew'} 1 extra card.`}`])));
  game.log.push(...lines(r.ev || [], 2));
}
const lastLine = (res, how) => [2, `${res === 'W' ? 'You won' : res === 'L' ? BOT + ' won' : 'Draw'}: ${HOW[how].toLowerCase()}.`];
/** `m` is there for a game of a match (match.js): its decks and version are fixed, and `by` says who chooses who goes first. */
async function newGame(h, b, first, m) {
  savePrefs(); // from the first game on, a new bot waits for the Update button
  const v = m ? entry(m.dir) : entry(prefs.dir), keys = decksFor(v), pick = (k) => (keys.includes(k) ? k : keys[Math.floor(Math.random() * keys.length)]); h = pick(h); b = pick(b);
  if (!(await withLoad(`Loading ${BOT} ${v.v}`, (p) => loadBot(v, b, p)))) { if (!$('#table').hidden) home(); return; }
  W.patience = 10; busy = true; V = null; const know = (v.think.know && m?.know) || undefined, go2 = second(v, b, know) ? 1 : 0; let seed = newSeed(), d = await call({ op: 'deal', h, b, seed, know, go2 }); while (m?.by === 1 && !d.coin) { seed = newSeed(); d = await call({ op: 'deal', h, b, seed, know, go2 }); } /* the rules ask the bot only when it has the choice */ let f = first === 'me' ? 0 : first === 'bot' ? 1 : null; openTable();
  const choose = (title) => new Promise((ok) => sheet({ title, sub: 'You choose before you see your hand.', body: '<p>Going first: no Supporter and no attack on your first turn.</p>', close: false, foot: [btn('Go second', () => { shut(1); ok(1); }), btn('Go first', () => { shut(1); ok(0); }, 'go')] }));
  if (m) await stage(`<span class="cap">Game ${m.n}<br><small>${esc(m.stands)}</small></span>`, 1300);
  if (m && m.by === 1) { f = d.pick; await stage(`<span class="cap">${esc(BOT)} lost the last game and chose to go ${f ? 'first' : 'second'}.</span>`, 1500); }
  else if (m && m.by === 0) f = await choose('You lost the last game, so you choose');
  else if (f === null) {
    await stage(`<span class="coins"><span class="coin">${d.coin ? 'Tails' : 'Heads'}</span></span><span class="cap">${d.coin ? `${esc(BOT)} won the coin flip.` : 'You won the coin flip.'}</span>`, 1300);
    if (d.coin) { f = d.pick; await stage(`<span class="cap">${esc(BOT)} chose to go ${f ? 'first' : 'second'}.</span>`, 1200); }
    else f = await choose('You won the coin flip');
  }
  const r = await call({ op: 'first', v: f }); window.Pics.warm(h, b); game = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), app: APPV, bot: BOT, v: v.v, dir: v.dir, h, b, seed, first: f, how: m && m.by !== null ? (f ? 'bot' : 'me') : first, ...(m ? { match: { id: m.id, n: m.n, by: m.by } } : {}), ...(know ? { know } : {}), ch: [], est: [], log: [], think: v.think }; if (m) Match.hold(m);
  dealt(h, b, v.v, d, first, f, r, game.match); if (know) game.log.push([2, `${BOT} remembers ${deckName(know)} from earlier in the match.`]); const [theirs, mine] = (r.mull || d.mull).map((m) => m.length), times = (n) => (n > 1 ? ` ${n} times` : '');
  if (r.mull) { const x = mine - theirs; if (mine || theirs) await stage(`<span class="cap">${[mine && `${esc(BOT)} had no Basic Pokémon${times(mine)} and drew a new hand.`, theirs && `You had no Basic Pokémon${times(theirs)} and drew a new hand.`, x && `${x > 0 ? 'You draw' : esc(BOT) + ' draws'} ${Math.abs(x)} extra after setup.`].filter(Boolean).join('<br>')}</span>`, 2200); }
  else if (mine || theirs) await stage(`<span class="cap">${mine ? `${esc(BOT)} had no Basic Pokémon${mine > 1 ? ` ${mine} times` : ''}, so you drew ${mine} extra.` : ''}${mine && theirs ? '<br>' : ''}${theirs ? `You had no Basic Pokémon${theirs > 1 ? ` ${theirs} times` : ''}, so ${esc(BOT)} drew ${theirs} extra.` : ''}</span>`, 1800);
  await extras(r.ev || []); V = await call({ op: 'view' }); if (V.turn > 0) opening();
  keep(); try { await loop(); } catch (e) { crash(e); } busy = false;
}
async function resumeGame(g) {
  const v = index.versions.find((x) => x.dir === g.dir); if (!v) return sheet({ title: 'That bot version is missing', sub: `This game was played against ${g.bot} ${g.v}.`, foot: [btn('Close', () => shut())] });
  if (!(await withLoad('Opening your game', (p) => loadBot(v, g.b, p).catch((e) => { if (!v.away) throw e; return loadBot(v, 'none', p); })))) { if (!$('#table').hidden) home(); return; } // a version that came off finishes an open game with its general player
  Match.resumed(g); busy = true; openTable(); try { await call({ op: 'deal', h: g.h, b: g.b, seed: g.seed, know: g.know }); await call({ op: 'first', v: g.first }); V = await ask({ op: 'replay', list: g.ch }); game = g; window.Pics.warm(g.h, g.b); draw(); await loop(); } catch (e) { game = g; crash(e); } busy = false;
}
function openTable() { $('#home').hidden = true; $('#table').hidden = false; skeleton(); fit(); }
function endHow() { const L = V.over === 0 ? V.bot : V.me, Wn = V.over === 0 ? V.me : V.bot; if (V.over < 0) return 'draw'; if (Wn.prizes === 0) return 'prizes'; if (!L.active && !L.bench.length) return 'nopokemon'; return 'deckout'; }
const HOW = { prizes: 'All Prizes taken', nopokemon: 'No Pokémon left in play', deckout: 'Ran out of cards', concede: 'Conceded', draw: 'Draw' };
/** The end of a game. In a match, match.js shows the score and what comes next. */
function finish(conceded) {
  const g = game; if (!g) return; const res = conceded ? 'L' : V.over === 0 ? 'W' : V.over === 1 ? 'L' : 'D', how = conceded ? 'concede' : endHow();
  Object.assign(g, { res, how_ended: how, turns: V.turn, prizes: V.turn ? [6 - V.me.prizes, 6 - V.bot.prizes] : [0, 0], done: new Date().toISOString(), ms: think.n ? Math.round(think.ms / think.n) : 0, perf: smoothness() }); g.log.push(lastLine(res, how));
  addGame(g); dropSave(); game = null; busy = false; if (V) { V.over = V.over ?? 1; draw(); } refreshIndex(); const r = record(g.v);
  const t = turning(g), body = [el(`<p class="big">${res === 'W' ? 'You won' : res === 'L' ? `${esc(BOT)} won` : 'Draw'}</p>`), el(`<p>${HOW[how]} on turn ${g.turns}. Prizes taken: you ${g.prizes[0]}, ${esc(BOT)} ${g.prizes[1]}.</p>`), el(`<p>Your record against ${esc(BOT)} ${esc(g.v)} is <b>${r.w} to ${r.l}</b>${r.d ? ` with ${plural(r.d, 'draw')}` : ''}.</p>`), el(db ? '<p>The whole game is saved, move by move. Claude can read it from here, so there’s nothing to copy or send.</p>' : '<p>The whole game is saved on this device, move by move. Send game shares it so the bot can learn from it.</p>')];
  if (t && res === 'W') body.push(el(`<p>Its own win estimate fell most around turn ${t.turn}, from ${t.from}% to ${t.to}%.</p>`));
  if (g.match) return Match.after(g, { how: `${HOW[how]} on turn ${g.turns}. Prizes taken: you ${g.prizes[0]}, ${BOT} ${g.prizes[1]}.`, sub: () => el(db ? '<p>Every game is saved, move by move. Claude can read them from here, so there’s nothing to copy or send.</p>' : '<p>Every game is saved on this device, move by move.</p>') });
  const up = updatePanel(); if (up) body.push(up);
  sheet({ title: 'Game over', body, close: false, foot: [btn('Home', () => { shut(1); home(); }), ...(db ? [] : [btn('Send game', () => Carry.sendSheet(g, () => { shut(1); home(); }))]), btn('See the game', () => showGame(g, () => { shut(1); home(); })), btn('Play again', () => { shut(1); newGame(prefs.h, prefs.b, prefs.first); }, 'go')] });
}
function showMenu() {
  const b = (t, f, c = '') => btn(t, f, 'wide ' + c), d = el('<div class="acts"></div>'); if (canFill()) d.append(b(document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => { shut(); fillScreen(); }));
  d.append(b('Game log', showLog), b(prefs.fast ? 'Bot moves: fast. Slow down' : 'Bot moves: normal. Speed up', () => { prefs.fast = !prefs.fast; savePrefs(); shut(); toast(prefs.fast ? 'Fast moves on.' : 'Normal speed.'); }), b('How to play here', () => sheet({ title: 'How to play here', body: HELP, onClose: resume })), b('Leave the table, keep the game', () => { shut(1); if (busy) halt(); game = null; aim = null; busy = false; home(); }));
  if (game) d.append(b('Concede this game', () => sheet({ title: 'Concede?', sub: Match.giveUp(game), foot: [btn('Keep playing', () => shut(), 'line'), btn('Concede', async () => { shut(1); if (busy) halt(); else { busy = true; await shown(game).catch(() => {}); } const g = game; finish(true); if (g) V = null; }, 'go')], onClose: resume }), 'line'));
  sheet({ title: `${BOT} ${ver.v}`, sub: `${Match.menu(game)}${deckName(game?.h)} against ${deckName(game?.b)}`, body: d, onClose: resume });
}
const logList = (l) => `<ol class="log">${l.map(([p, t]) => `<li class="${p === 2 ? 't' : p ? 'b' : ''}">${esc(t)}</li>`).join('')}</ol>`;
function showLog() { const l = game?.log || []; const s = sheet({ title: 'Game log', body: logList(l), foot: [btn('Copy', () => copy(l.map((x) => x[1]).join('\n')))], onClose: resume }); const b = s.querySelector('.body'); b.scrollTop = b.scrollHeight; }
async function copy(t, quiet) { try { await navigator.clipboard.writeText(t); if (!quiet) toast('Copied.'); return true; } catch { sheet({ title: 'Copy this', body: [Object.assign(el('<textarea id="out" rows="10" style="width:100%;background:#0a2429;border-radius:10px;padding:10px;border:0"></textarea>'), { value: t })], foot: [btn('Close', () => shut())], onClose: resume }); $('#out').select(); } }
const HELP = `<p><b>Drag a card up</b> from your hand to play it. Drop Energy, Tools and Evolutions on a glowing Pokémon.</p><p><b>Placing damage counters:</b> tap a glowing Pokémon to add one, tap − to take it back, then Confirm.</p><p><b>While the bot plays,</b> a tap anywhere skips to its next move.</p><p><b>Badges on a Pokémon:</b> round ones are Basic Energy, square ones special Energy, and a dark one with a gold edge is its Tool. Tap the Pokémon for the names.</p><p><b>Tap a card</b> to read it and see what it can do. Press and hold reads any card, any time.</p><p><b>Tap your Active Pokémon</b> to attack, use its Ability or retreat. Greyed ones say why.</p><p><b>Tap a discard pile</b> to look through it, or your deck to see which cards you haven’t seen yet.</p><p><b>End turn</b> asks first if you still have something useful to do.</p>` + (matchMedia('(pointer: fine)').matches ? '<p><b>On a computer:</b> drag with the mouse, right-click a card to read it, and in a wide window rest the mouse on a card to see it at the side. Keys: <b>E</b> ends your turn, <b>Enter</b> confirms, <b>Esc</b> goes back, <b>M</b> opens the menu, <b>Tab</b> moves between cards.</p>' : '');
