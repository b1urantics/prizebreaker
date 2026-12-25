// Drawing the table. Every card on it is one element that stays alive: a change touches only that card, and cards glide to their new place.
const still = () => speed() < 0.05 || matchMedia('(prefers-reduced-motion:reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.25,1)', move = (e, from, to, ms, o = {}) => (e.animate ? e.animate([from, to], { duration: ms, easing: EASE, ...o }) : null);
const put = (e, html) => { if (e._h !== html) { e.innerHTML = html; e._h = html; } }, cls = (e, c) => { if (e._c !== c) { e.className = c; e._c = c; } };
const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const live = { 0: [], 1: [], hand: [] }; let dropFrom = null, fitted = '', wide = 110, room = [70, 70];

let chips = false;
/** Shares out the height the page really has. A phone inside Claude's own bars can leave as little as 320 by 467, so nothing here is a fixed size.
 *  While you choose among the bot's Pokémon the hand steps aside and its Bench gets the room. */
const insets = () => { const p = $('#safe') || document.body.appendChild(el('<i id="safe"></i>')), s = getComputedStyle(p); return parseFloat(s.paddingTop) + parseFloat(s.paddingBottom); };
function fit() {
  const t = $('#table'); if (t.hidden) return; const desk = innerWidth >= 900, tall = (t.clientHeight || innerHeight), W0 = desk ? Math.min(innerWidth - 350, 1000, Math.max(620, tall * 1.05)) : Math.min(innerWidth, 620), H = (t.clientHeight || innerHeight) - insets(), foe = !!(plan?.foe || aim?.foe), n = (P) => Math.max(H < 560 ? 4 : 5, P?.bench.length || 0), k = [W0, H, desk, foe, n(V?.me), n(V?.bot), foe && V.bot.bench.length].join();
  if (k === fitted) return; fitted = k; const free = H - (H > 600 ? 98 : 84), S = foe ? [0.3, 0.22, 0.22, 0.26, 0] : [0.15, 0.185, 0.215, 0.175, 0.275], big = Math.min(desk ? 1.7 : 1.25, Math.max(1, free / 628)), cap = [foe ? 130 : 100, 126, 140, 112, 150].map((x) => x * big); let h = S.map((x, i) => Math.min(cap[i], free * x)), rest = free - h.reduce((a, b) => a + b, 0);
  [0, 3, 1, 2].forEach((i) => { const add = Math.max(0, Math.min(rest, cap[i] - h[i])); h[i] += add; rest -= add; }); document.body.classList.toggle('desk', desk); t.style.maxWidth = W0 + 'px'; const per = (m) => Math.min(96 * big, (W0 - 8 - 4 * (Math.min(m, 6) - 1)) / Math.min(m, 6)), aw = Math.min(W0 - 2 * 88 - 16, h[2] * 1.6), w1 = foe ? Math.min(110, (W0 - 8) / Math.max(3, Math.min(6, V.bot.bench.length)) - 4) : per(n(V?.bot)), w = per(n(V?.me)); room = [w, w1]; room.n = H < 560 ? 4 : 8; room.h = [h[3], h[0]]; room.a = [h[2], h[1]];
  chips = h[0] < 64; wide = aw; t.classList.toggle('tight', h[2] < 104); t.classList.toggle('foe', foe); t.classList.toggle('chips', chips); $('#bb').classList.toggle('slim', h[0] < 96); $('#mb').classList.toggle('slim', h[3] < 96);
  [['#mb', 0, h[3]], ['#bb', 0, h[0]], ['#ma', 1, h[2]], ['#ba', 1, h[1]]].forEach(([x, act, y]) => { const z = measures(act, y); [['hp', z.hp], ['bar', z.bar], ['dm', z.dm], ['co', z.co], ['tl', z.tl]].forEach(([n, v]) => $(x).style.setProperty('--' + n, v + 'px')); });
  Object.entries({ w1, h1: h[0], w, h: h[3], aw, a1: h[1], ah: h[2], hh: h[4], hw: Math.min(108 * big, Math.max(h[4] * 0.82, (W0 - 24) / 3.55)) }).forEach(([n, v]) => t.style.setProperty('--' + n, v.toFixed(1) + 'px'));
}
addEventListener('resize', () => { fitted = ''; fit(); if (V && !$('#table').hidden) draw(); }); window.visualViewport?.addEventListener('resize', () => { fitted = ''; fit(); });
const myTurn = () => V && V.over === null && V.who === 0, free = () => myTurn() && V.ask.l === 'main';

// ------------------------------------------------------------------------------------------ Pokémon in play
/** Long words get smaller letters, so no name is cut in the middle of a word. */
const snug = (n, px, space) => { const L = Math.max(...n.split(/[ -]/).map((w) => w.length)), f = Math.min(px, space / (L * 0.575)); return f < px ? `font-size:${Math.max(8, f).toFixed(1)}px` : ''; };
/** How wide a bold word is at 1px, measured once. */
const textW = (() => { const m = new Map(), x = document.createElement('canvas').getContext('2d'); return (s) => { let w = m.get(s); if (!w) { x.font = `750 100px ${getComputedStyle(document.body).fontFamily}`; w = (x.measureText(s).width / 100) * 1.02 - s.length * 0.022; m.set(s, w); } return w; }; })();
/** On the Bench the Pokémon's own name gets the room, and what goes before or after it (Mega, Cynthia's, ex) a small line of its own. */
const benchName = (n, px, space) => { const ex = / ex$/.test(n), m = /^(Mega|Team Rocket's|Cynthia's|Lillie's|Ethan's|N's|Teal Mask|Wellspring Mask|Bloodmoon|Fan) (.+)$/.exec(n.replace(/ ex$/, '')), main = m ? m[2] : n.replace(/ ex$/, ''), by = [m && m[1].replace('Team ', '').replace(' Mask', ''), ex && 'ex'].filter(Boolean).join(' '); const f = space / textW(main), k = f < 11 ? Math.max(0.72, f / 11) : 1; return `<span class="nm" style="font-size:${Math.min(px, Math.max(11, f)).toFixed(1)}px">${k < 1 ? `<b style="transform:scaleX(${k.toFixed(3)});margin-right:${(-(1 - k) * textW(main)).toFixed(2)}em">${esc(main)}</b>` : esc(main)}${by ? `<small${space / textW(by) < 10 ? ` style="font-size:${Math.max(8, space / textW(by)).toFixed(1)}px"` : ''}>${esc(by)}</small>` : ''}</span>`; };
/** The Active Pokémon's name on one line, squeezed a little when it is long. */
const activeName = (n) => { const f = (wide - 15) / textW(n), k = f < 12.5 ? Math.max(0.68, f / 12.5) : 1; return `<span class="nm" style="font-size:${Math.max(12.5, Math.min(15, f)).toFixed(1)}px">${k < 1 ? `<b style="transform:scaleX(${k.toFixed(3)});margin-right:${(-(1 - k) * textW(n)).toFixed(2)}em">${esc(n)}</b>` : esc(n)}</span>`; };
/** The sizes that go with a card's height: letters of the HP left, height of its bar, letters of the damage and of a condition, letters of an Energy, side of a Tool, lines left for the picture. */
const measures = (act, h, two) => { const [hp, bar, dm, co, en, tl, nm] = act ? (h >= 104 ? [28, 40, 18, 13, 14, 25, 25] : h >= 84 ? [25, 33, 15, 11.5, 12.5, 23, 21] : [21, 27, 13, 10.5, 11, 19, 19]) : h >= 96 ? [20, 29, 13.5, 11, 11.5, 20, two ? 30 : 20] : h >= 86 ? [20, 28, 12.5, 11, 11.2, 20, two ? 25 : 16] : h >= 70 ? [17, 23, 11.5, 10, 10.3, 17, two ? 25 : 16] : [16, 21, 11, 10, 9.6, 16, two ? 24 : 15]; return { hp, bar, dm, co, en, tl, mid: h - bar - nm }; };
/** Every Energy card on a Pokémon: [card, type it gives, how much it gives]. The rules list what it all gives in the order of the cards. */
function attached(s) {
  const me = cards[s.c], many = (c) => ({ 'team-rockets-energy': 2, 'ignition-energy': me.evolvesFrom ? 3 : 1, 'neo-upper-energy': (me.subtypes || []).includes('Stage 2') ? 2 : 1 }[c.id] || 1), l = s.energy.map((i) => [cards[i], '', many(cards[i])]), grass = l.filter(([c]) => !isSpecial(c) && c.name.includes('Grass')), sum = () => l.reduce((a, x) => a + x[2], 0);
  if (sum() + grass.length === s.gives.length) grass.forEach((x) => { x[2] = 2; }); // a Pokémon that doubles Basic Grass Energy
  if (sum() !== s.gives.length) { l.forEach((x) => { x[2] = 1; }); const x = l.find(([c]) => isSpecial(c)); if (x) x[2] = Math.max(1, 1 + s.gives.length - l.length); }
  let k = 0; l.forEach((x) => { x[1] = s.gives[k] || typeOf(x[0]) || 'Colorless'; k += x[2]; }); return l;
}
/** The Energy row: one badge a card. When they don't fit side by side they tuck together a little, then take a second line if there is one, then equal ones share a badge with a number beside or on it. */
function energyRow(s, space, px, lines) {
  const one = attached(s).flatMap(([c, t, n]) => (isSpecial(c) ? [[c.id + n, badge(c, n), n > 1 ? 2.35 : 1.5]] : Array(n).fill([t, pip(t), 1.36]))); if (!one.length) return ['', 0]; const G = 1.5, wide1 = (l, f) => l.reduce((a, x) => a + x[2] * f + G, -G);
  const m = new Map(); one.forEach((x) => m.set(x[0], [...(m.get(x[0]) || []), x])); const same = [...m.values()].map((l) => (l.length > 1 ? [0, `<span class="g">${l[0][1]}<span class="x">×${l.length}</span></span>`, l[0][2] + 1.5] : l[0])), near = [...m.values()].map((l) => (l.length > 1 ? [0, `<span class="g on">${l[0][1]}<span class="k">${l.length}</span></span>`, l[0][2] + 0.4] : l[0]));
  const out = (l, f, tuck, wrap, w) => [`<span class="pips${wrap ? '' : ' tuck'}" style="font-size:${f.toFixed(1)}px${wrap ? '' : `;--o:${(G - tuck).toFixed(1)}px`}">${l.map((x) => x[1]).join('')}</span>`, Math.min(w, space)], rows = (l, f) => { let n = 1, at = -G; for (const x of l) { const w = x[2] * f + G; if (at + w > space && at > 0) { n++; at = -G; } at += w; } return n; };
  for (const [l, f, most, wrap] of [...(one.length > 6 ? [] : [[one, px, 0.3, 0], [one, px, 0, 1]]), [same, px, 0, 0], [same, px * 0.9, 0, 0], [same, px, 0, 1], [near, px, 0.2, 0], [near, px * 0.88, 0.3, 0]]) { const w = wide1(l, f), over = l.length > 1 ? Math.max(0, w - space) / (l.length - 1) : Math.max(0, w - space); if (wrap ? lines > 1 && rows(l, f) <= lines : over <= most * f + (most ? G : 0)) return out(l, f, over, wrap, w); }
  const f = Math.max(8.5, px * 0.8), w = wide1(near, f); return out(near, f, near.length > 1 ? Math.max(0, w - space) / (near.length - 1) : 0, 0, w);
}
/** What was done to the Active Pokémon that goes on after the attack, in two words, and shorter words for it and the Special Conditions when they don't all fit. */
const LASTS = { cant_attack: 'Can’t attack', cant_use: 'Attack locked', cant_retreat: 'Can’t retreat', prevent_damage: 'Protected', damage_reduce: 'Takes less', atk_minus: 'Hits weaker' };
const SHORT = { Asleep: 'SLP', Paralyzed: 'PAR', Confused: 'CNF', Poisoned: 'PSN', Burned: 'BRN', 'Can’t attack': 'No attack', 'Attack locked': 'Locked', 'Can’t retreat': 'No retreat', Protected: 'Immune', 'Takes less': 'Shield', 'Hits weaker': 'Weaker' };
const lasting = (s) => [...new Set(s.fx.map((f) => LASTS[f[0]]).filter(Boolean))];
/** What a card in play shows: name, HP left, damage, Energy, Tool, conditions. `plan` is what the counters being placed right now would do. */
function monInfo(q, s) {
  const c = cards[s.c], act = s.s === 0, p = plan?.look(q, s.s), dmg = s.dmg + (p?.dmg || 0), left = Math.max(0, s.hp - dmg), cond = act ? (q ? V.bot : V.me).cond : [], pic = window.Pics?.url(s.c), short = chips && q && !act;
  const name = act ? activeName(c.name) : benchName(c.name, short || room.h[q] < 70 ? 11.5 : 13, room[q] - 7), z = measures(act, act ? room.a[q] : room.h[q], !act && name.includes('<small')), W = act ? wide : room[q], hp = left <= 0 && p ? 'KO' : String(left);
  const tools = s.tools.map((t) => toolBadge(cards[t])).join(''), tw = s.tools.length * (z.tl + 2), side = act ? 7 : 3, num = Math.min(z.hp, (W - 2 * side - tw - 1) / (hp.length * 0.585)), of = `/${s.hp}`, ofw = act ? 14 : 10.5, full = act ? hp.length * num * 0.585 + of.length * ofw * 0.56 + tw + 2 * side + 2 <= W : left <= 99 && !tw;
  const bar = `<span class="hpb${left <= s.hp / 3 ? ' low' : ''}${p?.dmg ? ' chg' : ''}${dmg ? ' hurt' : ''}"><b${num < z.hp ? ` style="font-size:${num.toFixed(1)}px"` : ''}>${hp}</b>${full && !short ? `<i>${of}</i>` : ''}${tools ? `<span class="tls">${tools}</span>` : ''}<em style="transform:scaleX(${left / s.hp})"></em></span>`;
  const dw = dmg && !p && !short ? (String(dmg).length + 1) * z.dm * 0.6 + z.dm * 0.7 + 3 : 0, inner = W - 7, row = z.en * 1.42 + 2, line = z.co * 1.36 + 2; let l = act ? [...cond.map((x) => [x, '']), ...lasting(s).map((x) => [x, ' fx'])] : [];
  let cf = z.co; const lw = () => l.reduce((a, [x]) => a + textW(x) * cf + cf * 0.76 + 2.5, 0), hd = dw ? z.dm * 1.35 + 2 : 0, crowd = (h) => h && z.mid < h + row - 3; if (lw() > inner - dw || (l.length && crowd(line) && s.energy.length)) l = l.map(([x, k]) => [SHORT[x] || x, k]); if (lw() > inner - dw) cf = Math.max(9.5, (cf * (inner - dw)) / lw());
  const top = Math.max(hd, l.length ? line * Math.ceil(lw() / Math.max(1, inner - dw)) : 0), beside = crowd(top), taken = beside ? dw + (l.length ? lw() : 0) : 0, [en, ew] = energyRow(s, Math.max(z.en * 2.9, inner - taken), z.en, Math.max(1, Math.floor((z.mid - (beside ? 0 : top)) / row)));
  const word = act && s.tools.length && !p?.tag && !beside && !short ? s.tools.map((t) => nm(t)).join(', ') : '', said = word && textW(word) * 11.5 + ew + 18 <= W ? `<span class="tool">${esc(word)}</span>` : '';
  if (short) return `${name}${en}${bar}`;
  const small = !pic && s.s === 0 && room.a?.[q] > 132 && !l.length && !p?.tag ? (c.attacks || []).slice(s.gives.length || dmg ? -1 : -2) : [];
  return `${name}<span class="mid">${dw || l.length ? `<span class="top${beside ? ' by' : ''}">${l.length ? `<span class="cs"${cf < z.co ? ` style="--co:${cf.toFixed(1)}px"` : ''}>${l.map(([x, k]) => `<span class="cond${k}">${x}</span>`).join('')}</span>` : ''}${dw ? `<u>−${dmg}</u>` : ''}</span>` : ''}${small.length ? `<span class="atks">${small.map((a) => `<span class="at1"><span class="co">${dots(a.cost || [])}</span><span class="an">${esc(a.name)}</span><b>${esc(a.damage || '')}</b></span>`).join('')}</span>` : ''}</span><span class="low1${p?.tag && z.mid > 33 + row ? ' up' : ''}">${en}${said}</span>${bar}` +
    (p?.tag ? `<span class="tag"${p.back ? ' data-take="1" role="button" aria-label="Take one back"' : ''}>${p.back ? '<span class="take">−</span>' : ''}<b>${esc(p.tag)}</b></span>` : '');
}
/** What a card in play is called when it is read out. */
const spoken = (q, s) => { const c = cards[s.c]; return `${q ? 'Bot’s' : 'Your'} ${c.name}, ${s.hp - s.dmg} of ${s.hp} HP, ${s.energy.length ? `Energy: ${listed(s.energy.map(nm))}` : 'no Energy'}${s.tools.length ? `, Tool: ${listed(s.tools.map(nm))}` : ''}${s.s ? '' : [...(q ? V.bot : V.me).cond, ...lasting(s)].map((x) => `, ${x}`).join('')}`; };
function newMon() {
  const b = el('<button class="mon"><span class="art"></span><span class="info"></span></button>'); b.art = b.firstChild; b.info = b.lastChild;
  hold(b, () => readMon(b._q, b._s)); b.addEventListener('click', (e) => (e.target.closest('[data-take]') && plan ? plan.take(b._q, b._s) : tapMon(b._q, b._s))); return b;
}
function paintMon(b, q, s) {
  const c = cards[s.c], u = window.Pics?.url(s.c) || ''; b._q = q; b._s = s.s; b._m = s; b.dataset.q = q; b.dataset.s = s.s; if (b._u !== u) { b._u = u; b.art.style.backgroundImage = u ? `url(${u})` : ''; }
  const k = (TYPES[typeOf(c)] || TYPES.Colorless)[0][0]; if (b.art.dataset.k !== k) b.art.dataset.k = k;
  if (u && s.s === 0 && b._sharp !== u) { b._sharp = u; window.Pics.sharp(c.id).then((x) => { if (x && b._u === u && b.isConnected) b.art.style.backgroundImage = `url(${x})`; }); } else if (s.s && b._sharp) { b._sharp = null; if (u) b.art.style.backgroundImage = `url(${u})`; }
  if (b._t !== c.i) { b._t = c.i; b.style.setProperty('--t', tint(c)); } put(b.info, monInfo(q, s));
  const lab = spoken(q, s); if (b._l !== lab) { b._l = lab; b.setAttribute('aria-label', lab); }
}
/** Marks what an attack knocked out, from the damage at its old place, before the others move up. */
function fallen(ev) {
  const sum = new Map(); ev.filter((e) => e.t === 'hit').forEach((e) => { const x = monAt(e.q, e.s); if (x) sum.set(x, (sum.get(x) || 0) + e.n); }); const left = (x) => x._m.hp - x._m.dmg - (sum.get(x) || 0) - (x._plan || 0);
  ev.filter((e) => e.t === 'ko').forEach((e) => { const x = live[e.q].filter((y) => !y._dead && y._m.c === e.c).sort((a, b) => left(a) - left(b))[0]; if (x) x._dead = 1; }); live[0].concat(live[1]).forEach((x) => { x._plan = 0; });
}
/** Which old element is which Pokémon now: same bottom card, then the likeliest by place, stage, Energy and damage. */
function pair(old, want) {
  const m = new Map(), used = new Set(old.flatMap((o, j) => (o._dead ? [j] : []))), s = []; want.forEach((w, i) => old.forEach((o, j) => { const a = o._m; if (a.stack[0] === w.stack[0]) s.push([(a.s === w.s ? 5 : 0) + (a.stack.length === w.stack.length ? 8 : 0) + (a.energy.join() === w.energy.join() ? 4 : 0) + (a.dmg === w.dmg ? 2 : 0), i, j]); }));
  s.sort((a, b) => b[0] - a[0]).forEach(([, i, j]) => { if (!m.has(i) && !used.has(j)) { m.set(i, old[j]); used.add(j); } }); return m;
}
function spots(row, n, first) { const have = row.querySelectorAll('.spot'); for (let i = have.length; i < n; i++) row.append(el('<span class="spot"></span>')); for (let i = n; i < have.length; i++) have[i].remove(); if (first) row.querySelectorAll('.spot').forEach((x) => row.append(x)); }
function side(q, anim) {
  const P = q ? V.bot : V.me, want = [P.active, ...P.bench].filter(Boolean), old = live[q], was = anim ? new Map(old.map((e) => [e, box(e)])) : null, m = pair(old, want), bench = $(q ? '#bb' : '#mb'), front = $(q ? '#ba' : '#ma').children[1];
  const now = want.map((w, i) => m.get(i) || newMon()), gone = old.filter((e) => !now.includes(e)); if (anim) gone.forEach((e) => leave(e, was.get(e))); gone.forEach((e) => e.remove());
  now.forEach((e, i) => { const before = e._m; paintMon(e, q, want[i]); const home = want[i].s === 0 ? front : bench; if (e.parentNode !== home) home.append(e); if (anim && before && m.get(i) && (before.energy.length < want[i].energy.length || before.stack.length < want[i].stack.length || before.tools.length < want[i].tools.length)) e._pop = 1; });
  now.filter((e) => e._s > 0).forEach((e, i) => { if (bench.children[i] !== e) bench.insertBefore(e, bench.children[i] || null); }); spots(bench, Math.max(0, Math.min(P.benchmax, room.n) - P.bench.length)); spots(front, P.active ? 0 : 1); live[q] = now;
  if (anim) now.forEach((e, i) => { const a = was.get(e) || (q === 0 && dropFrom) || null, b = box(e); if (a && b.w) { const dx = a.x - b.x, dy = a.y - b.y, k = a.w / b.w; if (Math.abs(dx) + Math.abs(dy) > 2 || Math.abs(k - 1) > 0.02) { e.style.zIndex = 3; const an = move(e, { transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transformOrigin: '0 0', transform: 'none' }, 260); if (an) an.onfinish = () => { e.style.zIndex = ''; }; } else if (e._pop) move(e, { transform: 'scale(1.1)' }, { transform: 'none' }, 260); } else if (b.w) move(e, { transform: `translateY(${q ? -40 : 60}px) scale(.8)`, opacity: 0 }, { transform: 'none', opacity: 1 }, 260); e._pop = 0; });
}
function leave(e, r) { if (!r?.w) return; const g = e.cloneNode(true); g.className = 'mon gone'; g.style.cssText += `;position:fixed;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;margin:0`; document.body.append(g); const a = move(g, { transform: 'none', opacity: 1 }, { transform: 'scale(.7) rotate(4deg)', opacity: 0 }, 420); if (a) a.onfinish = () => g.remove(); else g.remove(); }
const monAt = (q, s) => live[q].find((e) => e._s === s);
/** The Active Pokémon steps forward when it attacks; whatever is hit shakes. */
async function lunge(q) { const e = monAt(q, 0); if (!e || still() || !e.animate) return; const y = q ? 34 : -34; e.style.zIndex = 4; await e.animate([{ transform: 'none' }, { transform: `translateY(${-y / 4}px)`, offset: 0.35 }, { transform: `translateY(${y}px) scale(1.06)` }], { duration: 230, easing: 'ease-in' }).finished.catch(() => {}); e.animate([{ transform: `translateY(${y}px) scale(1.06)` }, { transform: 'none' }], { duration: 240, easing: EASE }); setTimeout(() => { e.style.zIndex = ''; }, 260); }
function floatOn(q, s, text, c = '') { const e = monAt(q, s); if (!e) return; let x = e.offsetWidth / 2 - e.parentNode.scrollLeft, y = e.offsetHeight / 3; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } // where it ends up, even if it is still gliding there
  const f = el(`<div class="float ${c}">${text}</div>`); f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.append(f); setTimeout(() => f.remove(), 1000); if (!c && !still() && e.animate) e.animate([0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 280 }); }

// ------------------------------------------------------------------------------------------ Prizes, piles, the bar
function skeleton() {
  live[0] = []; live[1] = []; live.hand = []; fitted = ''; plan = null; ['#bb', '#mb', '#hand', '#mid'].forEach((s) => { $(s).innerHTML = ''; });
  [1, 0].forEach((q) => { const f = $(q ? '#ba' : '#ma'), P = () => (q ? V.bot : V.me); f.innerHTML = '<div class="tiles"><button class="pz"></button><button></button></div><div class="act1"></div><div class="tiles r"><button></button><button></button></div>'; const [a, b] = f.children[0].children, [c, d] = f.children[2].children;
    a.onclick = () => toast(`${q ? 'The bot has' : 'You have'} ${plural(P().prizes, 'Prize')} left to take.`); b.onclick = q ? () => toast(`The bot has ${plural(V.bot.handn, 'card')} in its hand.`) : showMenu; c.onclick = () => showPile(q); d.onclick = () => (q ? toast(`The bot has ${P().deck} cards in its deck.`) : showUnseen()); if (!q) { b.className = 'menu'; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>Menu'; } });
}
function counts(q) {
  const s = q ? V.bot : V.me, f = $(q ? '#ba' : '#ma'), [a, b] = f.children[0].children, [c, d] = f.children[2].children, w = q ? 'Bot’s' : 'Your', top = s.discard[s.discard.length - 1], set = (e, h, l) => { put(e, h); if (e._l !== l) { e._l = l; e.setAttribute('aria-label', l); } };
  set(a, `<b>${V.turn ? s.prizes : 6}</b>Prizes`, `${w} Prizes: ${s.prizes} left`); if (q) set(b, `<b>${s.handn}</b>Hand`, `The bot has ${s.handn} cards in hand`);
  set(c, `<b>${s.discard.length}</b>Discard${top === undefined ? '' : `<small>${esc(nm(top))}</small>`}`, `${w} discard pile, ${s.discard.length} cards`); set(d, `<b>${s.deck}</b>Deck`, `${w} deck, ${s.deck} cards`);
}
function draw() {
  if (!V) return; if (!$('#ma').children.length) skeleton(); fit(); const anim = !still() && live[0].length + live[1].length > 0;
  $('#table').classList.toggle('choosing', !!(plan || aim)); counts(1); counts(0); side(1, anim); side(0, anim); drawMid(); drawHand(anim); dropFrom = null; marks();
}
/** The line in the middle: smaller words, then fewer, when they don't fit. */
function drawMid(say) { midLine(say); const t = $('#mid .say'), k = t.innerHTML + t.clientWidth; if (t._t === k) return; t.classList.remove('sm'); if (t.scrollHeight > t.clientHeight + 1) t.classList.add('sm'); t._t = t.innerHTML + t.clientWidth; }
function midLine(say) {
  const m = $('#mid'); if (m.children.length !== 3) { m.innerHTML = '<span class="l"></span><div class="say"></div><span class="r"></span>'; } const [l, t, r] = m.children;
  const st = V.stadium ? `<button class="stad${free() && V.ask.opts.some((o) => o.k === 'stadium') ? ' can' : ''}"><small>Stadium</small>${esc(nm(V.stadium.c))}</button>` : ''; if (l._h !== st) { put(l, st); if (st) l.firstChild.onclick = () => readStadium(); }
  const f = V.flags, used = [f.energy ? 'Energy attached' : 'Energy not attached yet', f.supporter ? 'Supporter played' : null].filter(Boolean).join(', ');
  put(t, say || (V.over !== null ? 'The game is over.' : V.turn === 0 ? 'Setting up' : myTurn() ? (plan ? plan.say() : aim ? aim.say : free() ? `Your turn<small>${used}</small>` : promptText()[1]) : `${esc(BOT)} is thinking…<i class="mull"><b></b></i>`));
  const key = [plan ? 'p' : aim ? 'a' + !!aim.stop + (aim.cancel || '') : 'e', V.turn > 0 && V.over === null, free(), free() && leftToDo().length > 0, say ? Math.random() : 0, plan ? plan.key() : ''].join('|'); if (r._k === key) return; r._k = key; r.innerHTML = '';
  if (plan) return r.append(...plan.buttons()); if (aim) { if (aim.stop) { const c = btn(aim.cancel || 'Cancel', () => aim.stop(), 'line'); c.id = 'cancel'; r.append(c); } return; }
  if (V.turn > 0 && V.over === null) { const e = el('<button id="end">End turn</button>'); e.disabled = !free(); if (free() && leftToDo().length) e.classList.add('quiet'); e.onclick = endTurn; r.append(e); }
}
function drawHand(anim) {
  const h = $('#hand'), picked = (V.ask?.picked || []).filter((p) => p && p.k === 'card').map((p) => p.c), old = live.hand.slice(), was = anim ? new Map(old.map((e) => [e, box(e)])) : null, dk = anim ? box($('#ma').children[2].children[1]) : null; let fresh = 0;
  const now = V.hand.map((x, i) => {
    const j = old.findIndex((e) => e._x.c === x.c), c = cards[x.c]; let e; if (j >= 0) [e] = old.splice(j, 1); else { e = el(`<button class="hc" style="--t:${tint(c)}"><span class="nm" style="${snug(c.name, 13, 74)}">${esc(c.name)}</span><span class="art"></span><span class="sub">${isMon(c) ? `<b>${c.hp}</b> HP<br><span class="st">${c.evolvesFrom ? esc(kind(c)) : 'Basic'}</span>` : esc(kind(c))}</span>${plate(c)}</button>`); e.art = e.children[1]; dragCard(e); }
    e._x = { ...x, i }; e.dataset.h = i; const u = window.Pics?.url(x.c) || ''; if (e._u !== u) { e._u = u; e.art.style.backgroundImage = u ? `url(${u})` : ''; }
    const k = picked.indexOf(x.c), sel = k >= 0 && V.turn === 0; if (sel) picked.splice(k, 1); cls(e, `hc${u ? ' pic' : ''}${free() && !x.ok ? ' no' : ''}${free() && x.ok ? ' can' : ''}${sel ? ' sel' : ''}`);
    const lab = `${c.name}, ${kind(c)}${free() ? (x.ok ? ', can be played' : ', can’t be played now') : ''}`; if (e._l !== lab) { e._l = lab; e.setAttribute('aria-label', lab); } return e; });
  old.forEach((e) => e.remove()); now.forEach((e, i) => { if (h.children[i] !== e) h.insertBefore(e, h.children[i] || null); }); live.hand = now;
  if (anim) now.forEach((e) => { const a = was.get(e), b = box(e); if (b.x > innerWidth || b.x + b.w < 0) return; if (a) { const d = a.x - b.x; if (Math.abs(d) > 2) move(e, { transform: `translateX(${d}px)` }, { transform: 'none' }, 240); } else move(e, { transform: `translate(${dk.x - b.x}px,${dk.y - b.y}px) scale(.55)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }, 300, { delay: 45 * fresh++, fill: 'backwards' }); });
}
/** Lights up what the current choice allows. */
function marks() {
  for (const q of [0, 1]) live[q].forEach((e) => { const s = e._s; let c = 'mon' + (e._u ? ' pic' : '');
    if (plan) c += plan.lit(q, s) ? ' hot' : ' fade'; else if (aim) c += aim.has(q, s) !== undefined ? ' hot' : ' fade';
    else if (!q && free() && V.ask.opts.some((o) => (o.k === 'ability' && o.s === s) || (s === 0 && (o.k === 'attack' || o.k === 'retreat')))) c += ' can'; cls(e, c); });
}

// ------------------------------------------------------------------------------------------ carrying a card out of the hand
/** Sideways scrolls the hand; up (or out of the hand at any angle) picks the card up. */
function dragCard(b) {
  const H = $('#hand'); let sx, sy, lx, lt, vx = 0, id = null, g = null, pan = false, t = [], drop = false, press, spotsAt = [], top = 0, gx = 0, gy = 0, over = null;
  const zone = (x, y) => spotsAt.find((z) => x >= z.x - 4 && x <= z.x + z.w + 4 && y >= z.y - 6 && y <= z.y + z.h + 6), place = (x, y) => { gx = x; gy = y; g.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-70%) scale(1.12)`; };
  const end = (back) => { clearTimeout(press); const k = g; g = null; id = null; pan = false; if (k) { const r = box(b), a = back && !still() ? move(k, { transform: k.style.transform }, { transform: `translate3d(${r.x + r.w / 2}px,${r.y + r.h * 0.7}px,0) translate(-50%,-70%)` }, 200) : null; const off = () => { k.remove(); b.style.opacity = ''; }; if (a) { a.onfinish = off; a.oncancel = off; } else off(); } over?.classList.remove('over'); over = null; $('#table').classList.remove('drop', 'carry'); setTimeout(() => delete b.dataset.held, 60); marks(); };
  const lift = () => {
    const x = b._x; if (busy || aim || plan) return false; const setup = V.turn === 0 && V.ask && V.ask.opts.some((o) => o.k === 'card' && o.c === x.c); if (!free() && !setup) return false;
    if (free() && !x.ok) { toast(x.why || 'That can’t be played now.'); return false; }
    const o = free() ? handOpts(x.c) : []; t = o.filter((y) => ['evolve', 'attach', 'tool'].includes(y.k)); drop = !t.length; top = box(H).y;
    g = b.cloneNode(true); g._c = null; g.className = 'hc ghost' + (b._u ? ' pic' : ''); g.style.width = b.offsetWidth + 'px'; g.style.height = b.offsetHeight + 'px'; document.body.append(g); b.style.opacity = .25; $('#table').classList.add('carry'); sample();
    spotsAt = drop ? [] : live[0].filter((e) => t.some((y) => y.s === e._s)).map((e) => ({ ...box(e), e, s: e._s })); if (drop) $('#table').classList.add('drop'); else for (const q of [0, 1]) live[q].forEach((e) => cls(e, 'mon' + (e._u ? ' pic' : '') + (!q && t.some((y) => y.s === e._s) ? ' hot' : ' fade')));
    return true;
  };
  b.addEventListener('pointerdown', (v) => { if (id !== null || v.button) return; sx = lx = v.clientX; sy = v.clientY; lt = v.timeStamp; vx = 0; id = v.pointerId; if (v.pointerType === 'mouse') { try { b.setPointerCapture(id); } catch { /* a quick flick must not lose the card */ } } cancelAnimationFrame(H.glide); clearTimeout(press); press = setTimeout(() => { if (!g && !pan && id !== null) { id = null; b.dataset.held = '1'; readCard(b._x.c); } }, 430); });
  b.addEventListener('pointermove', (v) => {
    if (id !== v.pointerId) return; const dx = v.clientX - sx, dy = v.clientY - sy;
    if (!g) {
      if (Math.hypot(dx, dy) < 9) return; clearTimeout(press); b.dataset.held = '1'; if (!b.hasPointerCapture(id)) { try { b.setPointerCapture(id); } catch { /* the finger is already gone */ } }
      const out = v.clientY < box(H).y + 6, room = H.scrollWidth > H.clientWidth + 2;
      if (out || (!pan && (!room || -dy > Math.abs(dx)) && dy < -9)) { if (!lift()) { id = null; setTimeout(() => delete b.dataset.held, 60); return; } }
      else if (room && (pan || Math.abs(dx) > 9)) { pan = true; H.scrollLeft -= v.clientX - lx; const d = v.timeStamp - lt; if (d > 0) vx = 0.7 * ((v.clientX - lx) / d) + 0.3 * vx; lx = v.clientX; lt = v.timeStamp; return; } else return;
    }
    place(v.clientX, v.clientY); const z = zone(v.clientX, v.clientY)?.e || null; if (z !== over) { over?.classList.remove('over'); z?.classList.add('over'); over = z; } });
  b.addEventListener('touchmove', (v) => { if (v.cancelable) v.preventDefault(); }, { passive: false }); // the browser must not scroll or fling while a card is carried
  b.addEventListener('pointerup', (v) => {
    if (id !== v.pointerId) { clearTimeout(press); return; }
    if (!g) { if (pan && Math.abs(vx) > 0.15) { let s = vx * 16; const go = () => { H.scrollLeft -= s; s *= 0.94; if (Math.abs(s) > 0.4) H.glide = requestAnimationFrame(go); }; go(); } return end(); }
    const x = b._x, up = v.clientY < top, z = zone(v.clientX, v.clientY), setup = V.turn === 0, o = !up ? null : setup ? { i: V.ask.opts.findIndex((y) => y.k === 'card' && y.c === x.c) } : drop ? handOpts(x.c)[0] : t.find((y) => z && y.s === z.s) || (t.length === 1 && !z ? t[0] : null);
    if (!o) { end(true); if (up) toast('Drop it on a glowing Pokémon.'); return; } dropFrom = still() ? null : { x: gx - b.offsetWidth / 2, y: gy - b.offsetHeight * 0.7, w: b.offsetWidth, h: b.offsetHeight }; end(); act(o.i); });
  b.addEventListener('pointercancel', () => end(true));
  b.addEventListener('contextmenu', (v) => { v.preventDefault(); if (v.pointerType === 'mouse' || v.button === 2) readCard(b._x.c); }); b.addEventListener('click', () => { if (b.dataset.held) { delete b.dataset.held; return; } tapHand(b._x); });
}

// ------------------------------------------------------------------------------------------ spreading damage counters, damage and Energy
// Everything is planned on the table first: tap to add, − to take back, and nothing happens until Confirm.
// Then the plan is handed to the rules in the order they want it.
let plan = null;
const inDiscard = (q, f) => (q ? V.bot : V.me).discard.filter((c) => f(cards[c])).length, basicE = (t) => (c) => c.supertype === 'Energy' && (c.subtypes || []).includes('Basic') && typeOf(c) === t;
const SPREAD = {
  'Phantom Dive': { q: 1, n: () => 6, again: true, each: 1, what: 'counters left for their Bench' }, Trifrost: { q: 1, n: () => Math.min(3, 1 + V.bot.bench.length), dmg: 110, what: 'targets left, 110 damage each' },
  'Aura Jab': { q: 0, n: () => Math.min(3, inDiscard(0, basicE('Fighting'))), again: true, less: true, en: 'Fighting', what: 'Fighting Energy left for your Bench' }, 'Metal Maker': { q: 0, n: (a) => (a.look || []).filter((c) => basicE('Metal')(cards[c])).length, again: true, less: true, en: 'Metal', what: 'Metal Energy left to attach' },
  'Cursed Blast': { q: 1, n: () => 1, each: (a) => (cards[a.src]?.id === 'dusknoir' ? 13 : 5), ability: true }, 'Mortal Shuriken': { q: 1, n: () => 1, each: 6, ability: true }, 'Ghostly Blow': { q: 1, n: () => 1, each: 5 },
  'Mirage Barrage': { q: 1, n: () => Math.min(2, 1 + V.bot.bench.length), dmg: 120, what: 'targets left, 120 damage each' }, 'Strike the Sleeper': { q: 1, n: () => 1, dmg: (s) => 2 * slotOf(1, s).dmg },
  'Cruel Arrow': { q: 1, n: () => 1, dmg: 100 }, 'Jetting Blow': { q: 1, n: () => 1, dmg: 50 }, 'Thunder Raid': { q: 1, n: () => 1, dmg: 210 }, 'Torrential Pump': { q: 1, n: () => 1, dmg: 120 },
};
/** Why damage counters would do nothing there, as far as the cards on the table say. */
function shielded(q, s, ability) {
  const P = q ? V.bot : V.me, m = slotOf(q, s), c = cards[m.c], all = [P.active, ...P.bench].filter(Boolean).map((x) => cards[x.c].id), has = (id) => all.includes(id);
  if ((s > 0 && V.stadium && cards[V.stadium.c].id === 'battle-cage') || (c.abilities || []).some((a) => /Hide .n. Sneak/.test(a.name))) return true; if (ability) return false;
  return m.energy.some((e) => cards[e].id === 'mist-energy' || (cards[e].id === 'rocky-fighting-energy' && typeOf(c) === 'Fighting')) || m.fx.some((f) => f[0] === 'prevent_damage') || (s > 0 && has('rabsca')) || (has('team-rockets-articuno') && !c.evolvesFrom && /^Team Rocket/.test(c.name));
}
const HP = (n) => n * 10;
function planSpread(a, title) {
  const D = SPREAD[a.l], each = typeof D.each === 'function' ? D.each(a) : D.each || 0, before = (a.picked || []).filter((p) => p?.k === (D.q ? 'opp' : 'mine')).length, hurts = (s) => (typeof D.dmg === 'function' ? D.dmg(s) : D.dmg), max = Math.max(1, D.n(a) - before), can = new Set(a.opts.filter((o) => o.k !== 'done').map((o) => o.s)), at = new Map(); let sum = 0;
  const add = (s) => { if (!can.has(s)) return; if (max === 1 && !D.less) { if (at.has(s)) return toast('Tap Confirm to go ahead.'); at.clear(); sum = 0; } if (sum >= max) return toast(`All ${max} are placed. Tap − to take one back.`); if (at.has(s) && !D.again) return toast('It’s already chosen.'); at.set(s, (at.get(s) || 0) + 1); sum++; tick(); draw(); };
  plan = {
    foe: D.q === 1, key: () => sum, lit: (q, s) => q === D.q && can.has(s) && (sum < max || at.has(s) || max === 1),
    look: (q, s) => { const n = q === D.q ? at.get(s) || 0 : 0; if (!n) return null; const no = each && shielded(q, s, D.ability); return { dmg: each && !no ? HP(each * n) : 0, back: true, tag: no ? 'no effect' : each ? `+${HP(each * n)}` : D.dmg ? `${hurts(s)}` : `+${n}` }; },
    say: () => `${max === 1 ? (each ? `Put ${each} damage counters on which Pokémon?` : D.dmg ? (typeof D.dmg === 'function' ? 'Which Pokémon takes the damage?' : `Which Pokémon takes the ${D.dmg} damage?`) : 'Attach it to which Pokémon?') : sum < max ? `<b class="left">${max - sum}</b> ${max - sum === 1 ? D.what.replace(/^(counter|target)s/, '$1') : D.what}` : 'All placed. Confirm?'}<small>${esc(title)}${max > 1 && sum < max ? ': tap to add' : ''}</small>`,
    buttons: () => { const b = btn(D.less && !sum ? 'Skip' : 'Confirm', () => { const l = [...at].sort((x, y) => x[0] - y[0]).flatMap(([s, n]) => Array(n).fill({ k: D.q ? 'opp' : 'mine', s })); go(l); }, 'go'); b.id = 'confirm'; b.disabled = !D.less && sum < max; return [b]; },
    tap: (q, s) => (q === D.q ? add(s) : readMon(q, s)), take: (q, s) => { if (!at.has(s)) return; const n = at.get(s) - 1; if (n) at.set(s, n); else at.delete(s); sum--; draw(); },
  }; draw();
}
/** Moving counters: pick where they come from, then tap where they go. */
function planMove(a, title) {
  const hack = a.l === 'Strange Hacking', from = hack ? 1 : 0, cap = hack ? Infinity : 3, dmgOf = (s) => slotOf(from, s).dmg / 10, was = hack ? [] : a.picked || [], locked = was.length > 0, exact = was.length > 1 ? was[1].n : 0, // the rules skip a step that has only one answer
    can = locked ? [was[0].s] : a.opts.filter((o) => o.k !== 'done').map((o) => o.s); let src = can.length === 1 ? can[0] : null, mv = []; // mv: [from, to, n]
  const out = (s) => mv.filter((m) => m[0] === s).reduce((x, m) => x + m[2], 0), into = (s) => mv.filter((m) => m[1] === s).reduce((x, m) => x + m[2], 0), has = (s) => dmgOf(s) - out(s) + (hack ? into(s) : 0), total = () => mv.reduce((x, m) => x + m[2], 0);
  /** The rules move counters in up to three goes of set sizes. */
  const steps = (list) => { if (!hack) return list; const d = new Map(); const g = (s) => (d.has(s) ? d.get(s) : dmgOf(s)), r = []; for (const [x, y, n0] of list) { let n = n0; while (n > 0) { const c = g(x), k = n === c ? c : [12, 8, 5, 3, 2, 1].find((z) => z <= n && z < c); if (!k) return null; r.push([x, y, k]); d.set(x, c - k); d.set(y, g(y) + k); n -= k; } } return r; };
  const stuck = [V.me, V.bot].some((P) => [P.active, ...P.bench].some((m) => m && cards[m.c].id === 'patrat')), no = (s) => stuck || (!hack && shielded(1, s, true));
  plan = {
    get foe() { return hack || src !== null; }, key: () => src + ':' + mv.join(';'), lit: (q, s) => (src === null ? q === from && can.includes(s) : q === from && s === src ? true : hack ? q === 1 && has(src) > 0 : q === 1 ? true : can.includes(s)),
    look: (q, s) => { const o = q === from ? out(s) : 0, i = q === 1 ? into(s) : 0; if (q === from && s === src && !i) { const x = stuck || (!hack && mv.length && no(mv[0][1])); return { dmg: x ? 0 : -HP(o), tag: !o ? 'from' : x ? 'no effect' : `−${HP(o)}` }; } if (!o && !i) return null; const n = i - o; return { dmg: stuck || (no(s) && i) ? 0 : HP(n), back: i > 0, tag: stuck || (no(s) && i) ? 'no effect' : (n < 0 ? '−' : '+') + HP(Math.abs(n)) }; },
    say: () => (src === null ? `Take damage off which Pokémon?<small>${esc(title)}</small>` : total() && !hack ? `Moving <b class="left">${total()}</b> of up to ${Math.min(cap, dmgOf(src))}<small>${esc(title)}: tap to add</small>` : `Tap ${hack ? 'another of their Pokémon' : 'their Pokémon'} to move one there<small>${esc(title)}${hack ? ', from ' + esc(nm(slotOf(1, src).c)) : ''}</small>`),
    buttons: () => { const r = []; if (hack && src !== null) r.push(btn('Other source', () => { src = null; draw(); }, 'line')); const b = btn(hack && !mv.length ? 'Move none' : 'Confirm', () => { const l = steps(mv).flatMap(([x, y, n]) => (hack ? [{ k: 'opp', s: x }, { k: 'opp', s: y }, { k: 'num', n }] : [{ k: 'mine', s: x }, { k: 'num', n }, { k: 'opp', s: y }])); go(l); }, 'go'); b.id = 'confirm'; b.disabled = !hack && !mv.length; r.push(b); return r; },
    tap: (q, s) => {
      if (src === null || (!hack && q === 0)) { if (q !== from || !can.includes(s)) return readMon(q, s); if (!hack && s !== src) mv = []; if (hack && has(s) < 1) return toast('It has no damage left to move.'); src = s; tick(); return draw(); }
      if (hack && q === 1 && s === src) { src = null; return draw(); } if (q !== 1) return readMon(q, s); if (exact) { mv = [[src, s, exact]]; tick(); return draw(); } if (!hack && mv.length && mv[0][1] !== s) { mv = [[src, s, mv[0][2]]]; tick(); return draw(); } if (has(src) < 1 || total() >= cap) return toast(has(src) < 1 ? 'It has no more damage to move.' : 'Three counters is the most.');
      const next = mv.map((m) => [...m]), m = next.find((x) => x[0] === src && x[1] === s); if (m) m[2]++; else next.push([src, s, 1]);
      if ((steps(next) || Array(9)).length > 3) return toast('That needs more than three moves, the most this table can do for one attack.', 3200); mv = next; tick(); draw(); },
    take: (q, s) => { const i = mv.findLastIndex ? mv.findLastIndex((m) => m[1] === s) : mv.map((m) => m[1]).lastIndexOf(s); if (i < 0) return; const n = mv.map((m) => [...m]); n[i][2] -= exact || 1; const l = n.filter((m) => m[2] > 0); if (!steps(l)) return; mv = l; draw(); },
  }; draw();
}
const tick = () => { try { navigator.vibrate?.(8); } catch { /* no buzz on this phone */ } };
/** Hands a finished plan to the rules, one choice after another, and shows it as one move. */
async function go(list) {
  if (busy || !game) return; busy = true; live[0].concat(live[1]).forEach((e) => { e._plan = plan?.look(e._q, e._s)?.dmg || 0; }); plan = null; const g = game, ev = [];
  try {
    const l0 = V.ask.l; let v = V; for (const w of list) { if (v.who !== 0 || v.ask?.l !== l0) break; const i = v.ask.opts.findIndex((o) => o.k === w.k && o.s === w.s && o.n === w.n); if (i < 0) continue; // the rules already took it: it was the only answer
      ev.push(...(await call({ op: 'step', i })).ev); g.ch.push(i); v = await call({ op: 'view' }); }
    if (v.who === 0 && v.ask?.l === l0 && v.ask.src === V.ask.src && (v !== V || !list.length)) { const i = v.ask.opts.findIndex((o) => o.k === 'done'); if (i >= 0) { ev.push(...(await call({ op: 'step', i })).ev); g.ch.push(i); } }
    keep(); await show(ev, 0); await loop();
  } catch (e) { crash(e); } finally { busy = false; }
}

// ------------------------------------------------------------------------------------------ how smooth it really is on this phone
// Counts frames while a card is carried and while the bot plays, and saves the numbers with the game.
const frames = {}; let watching = false; const carrying = () => $('#table').classList.contains('carry');
function sample() { if (watching) return; watching = true; let l = performance.now(); const f = () => { const n = performance.now(), d = n - l, k = carrying() ? 'drag' : busy && V && V.turn > 0 ? 'moves' : null; l = n; if (!k && !busy) { watching = false; return; } if (k && d < 1500 && !document.hidden) { const r = (frames[k] ||= [0, 0, 0, 0]); r[0]++; if (d > 25) r[1]++; if (d > 50) r[2]++; r[3] = Math.max(r[3], Math.round(d)); } requestAnimationFrame(f); }; requestAnimationFrame(f); }
/** [frames, slower than 25 ms, slower than 50 ms, the worst in ms] for each, with the screen it was measured on. */
const smoothness = () => ({ ...frames, screen: [innerWidth, innerHeight, devicePixelRatio, screen.width, screen.height, +(window.visualViewport?.scale || 1).toFixed(2)], zip: ls.get('pb.zip'), pics: window.Pics?.have.size || 0, worker: !W.page });
