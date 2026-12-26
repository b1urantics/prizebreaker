// Runs the rules and the bot away from the page, so the table stays smooth while the bot thinks.
// The person's hidden cards never leave here except as their own view; the bot's hidden cards never leave here at all.
(() => {
  let x = null, lastPanic = '';
  const td = new TextDecoder(), te = new TextEncoder();
  const put = (b) => { const p = x.take(b.length); new Uint8Array(x.memory.buffer, p, b.length).set(b); return p; };
  const call = (m) => {
    const b = te.encode(JSON.stringify(m)), p = x.call(put(b), b.length);
    const r = JSON.parse(td.decode(new Uint8Array(x.memory.buffer, p, x.len()).slice()));
    if (r.err) throw new Error(r.err);
    return r;
  };
  const now = () => performance.now();
  /** Tries for every option of `live` in the guessed worlds k0 to k0+n, in pieces of about 8. Every try depends only on its own number, so it doesn't matter who plays it out, or when. */
  const pieces = (live, k0, n) => { const W = Math.max(1, Math.floor(8 / live.length)), a = []; for (let k = k0; k < k0 + n; k += W) for (let o = 0; o < live.length; o += 8) a.push({ k, o, n: Math.min(W, k0 + n - k), live: live.slice(o, o + 8), s: null }); return a; };
  /** How many worlds every option got, and the sums over those: up to the first piece that is missing. */
  /** From 2.0 on, a race: every single result counts, not the sums. Option by option, the worlds in order. */
  const single = (a, L, k0, n) => { const v = Array.from({ length: L }, () => Array(n)); for (const p of a) p.s.forEach((x, i) => { v[p.o + (i % p.live.length)][p.k - k0 + Math.floor(i / p.live.length)] = x; }); return v; };
  const gather = (a, L, k0) => { let m = 0; for (let i = 0; i < a.length; i++) { if (!a[i].s) break; if (i + 1 === a.length || a[i + 1].k !== a[i].k) m = a[i].k + a[i].n - k0; } const s = Array(L).fill(0); for (const p of a) if (p.k + p.n - k0 <= m) p.s.forEach((x, j) => { s[p.o + j] += x; }); return { n: m, s }; };
  // The bot's choice. From 1.2 on, close to the end it first searches the rest of its turn for a win (cfg.win). Then as always:
  // try the likeliest options in the same guessed worlds, drop the worse half, repeat. There is no time limit: it always finishes all its tries.
  // From 2.0 on (cfg.race): all legal options start in the same guessed worlds, one that falls clearly behind is dropped, and the rest go on, up to cfg.race worlds each.
  // `beat` tells the page how far it is, so a long think neither looks nor counts as stuck.
  async function decide({ base, cfg }, beat) {
    const t0 = now(), seed = base; let w = null, tries = 0, w0 = 0;
    if (cfg.win) { w = call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20 }); if (w.i >= 0) for (w0 = 0.3, tries = 20; tries < cfg.ws; tries += 20) { w = call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20, more: 1 }); await beat(w0 * tries / cfg.ws); } base = w.base; }
    const won = () => ({ i: w.i, tries, est: 2 * w.p - 1, ms: now() - t0, win: 1 });
    if (w && w.p >= 0.85) return won();
    const h = call(cfg.race ? { ...cfg, op: 'think', base: seed, skip: w && w.i >= 0 ? cfg.ws : 0 } : { op: 'think', base, top: cfg.top, minp: cfg.minp, turns: cfg.turns, pz: cfg.pz || 0, spd: cfg.spd || 0, own: cfg.own || 0, bk: cfg.bk || 0, lf: cfg.lf || 0 }), beats = (v) => w && w.p > 0.05 && w.p > 0.5 * (1 + v);
    if (!h.prior || h.live.length < 2 || !cfg.sims) return beats(0) ? won() : { i: h.live[0], tries, est: h.v, ms: now() - t0 };
    if (cfg.race) {
      let live = h.live.map((i, j) => ({ i, p: h.prior[j], v: [] })), best = live[0], v = h.v;
      for (let k = 0; k < cfg.race && live.length > 1;) {
        const n = Math.min(k ? Math.max(k >> 1, 4) : cfg.w0, cfg.race - k), list = pieces(live.map((l) => l.i), k, n); let did = 0;
        for (const p of list) { p.s = call({ op: 'run', live: p.live, k: p.k, n: p.n }).s; await beat(w0 + (1 - w0) * (k + (n * ++did) / list.length) / cfg.race); }
        single(list, live.length, k, n).forEach((x, j) => live[j].v.push(...x)); k += n; tries += n * live.length;
        const c = call({ ...cfg, op: 'cut', prior: live.map((l) => l.p), v: live.map((l) => l.v) }); best = live[c.best]; v = c.v; live = c.keep.map((j) => live[j]);
      }
      if (beats(v)) return won(); return { i: best.i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0 };
    }
    let live = h.live.map((i, j) => ({ i, lp: Math.log(Math.max(h.prior[j], 1e-30)), s: 0, n: 0 })), k = 0;
    const rounds = Math.ceil(Math.log2(live.length)), at = (r, x) => beat(w0 + (1 - w0) * (r + x) / rounds);
    for (let r = 0; r < rounds; r++) {
      const all = Math.max(2, Math.floor(cfg.sims / rounds / live.length)); let left = all;
      if (cfg.crew) { // in the same pieces as with helpers (crew.js), so the sums come out the same to the last digit
        const c = pieces(live.map((l) => l.i), k, left); for (const p of c) { p.s = call({ op: 'run', live: p.live, k: p.k, n: p.n }).s; await at(r, (p.k - k) / left); }
        const got = gather(c, live.length, k); live.forEach((l, j) => { l.s += got.s[j]; l.n += got.n; }); tries += got.n * live.length; k += left; left = 0; }
      while (left > 0) {
        const n = Math.min(left, 16), v = call({ op: 'run', live: live.map((l) => l.i), k, n }).s;
        k += n; left -= n; tries += n * live.length;
        live.forEach((l, j) => { l.s += v[j]; l.n += n; });
        await at(r, 1 - left / all);
      }
      const q = Math.max(-1, Math.min(1, live.reduce((a, l) => a + l.s / l.n, 0) / live.length)), tau = cfg.tau * Math.max(0, 1 - (cfg.flat || 0) * q * q); // nearly decided: go by the results, not by habit
      const f = (l) => l.s / l.n + tau * l.lp;
      live.sort((a, b) => f(b) - f(a));
      live = live.slice(0, r + 1 === rounds ? 1 : Math.ceil(live.length / 2));
    }
    const v = live[0].s / live[0].n; if (beats(v)) return won();
    return { i: live[0].i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0 };
  }
  // ---- helping another worker think (crew.js): this one keeps its own copy of the game and plays out the tries it is given ----
  let mine = null, mineJob = 0;
  function attempt(d) {
    let h = null; if (d.job !== mineJob) { if (d.game) follow(d.game); h = call({ op: 'think', ...d.think }); mineJob = d.job; }
    return d.live ? call({ op: 'run', live: d.live, k: d.k, n: d.n }).s : h;
  }
  /** Brings this copy to the same point as the page's game, playing on from where it was when it can. */
  function follow(g) {
    const same = mine && mine.h === g.h && mine.b === g.b && mine.seed === g.seed && mine.first === g.first && mine.know === g.know && mine.ch.length <= g.ch.length && mine.ch.every((c, i) => c === g.ch[i]);
    if (!same) { mine = null; call({ op: 'deal', h: g.h, b: g.b, seed: g.seed, know: g.know }); call({ op: 'first', v: g.first }); mine = { h: g.h, b: g.b, seed: g.seed, first: g.first, know: g.know, ch: [] }; }
    for (let i = mine.ch.length; i < g.ch.length; i++) { call({ op: 'step', i: g.ch[i] }); mine.ch.push(g.ch[i]); }
  }
  // Choosing several cards at once. The rules take them one by one, so this tries the picks out, notes what could be chosen next,
  // and puts everything back by playing the game again from its start. The page sends the picks for real only when the person taps Done.
  const keyOf = (o) => (o.k === 'done' ? 'done' : [o.c, o.z, o.q ?? '', o.s ?? ''].join(':')), real = (a) => a.opts.filter((o) => o.k !== 'done'), deck = (a) => !!(a.search || a.look);
  function peek({ g, wants, full, pair }) {
    const back = () => { call({ op: 'deal', h: g.h, b: g.b, seed: g.seed, know: g.know }); call({ op: 'first', v: g.first }); g.ch.forEach((i) => call({ op: 'step', i })); };
    const next = () => { const v = call({ op: 'view' }); return v.over === null && v.who === 0 ? v.ask : null; }, a0 = next(), zone = (a) => real(a)[0] && real(a)[0].z + (real(a)[0].q || 0);
    // still the same choice: the same effect, from the same place. A single possible answer is taken by the rules themselves, so the count can jump.
    const same = (b) => b && b.l === a0.l && b.np > a0.np && !(pair && b.np >= 2) && deck(b) === deck(a0) && real(b).every((o) => o.k === 'card') && (!zone(b) || !zone(a0) || zone(b) === zone(a0)) ? b : null;
    const pick = (i) => { call({ op: 'step', i }); return next(); }, none = (a) => a.opts.findIndex((o) => o.k === 'done'), out = { roles: null, max: 1, exact: true, kept: [], next: a0 };
    if (full) {
      if (none(a0) >= 0) { const r = [a0]; let b = same(pick(none(a0))); while (b && r.length < 9) { r.push(b); b = none(b) < 0 ? null : same(pick(none(b))); } back(); if (r.length > 1) return { ...out, roles: r, max: r.length }; }
      let n = 0, b = a0; while (b && real(b).length && n < 60) { if (none(b) >= 0) out.exact = false; const x = pick(b.opts.findIndex((o) => o.k !== 'done')); n = x && x.l === a0.l && x.np > a0.np ? x.np - a0.np : n + 1; if (pair && n > 2) n = 2; b = same(x); } out.max = Math.max(1, n); back();
    }
    if (wants.length) { let b = a0; for (const w of wants) { if (b && b.np > a0.np + out.kept.length) { out.kept.push(w); continue; } const j = b ? b.opts.findIndex((o) => keyOf(o) === w) : -1; if (j < 0) break; out.kept.push(w); b = same(pick(j)); } out.next = b; back(); }
    return out;
  }
  const inPage = typeof document !== 'undefined';
  /** Says how far a choice is, about six times a second. On the page itself it also lets the page breathe, and stops for good once the person has left. */
  const beatOf = (id) => { let l = now(); return (f) => { if (now() - l < (inPage ? 40 : 150)) return; if (!inPage) { l = now(); self.postMessage({ id, at: f }); return; } self.thinking?.(f); return new Promise((ok) => setTimeout(() => { l = now(); if (self.PBInPage === inTurn) ok(); }, 0)); }; };
  async function handle(d) {
    switch (d.op) {
      case 'boot': {
        const env = { oops: (p, n) => { lastPanic = td.decode(new Uint8Array(x.memory.buffer, p, n).slice()); } };
        x = (await WebAssembly.instantiate(d.wasm, { env })).instance.exports;
        const c = new Uint8Array(d.cards); x.init(put(c), c.length); return true;
      }
      case 'net': { if (!d.buf) { x.net(d.which, x.take(0), 0); return true; } const b = new Uint8Array(d.buf); x.net(d.which, put(b), b.length); return true; }
      case 'fix': { const b = new Uint8Array(d.buf); x.fix(put(b), b.length); return true; }
      case 'theirs': { const at = [te.encode(d.deck), new Uint8Array(d.buf), new Uint8Array(d.vs || 0), ...(x.theirs2 ? [new Uint8Array(d.fix || 0)] : [])].flatMap((y) => [put(y), y.length]); (x.theirs2 || x.theirs)(...at); return true; }
      case 'vs': { const at = [te.encode(d.deck), new Uint8Array(d.buf)].flatMap((y) => [put(y), y.length]); x.vs(...at); return true; }
      case 'call': return call(d.m);
      case 'decide': return decide(d, beatOf(d.id));
      case 'peek': return peek(d);
      case 'try': return attempt(d);
      case 'replay': { d.list.forEach((i, n) => { try { call({ op: 'step', i }); } catch (e) { throw new Error('replay stopped at ' + n + ': ' + e.message); } }); return call({ op: 'view' }); }
    }
    throw new Error('unknown message');
  }
  const answer = async (d) => { lastPanic = ''; try { return { id: d.id, r: await handle(d) }; } catch (e) { return { id: d.id, err: lastPanic || String(e.message || e) }; } };
  let q = Promise.resolve(); const inTurn = (d) => (q = q.then(() => answer(d)));
  if (!inPage) self.onmessage = (e) => { inTurn(e.data).then((a) => self.postMessage(a)); };
  else self.PBInPage = inTurn; // only if this browser refuses background workers
})();
