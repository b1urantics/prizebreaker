// Best-of-three matches: both decks and the bot version stay, and whoever wins two games first wins the match.
// The score is never stored by itself. It is counted from the finished games, each of which carries `match`: { id, n (which game), by (who chose who goes first: 0 you, 1 the bot, null a coin flip) }.
const Match = (() => {
  let m = ls.get('pb.match') || {}; // the match being played: { id, h, b, v, dir, at }, or no id
  const put = (x) => { m = { ...x, saved: Date.now() }; ls.set('pb.match', m); dbSet('state/match', m); };
  const mine = (id, by = null) => [...games.values()].filter((g) => g.res && g.match?.id === id && (g.by || null) === by).sort((x, y) => x.match.n - y.match.n);
  /** Where a match stands: its games, won by you, won by the bot, drawn, who won it if anyone has, the next game's number and who chooses before it. A draw counts for neither side. */
  function tally(l) { const c = (r) => l.filter((g) => g.res === r).length, w = c('W'), b = c('L'), last = l.at(-1); return { l, w, b, d: c('D'), res: w > 1 ? 'W' : b > 1 ? 'L' : null, n: (last?.match.n || 0) + 1, by: last?.res === 'L' ? 0 : last?.res === 'W' ? 1 : null }; }
  const at = (id) => tally(mine(id)), open = () => (m.id && !at(m.id).res ? m : null), stands = (s) => `${s.w} to ${s.b}${s.d ? `, ${plural(s.d, 'draw')}` : ''}`;
  /** Official tournament rule: the loser of a game decides who goes first in the next. The first game, and one after a draw, has a coin flip. */
  const chooser = (s) => (s.n === 1 ? 'A coin flip decides who goes first.' : s.by === 0 ? 'You lost the last game, so you choose who goes first.' : s.by === 1 ? `${BOT} lost the last game, so it chooses who goes first.` : 'The last game was a draw, so a coin flip decides who goes first.');
  /** From 1.8 on: the deck the bot takes for yours after an earlier game of this match, only from the cards it saw there. Of several games, the one that showed the most. */
  const known = (id) => mine(id).reduce((a, g) => (g.shown?.deck && g.shown.n >= (a?.n || 0) ? g.shown : a), null)?.deck;
  const play = (x) => { const s = at(x.id); return newGame(x.h, x.b, 'flip', { ...x, n: s.n, by: s.by, know: known(x.id), stands: `You ${s.w}, ${BOT} ${s.b}${s.d ? `, ${plural(s.d, 'draw')}` : ''}` }); };
  const next = () => (open() ? play(m) : home());
  function begin() { const v = entry(prefs.dir), keys = decksFor(v), pick = (k) => (keys.includes(k) ? k : keys[Math.floor(Math.random() * keys.length)]); return play({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), h: pick(prefs.h), b: pick(prefs.b), v: v.v, dir: v.dir, at: new Date().toISOString() }); }
  /** A game of this match is on the table. Also brings the match back when only its game was kept. */
  function hold({ id, h, b, v, dir, at: t }) { if (m.id !== id) put({ id, h, b, v, dir, at: t }); }
  const resumed = (g) => { if (g.match) hold({ id: g.match.id, h: g.h, b: g.b, v: g.v, dir: g.dir, at: g.at }); };
  const late = (x) => { if (x && (x.saved || 0) > (m.saved || 0)) { m = x; ls.set('pb.match', m); } };
  const over = () => put({});
  function endSheet(playing, then = home) { sheet({ title: 'End this match?', sub: 'It won’t count for either side.', body: `<p>${playing ? 'The open game won’t count either. ' : ''}Games you finished stay in your record.</p>`, foot: [btn('Keep it', () => shut(), 'line'), btn('End match', async () => { shut(1); over(); if (playing) await dropSave(); then(); }, 'go')] }); }
  /** The start screen while a match is open. `s` is its unfinished game, if there is one. */
  function panel(s) {
    const x = open(); if (!x || (s && s.match?.id !== x.id)) return null; const t = at(x.id), p = el(`<div class="panel" id="match"><p><b>You have a match open: ${stands(t)}</b><br>${esc(deckName(x.h))} against ${esc(deckName(x.b))}, ${esc(BOT)} ${esc(x.v)}</p><p>${s ? `Game ${s.match.n} isn’t finished.` : `Game ${t.n} is next. ${esc(chooser(t))}`}</p></div>`), w = el('<div class="row"></div>');
    w.append(s ? btn('Continue', () => resumeGame(clone(s)), 'go') : btn(`Play game ${t.n}`, next, 'go'), btn('End match', () => endSheet(!!s), 'line')); p.append(w); return p;
  }
  /** One game or best of three, and what that means for who goes first. */
  function modes() { const g = el('<div class="seg two" role="group" aria-label="One game or a match"></div>'); [[false, 'One game'], [true, 'Best of three']].forEach(([k, t]) => { const b = el(`<button aria-pressed="${!!prefs.bo3 === k}">${t}</button>`); b.onclick = () => { prefs.bo3 = k; savePrefs(); home(); }; g.append(b); }); return g; }
  const rules = () => el(`<p class="note" style="margin:0 0 14px">First to win two games. A coin flip starts game 1, then whoever lost the last game chooses who goes first. Decks stay the same.${entry(prefs.dir).think.know ? ` From game 2 on, ${esc(BOT)} remembers the deck you showed it.` : ''}</p>`);
  /** The start button. A match that is still open is never thrown away without asking. */
  function start(s) { const go = () => (prefs.bo3 ? begin() : newGame(prefs.h, prefs.b, prefs.first)), x = open(); if (!x) return go(); endSheet(!!s && s.match?.id === x.id, go); }
  /** After a game of a match. */
  function after(g, { how, turned, sub }) {
    const s = at(g.match.id), won = s.res; if (won && m.id === g.match.id) over(); const send = (f) => (db || !Carry.sendSheet ? null : btn('Send games', () => Carry.sendSheet(g, f))), out = () => { shut(1); home(); };
    const show = () => {
      const b = [el(`<p class="big">${won ? (won === 'W' ? 'You won the match' : `${esc(BOT)} won the match`) : g.res === 'W' ? 'You won' : g.res === 'L' ? `${esc(BOT)} won` : 'Draw'}</p>`), el(`<p class="mscore"><span>You<b>${s.w}</b></span><span>${esc(BOT)}<b>${s.b}</b></span></p>`), el(`<p>Game ${g.match.n}: ${won ? (g.res === 'W' ? 'you won. ' : `${esc(BOT)} won. `) : ''}${esc(how)}</p>`)];
      if (won) { const r = record1(g.v); b.push(el(`<p>Your match record against ${esc(BOT)} ${esc(g.v)} is <b>${r.w} to ${r.b}</b>.</p>`)); if (turned) b.push(turned); b.push(sub()); const up = updatePanel(); if (up) b.push(up); } else b.push(el(`<p>${esc(chooser(s))}</p>`));
      sheet({ title: won ? 'Match over' : `Game ${g.match.n} of the match`, body: b, close: false, foot: [btn('Home', out), won ? send(out) : null, btn('See the game', () => showGame(g, show)), won ? btn('New match', () => { shut(1); begin(); }, 'go') : btn('Next game', () => { shut(1); next(); }, 'go')].filter(Boolean) });
    }; show();
  }
  /** Every match that has a finished game, newest first. */
  function all(by = null) { const k = new Map(); games.forEach((g) => { if (g.res && g.match && (g.by || null) === by) k.set(g.match.id, 1); }); return [...k.keys()].map((id) => { const t = tally(mine(id, by)), g = t.l[0]; return { ...t, id, by, v: g.v, bot: g.bot, h: g.h, bd: g.b, at: g.at }; }).sort((x, y) => (x.at < y.at ? 1 : -1)); }
  const record1 = (v) => { const l = all().filter((x) => x.v === v), w = l.filter((x) => x.res === 'W').length, b = l.filter((x) => x.res === 'L').length; return { w, b, n: w + b }; };
  const recordLine = (v) => { const r = record1(v); return r.n ? `<p>Matches: <b>${r.w} to ${r.b}</b></p>` : ''; };
  const head = (x) => (x.res === 'W' ? `${x.by || 'You'} won ${stands(x)}` : x.res === 'L' ? `Bot won ${x.b} to ${x.w}${x.d ? `, ${plural(x.d, 'draw')}` : ''}` : `${!x.by && open()?.id === x.id ? 'Still open' : 'Not finished'}, ${stands(x)}`);
  function one(x, back) { const l = el('<div class="list"></div>'); x.l.forEach((g) => { const i = el(`<button class="item"><b>Game ${g.match.n}: ${g.res === 'W' ? (x.by ? `${esc(x.by)} won` : 'you won') : g.res === 'L' ? 'bot won' : 'draw'}</b><small>${HOW[g.how_ended]} on turn ${g.turns}. ${g.first ? 'The bot' : x.by ? esc(x.by) : 'You'} went first.</small></button>`); i.onclick = () => showGame(g, () => one(x, back)); l.append(i); }); sheet({ title: head(x), sub: `${deckName(x.h)} against ${deckName(x.bd)}, ${x.bot} ${x.v}`, body: [l], onClose: back }); }
  /** For the list of games: the matches, with the record against each version. */
  function section(back, by = null) {
    const l = all(by), out = []; if (!l.length) return out; const box = el('<div class="list"></div>'); out.push(el('<p class="note">Best-of-three matches</p>'));
    if (!by) [...new Set(l.map((x) => x.v))].forEach((v) => { const r = record1(v); if (r.n) out.push(el(`<div class="stat"><b>${esc(BOT)} ${esc(v)}</b><b>${r.w} to ${r.b}</b><small>You to bot, ${r.n === 1 ? '1 match' : `${r.n} matches`}</small></div>`)); });
    l.slice(0, 50).forEach((x) => { const i = el(`<button class="item"><b>${esc(head(x))}</b>, ${esc(deckName(x.h))} against ${esc(deckName(x.bd))}<small>${esc(x.bot)} ${esc(x.v)}, ${when(x.at)}</small></button>`); i.onclick = () => one(x, back); box.append(i); }); out.push(box); return out;
  }
  const tag = (g) => (g.match ? `Game ${g.match.n} of a match. ` : '');
  const menu = (g) => (g?.match ? `Match game ${g.match.n}, ${stands(at(g.match.id))}. ` : '');
  const giveUp = (g) => (!g?.match ? 'It counts as a loss.' : at(g.match.id).b ? 'You lose this game, and the match with it.' : 'You lose this game. The match goes on.');
  /** In the short text of a game: which match, which game, who chose. Empty for a single game. */
  const pack = (g) => (g.match ? `${g.match.id}.${g.match.n}.${g.match.by ?? ''}` : ''), OK = /^([a-z0-9]{6,24})\.([1-9]\d?)\.([01]?)$/, good = (s) => s === '' || OK.test(s);
  const unpack = (s) => { const r = OK.exec(s); return r ? { match: { id: r[1], n: +r[2], by: r[3] === '' ? null : +r[3] } } : {}; };
  return { open, at, begin, next, hold, resumed, late, panel, modes, rules, start, after, recordLine, section, tag, menu, giveUp, pack, good, unpack, all, tally };
})();
