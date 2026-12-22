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
  // The bot's choice: try the likeliest options in the same guessed worlds, drop the worse half, repeat.
  function decide({ base, cfg }) {
    const t0 = now(), h = call({ op: 'think', base, top: cfg.top, minp: cfg.minp, turns: cfg.turns });
    if (!h.prior || h.live.length < 2 || !cfg.sims) return { i: h.live[0], tries: 0, est: h.v, ms: now() - t0 };
    let live = h.live.map((i, j) => ({ i, lp: Math.log(h.prior[j]), s: 0, n: 0 })), k = 0, tries = 0, late = false;
    const rounds = Math.ceil(Math.log2(live.length));
    for (let r = 0; r < rounds && !late; r++) {
      let left = Math.max(2, Math.floor(cfg.sims / rounds / live.length));
      while (left > 0) {
        const n = Math.min(left, 16), v = call({ op: 'run', live: live.map((l) => l.i), k, n }).s;
        k += n; left -= n; tries += n * live.length;
        live.forEach((l, j) => { l.s += v[j]; l.n += n; });
        if (now() - t0 > cfg.cap) { late = true; break; } // a slow phone answers with what it has
      }
      const f = (l) => l.s / l.n + cfg.tau * l.lp;
      live.sort((a, b) => f(b) - f(a));
      live = live.slice(0, r + 1 === rounds ? 1 : Math.ceil(live.length / 2));
    }
    return { i: live[0].i, tries, est: live[0].s / live[0].n, ms: now() - t0 };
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
      case 'replay': { d.list.forEach((i, n) => { try { call({ op: 'step', i }); } catch (e) { throw new Error('replay stopped at ' + n + ': ' + e.message); } }); return call({ op: 'view' }); }
    }
    throw new Error('unknown message');
  }
  const answer = async (d) => { lastPanic = ''; try { return { id: d.id, r: await handle(d) }; } catch (e) { return { id: d.id, err: lastPanic || String(e.message || e) }; } };
  if (typeof document === 'undefined') { let q = Promise.resolve(); self.onmessage = (e) => { q = q.then(async () => self.postMessage(await answer(e.data))); }; }
  else self.PBInPage = answer; // only if this browser refuses background workers
})();
