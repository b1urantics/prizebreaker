// Helpers: up to 3 more workers that play out tries for the same choice. The page hands out the work, because Safari passes messages between
// workers slowly. The bot picks the same with or without them, only sooner. Only for versions with "crew" in their think, and only while it is quicker here.
const Crew = (() => {
  let team = [], url = null, job = 0, seen = [], use = null, stopAt = 0, kit = null; const now = () => performance.now();
  const say = (h, d) => new Promise((ok, no) => { h.open.set(++h.n, [ok, no]); h.w.postMessage({ ...d, id: h.n }); });
  function drop(h) { team = team.filter((x) => x !== h); h.dead = true; h.w.terminate(); h.open.forEach((p) => p[1](new Error('helper'))); h.open.clear(); }
  const end = () => { [...team].forEach(drop); url = null; use = null; seen = []; };
  /** Starts them with a version's rules and general player. Any trouble and the bot goes on without. */
  async function hire(...a) {
    const [src, wasm, cards, base] = kit = a; end(); if (W.page) return; const many = Math.min(3, (navigator.hardwareConcurrency || 1) - 1); url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); const mine = url;
    try { for (let i = 0; i < many; i++) try {
      const h = { w: new Worker(url), n: 0, open: new Map(), dead: false }; h.w.onmessage = (e) => { const p = h.open.get(e.data.id); h.open.delete(e.data.id); if (p) (e.data.err ? p[1](new Error(e.data.err)) : p[0](e.data.r)); }; h.w.onerror = () => drop(h);
      const ready = (async () => { await say(h, { op: 'boot', wasm: wasm.slice(0), cards: cards.slice(0) }); await say(h, { op: 'net', which: 0, buf: base.slice(0) }); return true; })(); ready.catch(() => {});
      if (!(await Promise.race([ready, wait(6000)])) || mine !== url) { drop(h); return; } team.push(h);
    } catch { return; } } finally { if (!team.length && mine === url) kit = null; } // none will start here: don't try before every game
  }
  /** Between games: gets back helpers that were lost, unless this device was quicker without. True if there are new ones. */
  const again = async () => { if (!kit || team.length || use === false || W.page) return false; await hire(...kit); return team.length > 0; };
  const net = (buf) => Promise.all(team.map((h) => Promise.race([say(h, { op: 'net', which: 1, buf: buf ? buf.slice(0) : null }), wait(4000).then(() => { throw 0; })]).catch(() => { if (!h.dead) drop(h); })));
  const theirs = (deck, buf) => Promise.all(team.map((h) => Promise.race([say(h, { op: 'theirs', deck, buf: buf.slice(0) }), wait(4000).then(() => { throw 0; })]).catch(() => { if (!h.dead) drop(h); })));
  // the same pieces and sums as in worker.js
  const pieces = (live, k0, n) => { const w = Math.max(1, Math.floor(8 / live.length)), a = []; for (let k = k0; k < k0 + n; k += w) for (let o = 0; o < live.length; o += 8) a.push({ k, o, n: Math.min(w, k0 + n - k), live: live.slice(o, o + 8), s: null }); return a; };
  const gather = (a, L, k0) => { let m = 0; for (let i = 0; i < a.length; i++) { if (!a[i].s) break; if (i + 1 === a.length || a[i + 1].k !== a[i].k) m = a[i].k + a[i].n - k0; } const s = Array(L).fill(0); for (const p of a) if (p.k + p.n - k0 <= m) p.s.forEach((x, j) => { s[p.o + j] += x; }); return { n: m, s }; };
  const main = (d) => ask(d);
  /** One round, shared out. The bot's own worker joins when it is free; a piece a helper doesn't bring back is played out by it. */
  function round(live, k0, n, ctx) {
    const list = pieces(live, k0, n), id = job; let next = 0; const waiting = new Set();
    const ask1 = (h, p) => { const d = { op: 'try', job: id, live: p.live, k: p.k, n: p.n, think: ctx.think }; return h ? say(h, h.job === id ? d : ((h.job = id), { ...d, game: ctx.game })) : main(d); };
    const lane = async (h) => { while (next < list.length && now() < stopAt && !h?.dead) { const p = list[next++]; p.h = h; waiting.add(p); try { p.s = await ask1(h, p); waiting.delete(p); if (h) h.ok = true; } catch (e) { if (!h) throw e; p.lost = true; if (!h.dead) drop(h); return; } } };
    const hs = team.flatMap((h) => [lane(h), lane(h)]);
    return async () => { // called once the bot's own worker is free
      await Promise.all([lane(null), lane(null)]); const all = Promise.all(hs); let done = false; all.then(() => { done = true; });
      while (!done && now() < stopAt) { await Promise.race([all, wait(60)]); if (done) break; for (const p of [...waiting]) if (!p.s && p.h && !p.h.dead && (p.polls = (p.polls || 0) + 1) > (p.h.ok ? 12 : 20)) drop(p.h); } // stuck or gone: its pieces are done below
      for (const p of list) if (p.lost && !p.s && now() < stopAt) p.s = await ask1(null, p);
      return gather(list, live.length, k0);
    };
  }
  /** The bot's choice, step by step as `decide` in worker.js makes it. */
  async function together(base, cfg, game) {
    const t0 = now(); stopAt = t0 + cfg.cap; let w = null, tries = 0; const setup = (seed) => ({ base: seed, top: cfg.top, minp: cfg.minp, turns: cfg.turns, pz: cfg.pz || 0, spd: cfg.spd || 0, own: cfg.own || 0, bk: cfg.bk || 0 });
    const each = (h) => { const rounds = Math.ceil(Math.log2(h.live.length)); return { rounds, n: Math.max(2, Math.floor(cfg.sims / rounds / h.live.length)) }; };
    let h = null, first = null, think = null; job++;
    if (cfg.win) {
      w = await call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20, all: cfg.ws });
      if (w.i >= 0) { const lead = team[0]; think = setup(w.then); lead.job = job; const ready = say(lead, { op: 'try', job, think, game }).then((r) => { h = r; if (h.prior && h.live.length > 1 && cfg.sims) first = round(h.live, 0, each(h).n, { think, game }); }).catch(() => { h = null; });
        for (tries = 20; tries < cfg.ws && now() - t0 < cfg.cap * 0.6; tries += 20) w = await call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20, more: 1 }); await Promise.race([ready, wait(lead.ok ? 900 : 1500).then(() => wait(30)).then(() => { if (!h && !lead.dead) drop(lead); })]); }
      base = w.base; }
    const won = () => { job++; return { i: w.i, tries, est: 2 * w.p - 1, ms: now() - t0, win: 1 }; }, beats = (v) => w && w.p > 0.05 && w.p > 0.5 * (1 + v);
    if (w && w.p >= 0.85) return won();
    if (!first || think.base !== base) { job++; first = null; think = setup(base); h = await main({ op: 'try', job, think }); }
    if (!h.prior || h.live.length < 2 || !cfg.sims) return beats(0) ? won() : { i: h.live[0], tries, est: h.v, ms: now() - t0 };
    let live = h.live.map((i, j) => ({ i, lp: Math.log(Math.max(h.prior[j], 1e-30)), s: 0, n: 0 })), k = 0, late = false; const { rounds } = each(h);
    for (let r = 0; r < rounds && !late; r++) {
      const n = Math.max(2, Math.floor(cfg.sims / rounds / live.length)), got = await (first || round(live.map((l) => l.i), k, n, { think, game }))(); first = null; k += n; tries += got.n * live.length; late = got.n < n;
      live.forEach((l, j) => { l.s += got.s[j]; l.n += got.n; }); if (!live[0].n) break;
      const q = Math.max(-1, Math.min(1, live.reduce((a, l) => a + l.s / l.n, 0) / live.length)), tau = cfg.tau * Math.max(0, 1 - (cfg.flat || 0) * q * q), f = (l) => l.s / l.n + tau * l.lp;
      live.sort((a, b) => f(b) - f(a)); live = live.slice(0, r + 1 === rounds ? 1 : Math.ceil(live.length / 2));
    }
    if (!live[0].n) return { i: live[0].i, tries, est: h.v, ms: now() - t0, late }; const v = live[0].s / live[0].n; if (beats(v)) return won();
    return { i: live[0].i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0, late };
  }
  /** Asks for the bot's choice. After a warm-up it is timed both ways, and the quicker way stays. */
  async function decide(d) {
    if (!d.cfg.crew || !team.length || use === false) return ask({ op: 'decide', ...d });
    const solo = use === null && seen.length > 20 && seen.length % 2 > 0; let a; try { a = solo ? await ask({ op: 'decide', ...d }) : await together(d.base, d.cfg, d.game); } catch (e) { end(); use = false; return ask({ op: 'decide', ...d }); }
    if (use === null && a.tries >= 100) { seen.push([solo, a.ms / a.tries]); if (seen.length >= 31) { const m = (s) => { const l = seen.slice(20).filter((x) => x[0] === s).map((x) => x[1]).sort((x, y) => x - y); return l[l.length >> 1]; }; use = m(false) < m(true); if (!use) [...team].forEach(drop); } }
    return a;
  }
  return { hire, again, net, theirs, decide, end, get team() { return team; }, get use() { return use; }, set use(v) { use = v; } };
})();
