// Helpers: up to 3 more workers that play out tries for the same choice. The page hands out the work, because Safari passes messages between
// workers slowly. The bot picks the same with or without them, only sooner. Only for versions with "crew" in their think, and only while it is quicker here.
const Crew = (() => {
  let team = [], url = null, job = 0, seen = [], use = null, kit = null; const now = () => performance.now();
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
  /** Something every helper needs too: another player, or a matchup's changes. A helper that can't take it is let go. */
  const give = (d) => Promise.all(team.map((h) => Promise.race([say(h, { ...d, buf: d.buf.slice(0) }), wait(4000).then(() => { throw 0; })]).catch(() => { if (!h.dead) drop(h); })));
  // the same pieces and sums as in worker.js
  const pieces = (live, k0, n) => { const w = Math.max(1, Math.floor(8 / live.length)), a = []; for (let k = k0; k < k0 + n; k += w) for (let o = 0; o < live.length; o += 8) a.push({ k, o, n: Math.min(w, k0 + n - k), live: live.slice(o, o + 8), s: null }); return a; };
  /** From 2.0 on, a race: every single result counts, not the sums. Option by option, the worlds in order. */
  const single = (a, L, k0, n) => { const v = Array.from({ length: L }, () => Array(n)); for (const p of a) p.s.forEach((x, i) => { v[p.o + (i % p.live.length)][p.k - k0 + Math.floor(i / p.live.length)] = x; }); return v; };
  const gather = (a, L, k0) => { let m = 0; for (let i = 0; i < a.length; i++) { if (!a[i].s) break; if (i + 1 === a.length || a[i + 1].k !== a[i].k) m = a[i].k + a[i].n - k0; } const s = Array(L).fill(0); for (const p of a) if (p.k + p.n - k0 <= m) p.s.forEach((x, j) => { s[p.o + j] += x; }); return { n: m, s }; };
  /** One round, shared out. The bot's own worker joins when it is free; a piece a helper doesn't bring back is played out by it. */
  function round(live, k0, n, ctx, race) {
    const list = pieces(live, k0, n), id = job, { main } = ctx; let next = 0, did = 0; const got = (p, s) => { if (!p.s) { p.s = s; ctx.at(++did / list.length); } };
    const ask1 = (h, p) => { const d = { op: 'try', job: id, live: p.live, k: p.k, n: p.n, think: ctx.think }; return h ? say(h, h.job === id ? d : ((h.job = id), { ...d, game: ctx.game })) : main(d); };
    const lane = async (h) => { while (next < list.length && !h?.dead) { const p = list[next++]; p.h = h; try { got(p, await ask1(h, p)); if (h) h.miss = 0; } catch (e) { if (!h) throw e; if (!h.dead) drop(h); return; } } };
    const hs = team.flatMap((h) => [lane(h), lane(h)]);
    return async () => { // called once the bot's own worker is free
      await Promise.all([lane(null), lane(null)]); await Promise.race([Promise.all(hs), wait(60)]);
      // what a helper hasn't brought back by now is played out here too, and whichever comes first counts: they are the same. One that is silent three times running is let go.
      for (const p of list) if (!p.s) { const s = await ask1(null, p); if (!p.s) { got(p, s); if (!p.h.dead && (p.h.miss = (p.h.miss || 0) + 1) > 2) drop(p.h); } }
      return race ? single(list, live.length, k0, n) : gather(list, live.length, k0);
    };
  }
  /** The bot's choice, step by step as `decide` in worker.js makes it. No time limit here either. */
  async function together(base, cfg, game) {
    const w9 = W.w, main = (d) => (W.w === w9 ? ask(d) : new Promise(() => {})); // the person left, or the bot's worker was replaced: this choice is over
    const call = (m) => main({ op: 'call', m }), t0 = now(), seed0 = base, race = cfg.race || 0; let w = null, tries = 0, w0 = 0, r = 0, rs = 1; const at = (x) => { if (W.w === w9) thinking(w0 + (1 - w0) * (r + x) / rs); }, ctx = () => ({ think, game, main, at }); const setup = (seed, skip) => race ? { ...cfg, base: seed0, skip } : ({ base: seed, top: cfg.top, minp: cfg.minp, turns: cfg.turns, pz: cfg.pz || 0, spd: cfg.spd || 0, own: cfg.own || 0, bk: cfg.bk || 0, lf: cfg.lf || 0 });
    const each = (h) => { if (race) return { rounds: 1, n: Math.min(cfg.w0, race) }; const rounds = Math.ceil(Math.log2(h.live.length)); return { rounds, n: Math.max(2, Math.floor(cfg.sims / rounds / h.live.length)) }; };
    let h = null, first = null, think = null; job++;
    if (cfg.win) {
      w = await call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20, all: cfg.ws });
      if (w.i >= 0) { const lead = team[0]; think = setup(w.then, cfg.ws); lead.job = job; const ready = say(lead, { op: 'try', job, think, game }).then((a) => { if (h) return; h = a; if (h.prior && h.live.length > 1 && cfg.sims) { rs = each(h).rounds; first = round(h.live, 0, each(h).n, { ...ctx(), at: () => {} }, race); } }).catch(() => {});
        for (w0 = 0.3, tries = 20; tries < cfg.ws; tries += 20) { w = await call({ op: 'win', base, win: cfg.win, own: cfg.own || 0, ws: 20, more: 1 }); if (W.w === w9) thinking(w0 * tries / cfg.ws); }
        if (!h && (race || think.base === w.base)) { await Promise.race([ready, wait(60)]); if (!h) { const a = await main({ op: 'try', job, think }); h ||= a; } } }
      base = w.base; }
    const won = () => { job++; return { i: w.i, tries, est: 2 * w.p - 1, ms: now() - t0, win: 1 }; }, beats = (v) => w && w.p > 0.05 && w.p > 0.5 * (1 + v);
    if (w && w.p >= 0.85) return won();
    if (!h || (!race && think.base !== base)) { job++; first = null; think = setup(base, w && w.i >= 0 ? cfg.ws : 0); h = await main({ op: 'try', job, think }); }
    if (!h.prior || h.live.length < 2 || !cfg.sims) return beats(0) ? won() : { i: h.live[0], tries, est: h.v, ms: now() - t0 };
    if (race) { // as in worker.js
      let live = h.live.map((i, j) => ({ i, p: h.prior[j], v: [] })), best = live[0], v = h.v; r = 0;
      for (let k = 0; k < race && live.length > 1;) {
        const n = Math.min(k ? Math.max(k >> 1, 4) : cfg.w0, race - k); r = k / n; rs = race / n; // how far: worlds done, out of all there could be
        const got = await (first || round(live.map((l) => l.i), k, n, ctx(), race))(); first = null;
        got.forEach((x, j) => live[j].v.push(...x)); k += n; tries += n * live.length;
        const c = await call({ ...cfg, op: 'cut', prior: live.map((l) => l.p), v: live.map((l) => l.v) }); best = live[c.best]; v = c.v; live = c.keep.map((j) => live[j]);
      }
      if (beats(v)) return won(); return { i: best.i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0 };
    }
    let live = h.live.map((i, j) => ({ i, lp: Math.log(Math.max(h.prior[j], 1e-30)), s: 0, n: 0 })), k = 0; const { rounds } = each(h); rs = rounds;
    for (; r < rounds; r++) {
      const n = Math.max(2, Math.floor(cfg.sims / rounds / live.length)), got = await (first || round(live.map((l) => l.i), k, n, ctx()))(); first = null; k += n; tries += got.n * live.length;
      live.forEach((l, j) => { l.s += got.s[j]; l.n += got.n; });
      const q = Math.max(-1, Math.min(1, live.reduce((a, l) => a + l.s / l.n, 0) / live.length)), tau = cfg.tau * Math.max(0, 1 - (cfg.flat || 0) * q * q), f = (l) => l.s / l.n + tau * l.lp;
      live.sort((a, b) => f(b) - f(a)); live = live.slice(0, r + 1 === rounds ? 1 : Math.ceil(live.length / 2));
    }
    const v = live[0].s / live[0].n; if (beats(v)) return won();
    return { i: live[0].i, tries, est: Math.max(-1, Math.min(1, v)), ms: now() - t0 };
  }
  /** Asks for the bot's choice. After a warm-up it is timed both ways, and the quicker way stays. */
  async function decide(d) {
    if (!d.cfg.crew || !team.length || use === false) return ask({ op: 'decide', ...d });
    const solo = use === null && seen.length > 20 && seen.length % 2 > 0, naps = W.naps; let a; try { a = solo ? await ask({ op: 'decide', ...d }) : await together(d.base, d.cfg, d.game); } catch (e) { end(); use = false; return ask({ op: 'decide', ...d }); }
    if (use === null && a.tries >= 100 && naps === W.naps) { seen.push([solo, a.ms / a.tries]); if (seen.length >= 31) { const m = (s) => { const l = seen.slice(20).filter((x) => x[0] === s).map((x) => x[1]).sort((x, y) => x - y); return l[l.length >> 1]; }; use = m(false) < m(true); if (!use) [...team].forEach(drop); } }
    return a;
  }
  return { hire, again, net, give, decide, end, get team() { return team; }, get use() { return use; }, set use(v) { use = v; } };
})();
