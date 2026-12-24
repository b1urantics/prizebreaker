// Only in the home-screen app: installing, working offline, and app updates between games.
const Shell = (() => {
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  let reg = null, had = !!navigator.serviceWorker?.controller, turned = false;
  const idle = () => !game && !busy && !$('#home').hidden && $('#sheet').hidden;
  const apply = () => { if (turned && idle()) return location.reload(); if (reg?.waiting && had && idle()) reg.waiting.postMessage('go'); };
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (!had) { had = true; return; } turned = true; apply(); });
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).then((r) => { reg = r; const see = (w) => w?.addEventListener('statechange', () => { if (w.state === 'installed') apply(); }); see(r.installing); r.addEventListener('updatefound', () => see(r.installing)); apply(); }).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => {}); });
  if (standalone) navigator.storage?.persist?.().catch(() => {});
  /** In a browser tab: how to put it on the Home Screen. */
  function install() {
    if (standalone || (!ios && !/Android/.test(navigator.userAgent))) return null; const steps = ios ? ['Tap <b>Share</b>. If you don’t see it, tap <b>•••</b> first.', 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.', 'Open Prizebreaker from your Home Screen. Card images download automatically.'] : ['Open your browser’s menu.', 'Choose <b>Install</b> or <b>Add to Home Screen</b>.'];
    return el(`<div class="panel new" id="install"><p class="big" style="font-size:24px;color:#1b2325">Put it on your Home Screen</p><ol style="margin:0 0 10px;padding-left:22px">${steps.map((s) => `<li>${s}</li>`).join('')}</ol><p>The Home Screen app keeps its own games and any custom images you import.${ls.get('pb.to') ? ' You can also just play here. In the Home Screen app, press Send game after your first game and paste your invite link there once.' : ''}</p></div>`);
  }
  /** Saves every deck's player of the version in use, so any game can start with no connection. */
  async function offline(sheetEl) {
    const v = entry(prefs.dir), keys = new Set((await store.keys('files')) || []), all = ['engine.wasm', 'cards.json', ...new Set([...Object.values(v.players), ...Object.values(v.packs || {}).map((p) => p[0]), ...Object.values(v.fix || {}).map((p) => p[0])].map((p) => p + '.bin'))].filter((n) => !keys.has(n.includes('/') ? n : `${v.dir}/${n}`)), body = sheetEl?.querySelector?.('.body'); if (!body) return;
    const size = (n) => v.bytes[n] || [...Object.values(v.packs || {}), ...Object.values(v.fix || {})].find((p) => p[0] + '.bin' === n)?.[1] || v.bytes.net, mb = Math.round(all.reduce((a, n) => a + size(n), 0) / 1e6), p = el(`<div class="panel"><p><b>Playing with no connection</b><br>${all.length ? `Decks the bot has played on this phone already work. Saving the rest takes ${mb} MB.` : `Every deck works with no connection for ${esc(BOT)} ${esc(v.v)}.`}</p></div>`);
    if (all.length) { const b = btn(`Save every deck, ${mb} MB`, async () => { b.disabled = true; let got = 0; const tot = all.reduce((a, n) => a + size(n), 0); try { for (const n of all) await fileBytes(v.dir, n, size(n), (k) => { got += k; b.textContent = `Saving ${Math.min(100, Math.round((100 * got) / tot))}%`; }); p.firstChild.innerHTML = `<b>Playing with no connection</b><br>Every deck is saved.`; b.remove(); } catch { b.disabled = false; b.textContent = 'Stopped. Try again'; } }); p.append(b); }
    body.prepend(p);
  }
  const home0 = home; home = function () { home0(); const h = $('#home'), i = install(); if (i) { const at = h.querySelector('h2'); if (at) at.before(i); else h.append(i); } setTimeout(apply, 0); }; // eslint-disable-line no-func-assign
  return { offline, standalone, _: { reg: () => reg } };
})();
Carry.invite(); Carry.getTo(); addEventListener('hashchange', () => { if (Carry.invite()) toast('Send game now knows where to send.', 2600); });
window.Shell = Shell; if (index && !game && !$('#home').hidden && $('#sheet').hidden && !$('#install')) home();
