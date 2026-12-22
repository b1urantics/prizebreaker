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
  // The bot's choice. From 1.2 on, close to the end it first searches the rest of its turn for a win (cfg.win). Then as always:
  // try the likeliest options in the same guessed worlds, drop the worse half, repeat.
  function decide({ base, cfg }) {
    const t0 = now(); let w = null, tries = 0;
    if (cfg.win) { w = call({ op: 'win', base, win: cfg.win, ws: 20 }); if (w.i >= 0) for (tries = 20; tries < cfg.ws && now() - t0 < cfg.cap * 0.6; tries += 20) w = call({ op: 'win', base, win: cfg.win, ws: 20, more: 1 }); base = w.base; }
    const won = () => ({ i: w.i, tries, est: 2 * w.p - 1, ms: now() - t0, win: 1 });
    if (w && w.p >= 0.85) return won();
    const h = call({ op: 'think', base, top: cfg.top, minp: cfg.minp, turns: cfg.turns, pz: cfg.pz || 0, spd: cfg.spd || 0 }), beats = (v) => w && w.p > 0.05 && w.p > 0.5 * (1 + v);
    if (!h.prior || h.live.length < 2 || !cfg.sims) return beats(0) ? won() : { i: h.live[0], tries, est: h.v, ms: now() - t0 };
    let live = h.live.map((i, j) => ({ i, lp: Math.log(h.prior[j]), s: 0, n: 0 })), k = 0, late = false;
    const rounds = Math.ceil(Math.log2(live.length));
    for (let r = 0; r < rounds && !late; r++) {
      let left = Math.max(2, Math.floor(cfg.sims / rounds / live.length));
      while (left > 0) {
        const n = Math.min(left, 16), v = call({ op: 'run', live: live.map((l) => l.i), k, n }).s;
        k += n; left -= n; tries += n * live.length;
        live.forEach((l, j) => { l.s += v[j]; l.n += n; });
        if (now() - t0 > cfg.cap) { late = true; break; } // a slow phone answers with what it has
      }
      const q = Math.max(-1, Math.min(1, live.reduce((a, l) => a + l.s / l.n, 0) / live.length)), tau = cfg.tau * Math.max(0, 1 - (cfg.flat || 0) * q * q); // nearly decided: go by the results, not by habit
      const f = (l) => l.s / l.n + tau * l.lp;
      live.sort((a, b) => f(b) - f(a));
      live = live.slice(0, r + 1 === rounds ? 1 : Math.ceil(live.length / 2));
    }
    const v = live[0].s / live[0].n; if (beats(v)) return won();
    return { i: live[0].i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0 };
  }
  // Choosing several cards at once. The rules take them one by one, so this tries the picks out, notes what could be chosen next,
  // and puts everything back by playing the game again from its start. The page sends the picks for real only when the person taps Done.
  const keyOf = (o) => (o.k === 'done' ? 'done' : [o.c, o.z, o.q ?? '', o.s ?? ''].join(':')), real = (a) => a.opts.filter((o) => o.k !== 'done'), deck = (a) => !!(a.search || a.look);
  function peek({ g, wants, full, pair }) {
    const back = () => { call({ op: 'deal', h: g.h, b: g.b, seed: g.seed }); call({ op: 'first', v: g.first }); g.ch.forEach((i) => call({ op: 'step', i })); };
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
  async function handle(d) {
    switch (d.op) {
      case 'boot': {
        const env = { oops: (p, n) => { lastPanic = td.decode(new Uint8Array(x.memory.buffer, p, n).slice()); } };
        x = (await WebAssembly.instantiate(d.wasm, { env })).instance.exports;
        const c = new Uint8Array(d.cards); x.init(put(c), c.length); return true;
      }
      case 'net': { if (!d.buf) { x.net(d.which, x.take(0), 0); return true; } const b = new Uint8Array(d.buf); x.net(d.which, put(b), b.length); return true; }
      case 'call': return call(d.m);
      case 'decide': return decide(d);
      case 'peek': return peek(d);
      case 'replay': { d.list.forEach((i, n) => { try { call({ op: 'step', i }); } catch (e) { throw new Error('replay stopped at ' + n + ': ' + e.message); } }); return call({ op: 'view' }); }
    }
    throw new Error('unknown message');
  }
  const answer = async (d) => { lastPanic = ''; try { return { id: d.id, r: await handle(d) }; } catch (e) { return { id: d.id, err: lastPanic || String(e.message || e) }; } };
  if (typeof document === 'undefined') { let q = Promise.resolve(); self.onmessage = (e) => { q = q.then(async () => self.postMessage(await answer(e.data))); }; }
  else self.PBInPage = answer; // only if this browser refuses background workers
})();
