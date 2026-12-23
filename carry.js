// Carrying games: a short text for each game, to send to whoever trains the bot or to paste into another copy of this app.
// A game is its deal (seed) plus every choice, so the rules rebuild the rest, the log included.
const Carry = (() => {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+', put = (n) => (n < 63 ? A[n] : '-' + A[Math.floor(n / 63)] + A[n % 63]);
  const nums = (s) => { const r = []; for (let i = 0; i < s.length; i++) if (s[i] === '-') { r.push(A.indexOf(s[i + 1]) * 63 + A.indexOf(s[i + 2])); i += 2; } else r.push(A.indexOf(s[i])); return r; };
  const sum = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 250047; return A[Math.floor(h / 3969)] + A[Math.floor(h / 63) % 63] + A[h % 63]; };
  const HOWS = ['prizes', 'nopokemon', 'deckout', 'concede', 'draw'], sec = (t) => Math.round(Date.parse(t) / 1000);
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*~]/g, (x) => '%' + x.charCodeAt(0).toString(16).toUpperCase()), dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  /** PB2,name,app version,id,bot version,own deck,bot's deck,seed,who first,how that was chosen,result,how it ended,turns,Prizes,start,seconds,0,choices,estimates,match,check (match: its id, which game, who chose who goes first; empty for a single game)
   *  PB1 is the same without the name and the app version. */
  function pack(g, name = g.by || prefs.nick || '') {
    let a = 0, t = 0; const est = (g.est || []).map(([at, turn, v]) => { const s = put(at - a) + put(turn - t) + put(Math.round(v * 0.62)); a = at; t = turn; return s; }).join('');
    const l = ['PB2', enc(name), g.app || APPV, g.id, g.v, g.h, g.b, g.seed, g.first, g.how, g.res, HOWS.indexOf(g.how_ended), g.turns, g.prizes.join('+'), sec(g.at).toString(36), sec(g.done || g.at) - sec(g.at), 0, g.ch.map(put).join(''), est, Match.pack(g)].join(','); return `${l},${sum(l)};`;
  }
  const num = (s, lo, hi) => /^\d{1,12}$/.test(s) && +s >= lo && +s <= hi, code = (s) => /^[A-Za-z0-9+-]*$/.test(s);
  /** Reads one game, or null when anything in it isn't what a game can hold. The text is only ever data. */
  function unpack(l) {
    l = l.replace(/;$/, ''); if (l.length > 9000) return null; const f = l.split(','), k = f.pop(), two = f[0] === 'PB2'; if (f.length !== (two ? 20 : 18) || sum(f.join(',')) !== k) return null; const [name, app] = two ? f.splice(1, 2) : ['', '']; const at = parseInt(f[12], 36) * 1000, v = index?.versions?.find((x) => x.v === f[2]), pz = f[11].split('+');
    if (!/^[a-z0-9]{6,24}$/.test(f[1]) || !/^\d{1,3}\.\d{1,3}$/.test(f[2]) || !DECKS[f[3]] || !DECKS[f[4]] || !/^\d{1,20}$/.test(f[5]) || BigInt(f[5]) >= 1n << 64n || !/^[01]$/.test(f[6]) || !/^(me|bot|flip)$/.test(f[7]) || !/^[WLD]$/.test(f[8]) || !num(f[9], 0, 4) || !num(f[10], 0, 400) || pz.length !== 2 || !pz.every((x) => num(x, 0, 6)) || !(at > 17e11 && at < Date.now() + 2 * 864e5) || !num(f[13], 0, 30 * 86400) || !num(f[14], 0, 60000) || !code(f[15]) || !code(f[16]) || (two && !Match.good(f[17])) || name.length > 300 || app.length > 12) return null;
    const ch = nums(f[15]), e = nums(f[16]), est = []; let a = 0, t = 0; if ((!ch.length && f[9] !== '3') || ch.length > 4000 || ch.some((x) => !(x >= 0)) || e.some((x) => !(x >= 0))) return null;
    for (let i = 0; i + 2 < e.length; i += 3) est.push([(a += e[i]), (t += e[i + 1]), Math.round(e[i + 2] / 0.062) / 10]);
    return { id: f[1], at: new Date(at).toISOString(), done: new Date(at + f[13] * 1000).toISOString(), bot: BOT, v: f[2], dir: v?.dir || 'bots/v' + f[2], h: f[3], b: f[4], seed: f[5], first: +f[6], how: f[7], res: f[8], how_ended: HOWS[f[9]], turns: +f[10], prizes: pz.map(Number), ms: +f[14], ch, est, log: [], think: v?.think, ...(two ? Match.unpack(f[17]) : {}), ...(name ? { name: tidy(dec(name)) } : {}), ...(app ? { app } : {}) };
  }
  const tidy = (s) => [...s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 24).join('');
  const fresh = () => byTime().filter((g) => !g.copied);
  /** Finds the games in any text, also when a mail program broke the lines or quoted them. At most 50. */
  const parse = (text) => { const got = []; String(text).slice(0, 4e5).replace(/PB[12],(?:(?!PB[12],)[^;]){20,12000};|PB[12],[\w.,+%-]{20,9000}/g, (m) => { if (got.length < 50) got.push(m); return ''; }); const ok = got.map((m) => unpack(m) || unpack(m.replace(/[\s>]+/g, ''))).filter(Boolean); return { found: got.length, bad: got.length - ok.length, games: ok }; };
  const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
  /** Adds games to this device: `mine` go in your own record, the rest under the name they came with. */
  function add(l, mine) { let n = 0; l.forEach(({ name, ...g }) => { if (games.has(g.id)) return; const x = { ...g, copied: 1, ...(mine ? {} : { by: name || 'A friend' }) }; games.set(x.id, x); store.set('games', x.id, x); n++; }); mirror(); return n; }
  const mirror = () => { const l = [...games.values()].filter((g) => g.res && !g.by).sort((a, b) => (a.at < b.at ? -1 : 1)).map((g) => ({ ...g, log: undefined })); if (!ls.set('pb.games', l.slice(-60))) ls.set('pb.games', l.slice(-10)); };
  const said = (n, bad) => `${n ? `Added ${plural(n, 'game')}.` : 'Those games are already here.'}${bad ? ` ${plural(bad, 'game')} came through damaged. Ask for ${bad === 1 ? 'it' : 'them'} again.` : ''}`;
  function took(text) {
    const r = parse(text); if (!r.found) return toast('There are no games in that text.', 2600); if (!r.games.length) return toast('That text is damaged or cut short. Copy it again.', 3000);
    const ask = r.games.filter((g) => !g.name || same(g.name, prefs.nick)), rest = r.games.filter((g) => !ask.includes(g)), end = (mine) => { const n = add(rest) + add(ask, mine); shut(1); home(); toast(said(n, r.bad), 3200); }; if (!ask.length) return end(false);
    sheet({ title: ask.length === 1 ? 'Is this game yours?' : `Are these ${ask.length} games yours?`, sub: ask[0].name ? `Sent as ${ask[0].name}` : 'They came without a name', body: '<p>Your games count in your record. A friend’s are kept apart.</p>', foot: [btn('A friend’s', () => end(false), 'line'), btn(ask.length === 1 ? 'Yes, it’s mine' : 'Yes, they’re mine', () => end(true), 'go')] });
  }
  function addSheet() {
    const x = el('<textarea rows="5" aria-label="Copied games" placeholder="Paste the text here" class="box"></textarea>'), file = el('<input type="file" accept=".txt,text/plain" hidden>'); file.onchange = async () => { if (file.files[0]) took(await file.files[0].text()); };
    sheet({ title: 'Add games', sub: 'From a friend, or from another device of yours', body: [x, file], foot: [btn('Paste', async () => { try { const t = await navigator.clipboard.readText(); if (!t) throw 0; x.value = t; took(t); } catch { x.focus(); toast('Paste it into the box, then press Add.', 2600); } }, 'line'), btn('Open a file', () => file.click(), 'line'), btn('Add', () => took(x.value), 'go')] });
  }
  // ---- sending
  /** Where games go by email. It comes only in the invite link, after the # (which browsers never send to a server), and stays on this device. */
  const MAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(\.[A-Za-z0-9-]{1,63}){1,4}$/;
  const read = (h) => { const m = /[#&]to=([^&\s]{5,240})/.exec(h || ''); if (!m) return null; const t = dec(m[1]); return MAIL.test(t) ? t : null; };
  const keepTo = async (t) => { ls.set('pb.to', t); try { await (await caches.open('pb-kept')).put('/pb-kept/to', new Response(t)); } catch { /* this device's own storage has it */ } };
  const getTo = async () => { const t = ls.get('pb.to'); if (t) return t; try { const r = await (await caches.open('pb-kept')).match('/pb-kept/to'), x = r && (await r.text()); if (x && MAIL.test(x)) { ls.set('pb.to', x); return x; } } catch { /* none */ } return null; };
  function invite() { if (!/[#&]to=/.test(location.hash)) return; const t = read(location.hash); history.replaceState(null, '', location.pathname + location.search); if (t) keepTo(t); return t; }
  const FULL = 1900; // Windows drops mail links longer than about 2,000 characters
  const mail = (to, n, l) => { const line = (s) => encodeURIComponent(s); return `mailto:${to}?subject=${line(`Prizebreaker game from ${n}`)}&body=${line(`Press send, and please leave the lines below as they are.\r\n\r\n${l.join('\r\n')}\r\n`)}`; };
  /** As many games as fit one mail link; a very long one goes without the bot's estimates, which can be worked out again. */
  function letter(to, n, l) { const out = [], lines = []; for (const g of l) { let x = pack(g, n); if (mail(to, n, [x]).length > FULL) x = pack({ ...g, est: [] }, n); if (mail(to, n, [...lines, x]).length > FULL) { if (out.length) break; return { games: [g], url: null, text: x }; } lines.push(x); out.push(g); } return { games: out, url: mail(to, n, lines), text: lines.join('\n') }; }
  const touch = () => matchMedia('(pointer: coarse)').matches;
  function sent(l) { l.forEach((g) => { g.copied = 1; store.set('games', g.id, g); }); mirror(); }
  /** Sends finished games: the share sheet on a phone, copy or a file on a computer. Nothing goes anywhere until a button here is pressed. */
  function sendSheet(first, back) {
    const l = byTime(), nw = fresh(), list = [...new Set([...(first ? [first] : []), ...(nw.length ? nw : first ? [] : l), ...l])].slice(0, 60), on = new Set(first && !nw.includes(first) ? [first] : nw.length ? nw : []), leave = () => { shut(1); (back || home)(); };
    if (!list.length) return toast('Finish a game first.');
    const nick = el('<input class="box" maxlength="24" autocomplete="nickname" aria-label="Your name or nickname" placeholder="Your name or nickname">'), box = el('<div class="list"></div>'), note = el('<p class="note">What’s sent: your name here, the decks, every move, the result, which match it was part of, when you played, and the bot and app version. Nothing else, and only when you press a button.</p>'); nick.value = prefs.nick || '';
    const draw1 = () => foot.forEach((b) => { b.disabled = !on.size; });
    const text = () => { const n = nick.value.trim().slice(0, 24); if (!n) { nick.focus(); toast('Add a name first, so your games can be told apart.', 2600); return null; } prefs.nick = n; savePrefs(); const g = list.filter((x) => on.has(x)); return [`Prizebreaker: ${plural(g.length, 'game')} from ${n}\n${g.map((x) => pack(x, n)).join('\n')}`, g]; };
    const done = (g, how) => { sent(g); leave(); toast(how, 3000); };
    const share = btn('Share', async () => { const t = text(); if (!t) return; try { await navigator.share({ text: t[0] }); done(t[1], 'Sent. Thank you!'); } catch (e) { if (e?.name !== 'AbortError') toast('Sharing didn’t open. Use Copy.', 2600); } }, 'go');
    const cp = btn('Copy', async () => { const t = text(); if (t && (await copy(t[0], true))) done(t[1], 'Copied. Now paste it in a message.'); }, touch() && navigator.share ? 'line' : 'go');
    const sv = btn('Save file', () => { const t = text(); if (!t) return; const a = el('<a hidden></a>'), u = URL.createObjectURL(new Blob([t[0] + '\n'], { type: 'text/plain' })); a.href = u; a.download = `prizebreaker-${prefs.nick.replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'games'}-${new Date().toISOString().slice(0, 10)}.txt`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); done(t[1], 'Saved. Now send that file.'); }, 'line');
    const to = ls.get('pb.to'), open = (u) => { const a = el('<a hidden></a>'); a.href = u; document.body.append(a); a.click(); a.remove(); };
    const em = btn('Email', () => { const t = text(); if (!t) return; const n = prefs.nick, x = letter(to, n, t[1]), more = t[1].length - x.games.length; if (x.url) open(x.url); else copy(x.text, true);
      const next = () => { sent(x.games); if (more) sendSheet(null, back); else { leave(); toast('Thank you!'); } };
      sheet({ title: x.url ? 'Press send in your email' : 'Paste it in an email', sub: `To ${to}`, body: `${x.url ? '<p>Your email app should be open with the game in it. Nothing goes out until you press send there.</p><p><b>Didn’t open?</b> Press Copy the game, then paste it in a new email to the address above.</p>' : '<p>This game is too long to put in the email for you. It’s copied, so paste it in a new email to the address above.</p>'}${more ? `<p>${plural(more, 'more game')} didn’t fit. You can send ${more === 1 ? 'it' : 'them'} next.</p>` : ''}`, close: false, foot: [btn('Copy the game', () => copy(x.text), 'line'), btn('Copy the address', () => copy(to), 'line'), btn('Not sent', () => sendSheet(first, back), 'line'), btn('I sent it', next, 'go')] }); }, 'go');
    if (to) { cp.className = 'btn line'; share.className = 'btn line'; }
    const foot = to ? [touch() && navigator.share ? share : cp, em] : touch() && navigator.share ? [cp, share] : [sv, cp];
    const ways = to ? el(`<p class="note">Email goes to <b>${esc(to)}</b>.</p>`) : el('<button class="btn line wide">I have an invite link</button>'); if (!to) ways.onclick = () => { const x = el('<input class="box" aria-label="Invite link" placeholder="Paste the whole link here">'); sheet({ title: 'Paste your invite link', sub: 'Then Send game opens an email that’s ready to send', body: [x], foot: [btn('Use it', () => { const t = read(x.value); if (!t) return toast('That link has no email address in it.', 2600); keepTo(t); sendSheet(first, back); }, 'go')], onClose: () => sendSheet(first, back) }); };
    list.forEach((g) => { const b = el(`<label class="tick"><input type="checkbox"${on.has(g) ? ' checked' : ''}><span><b>${g.res === 'W' ? 'You won' : g.res === 'L' ? 'Bot won' : 'Draw'}</b>, ${esc(deckName(g.h))} against ${esc(deckName(g.b))}<small>${esc(g.bot)} ${esc(g.v)}, ${when(g.at)}${g.match ? `. Game ${g.match.n} of a match` : ''}${g.copied ? '. Sent before' : ''}</small></span></label>`); b.firstChild.onchange = (e) => { if (e.target.checked) on.add(g); else on.delete(g); draw1(); }; box.append(b); });
    sheet({ title: 'Send game', sub: 'Your games help train the bot', body: [nick, note, ways, box], foot, onClose: back || home }); draw1();
  }
  /** Writes the log of a game that came in as short text by playing it again on its own bot version. */
  async function relog(g) {
    const v = index.versions.find((x) => x.dir === g.dir); if (!v) throw new Error('That bot version isn’t here.'); await loadBot(v, 'none', () => {}); const G = game, O = V, B = BOT; BOT = g.bot; game = { log: [] };
    try {
      const d = await call({ op: 'deal', h: g.h, b: g.b, seed: g.seed }); dealt(g.h, g.b, v.v, d, g.how, g.first, await call({ op: 'first', v: g.first }), g.match); V = await call({ op: 'view' }); if (V.turn > 0) opening();
      for (const i of g.ch) { const p = V.who, r = await call({ op: 'step', i }), was = V.turn, add = lines(V.turn === 0 ? r.ev.filter((e) => e.t !== 'mv' || e.to !== 'play') : r.ev, p); game.log.push(...add); V = await call({ op: 'view' }); if (was === 0 && V.turn > 0) opening(add.length); }
      game.log.push(lastLine(g.res, g.how_ended)); g.log = game.log; store.set('games', g.id, g);
    } finally { game = G; V = O; BOT = B; W.dir = null; }
  }
  return { invite, getTo, read, letter, pack, unpack, parse, add, took, fresh, addSheet, sendSheet, relog };
})();
