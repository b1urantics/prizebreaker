// Mouse and keyboard: the card under the mouse at the side of a wide window, the log below it, the wheel over the hand, and a few keys.
(() => {
  const side = $('#side'), see = side.querySelector('.see'), lg = side.querySelector('.lg'), wide = () => document.body.classList.contains('desk') && !$('#table').hidden; let shown = null, n = '';
  const hint = () => { shown = null; see.innerHTML = '<p class="hint">Rest the mouse on a card to read it here. Drag cards from your hand to play them.</p>'; };
  /** The card a part of the page stands for: [card number, its state in play] */
  const what = (t) => { const e = t.closest?.('.mon,.hc,.tile,.stad'); if (!e) return null; if (e._m) return [e._m.c, e._m]; if (e._x) return [e._x.c]; if (e._c !== undefined && e._c !== null) return [e._c]; if (e.classList.contains('stad') && V?.stadium) return [V.stadium.c]; return null; };
  document.addEventListener('mouseover', (v) => { if (!wide()) return; const w = what(v.target); if (!w || w[0] < 0) return; const k = JSON.stringify(w); if (k === shown) return; shown = k; see.innerHTML = fullCard(w[0], w[1]); see.scrollTop = 0; see.querySelectorAll('img[data-big]').forEach((im) => window.Pics.sharpen(im)); });
  const logNow = () => { if (!wide()) return; if (!see.firstChild) hint(); const l = game?.log; if (!l || game.id + l.length === n) return; n = game.id + l.length; lg.innerHTML = ''; const x = logList(l.slice(-80)); lg.append(typeof x === 'string' ? el(x) : x); lg.scrollTop = lg.scrollHeight; };
  setInterval(logNow, 300);
  for (const id of ['#hand', '#mb', '#bb']) $(id).addEventListener('wheel', (v) => { const h = $(id); if (h.scrollWidth <= h.clientWidth + 2) return; v.preventDefault(); h.scrollLeft += Math.abs(v.deltaX) > Math.abs(v.deltaY) ? v.deltaX : v.deltaY * (v.deltaMode ? 30 : 1); }, { passive: false });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || $('#table').hidden) return; stageEnd?.(); const open = !$('#sheet').hidden, k = e.key, on = e.target.closest?.('button');
    if (open) { if (k === 'Enter' && !on) { const g = $('#sheet footer .go:not(:disabled)'); if (g) { e.preventDefault(); g.click(); } } return; }
    if (k === 'Escape') { const c = $('#cancel'); if (c) { e.preventDefault(); c.click(); } } else if (k === 'Enter' && !on) { const c = $('#confirm:not(:disabled)'); if (c) { e.preventDefault(); c.click(); } } else if (/^e$/i.test(k)) { const b = $('#end:not(:disabled)'); if (b) b.click(); } else if (/^m$/i.test(k)) showMenu();
  });
  // a sheet opened from the keyboard starts on its first choice
  let keys = false; document.addEventListener('keydown', () => { keys = true; }, true); document.addEventListener('pointerdown', () => { keys = false; }, true);
  new MutationObserver(() => { const s = $('#sheet'); if (keys && !s.hidden && !s.contains(document.activeElement)) (s.querySelector('.body button:not(:disabled), .body input') || s.querySelector('footer .go:not(:disabled)') || s.querySelector('footer .btn:not(:disabled)') || s.querySelector('.x'))?.focus({ preventScroll: true }); }).observe($('#sheet'), { childList: true });
})();
