/* Vegen in plaats van tikken. Tikken blijft overal werken; dit komt er alleen bij. */
const Slide = (() => {
  const EASE = '.26s cubic-bezier(.2, .8, .3, 1)', quick = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let tick = () => {};

  /* Volgt één vinger in één richting. `start` geeft een sessie terug, of niets als vegen hier niet mag.
     Sessie: ok(d) mag het deze kant op, begin(), move(d, vinger), end(d, v). d in beeldpunten, v in beeldpunten per milliseconde. */
  function drag(el, axis, start) {
    let g = null; const SLOP = 8, met = new WeakSet(), loose = f => e => { if (!el.contains(e.currentTarget)) f(e); };
    el.addEventListener('touchstart', e => { const t = e.touches[0], s = e.touches.length === 1 && start(e, t); g = s ? { s, x: t.clientX, y: t.clientY, go: false, d: 0, p: [] } : null;
      // Tijdens het meten wordt een vak soms ververst. Is dat net het vak onder je vinger, dan komt de rest alleen nog daar aan.
      const n = e.target; if (g && !met.has(n)) { met.add(n); n.addEventListener('touchmove', loose(move), { passive: false }); for (const k of ['touchend', 'touchcancel']) n.addEventListener(k, loose(end)); }
    }, { passive: true });
    const move = e => {
      if (!g) return; if (e.touches.length > 1) { if (g.go) g.s.end(0, 0); g = null; return; }
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, d = axis === 'x' ? dx : dy, o = axis === 'x' ? dy : dx;
      if (!g.go) {
        if (!d && !o) return;
        if (Math.abs(o) > Math.abs(d) || g.s.ok?.(d) === false) { if (Math.abs(o) > SLOP || Math.abs(d) > 2) g = null; return; }
        // Meteen vasthouden, anders begint de telefoon zelf te scrollen.
        if (e.cancelable) e.preventDefault(); else return void (g = null);
        if (Math.abs(d) < SLOP) return; g.go = true; g.off = Math.sign(d) * SLOP; g.s.begin?.(d);
      }
      if (e.cancelable) e.preventDefault();
      g.d = d - g.off; g.p.push([e.timeStamp, g.d]); if (g.p.length > 5) g.p.shift(); g.s.move(g.d, t);
    }, end = e => {
      const h = g, off = e.type === 'touchcancel'; g = null; if (!h?.go) return; const a = h.p[0], b = h.p[h.p.length - 1], stop = off || e.timeStamp - b[0] > 90;
      h.s.end(off ? 0 : h.d, stop ? 0 : (b[1] - a[1]) / Math.max(1, b[0] - a[0]));
    };
    el.addEventListener('touchmove', move, { passive: false }); for (const k of ['touchend', 'touchcancel']) el.addEventListener(k, end);
  }
  // Laat iets uitlopen naar zijn plek en doet daarna de rest.
  function glide(els, to, done) {
    for (const [el, x] of els) { el.style.transition = quick() ? 'none' : `transform ${EASE}`; el.style.transform = x; }
    setTimeout(() => { for (const [el] of els) { el.style.transition = ''; if (to) el.style.transform = ''; } done?.(); }, quick() ? 0 : 270);
  }

  /* ---------- Schakelaars en de balk onderaan ----------
     De knopjes blijven staan; een vlak eronder schuift mee. f is de plek: 0 = eerste knop, 1.5 = tussen de tweede en derde. */
  const kids = s => [...s.children], on = s => kids(s).findIndex(b => b.getAttribute('aria-pressed') === 'true' || b.hasAttribute('aria-current'));
  function at(s, f) {
    const k = kids(s), n = Math.max(0, Math.min(k.length - 1, f)), a = k[Math.floor(n)], b = k[Math.ceil(n)], r = n - Math.floor(n), mix = p => a[p] + (b[p] - a[p]) * r;
    s.style.setProperty('--x', mix('offsetLeft').toFixed(2) + 'px'); s.style.setProperty('--w', mix('offsetWidth').toFixed(2) + 'px');
    const near = Math.round(n); k.forEach((b, i) => b.classList.toggle('near', i === near)); return near;
  }
  function place(s) {
    if (!s.isConnected) return void seen.unobserve(s);
    const i = on(s); if (i < 0 || !s.offsetWidth) return void s.classList.remove('slid'); if (s.classList.contains('hold')) return;
    const fresh = !s.classList.contains('slid'); if (fresh) s.classList.add('still', 'slid'); at(s, i); if (fresh) { void s.offsetWidth; s.classList.remove('still'); }
  }
  const seen = new ResizeObserver(l => { for (const x of l) place(x.target); });
  const hold = (s, yes) => s.classList.toggle('hold', yes);
  function adopt(s) {
    if (s._slide) return; s._slide = true; seen.observe(s);
    drag(s, 'x', () => {
      let last = on(s); if (last < 0) return null; const box = s.getBoundingClientRect(), mid = kids(s).map(b => b.offsetLeft + b.offsetWidth / 2);
      const where = t => { const x = t.clientX - box.left, i = mid.findIndex(m => m > x); return i < 0 ? mid.length - 1 : !i ? 0 : i - 1 + (x - mid[i - 1]) / (mid[i] - mid[i - 1]); };
      return { begin: () => hold(s, true), move: (d, t) => { const n = at(s, where(t)); if (n !== last) { last = n; tick(); } }, end: () => { hold(s, false); if (last === on(s)) return place(s); kids(s)[last].click(); if (s.isConnected) place(s); } };
    });
  }
  // Nieuwe schakelaars in vensters doen vanzelf mee, en het vlak volgt elke wijziging.
  function watch(root) {
    const find = n => { if (n.nodeType !== 1) return; if (n.matches('.seg')) adopt(n); else for (const s of n.querySelectorAll('.seg')) adopt(s); }; find(root);
    new MutationObserver(l => { for (const m of l) if (m.type === 'attributes') { const s = m.target.closest('.seg, #tabs'); if (s?._slide) place(s); } else for (const n of m.addedNodes) find(n); }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] });
  }

  /* ---------- Een venster omlaag vegen ---------- */
  function sheet(el, close) {
    drag(el, 'y', e => {
      if (e.target.closest('.seg, input, textarea, select')) return null;
      // Is er binnen het venster nog iets naar boven te scrollen, dan gaat dat voor.
      const top = () => { for (let n = e.target; n && n !== el.parentNode; n = n.parentNode) if (n.scrollTop > 0) return false; return true; };
      return { ok: d => d > 0 && top(), move: d => { el.style.transform = `translateY(${Math.max(0, d)}px)`; }, end: (d, v) => { const away = d > Math.min(130, el.offsetHeight * .35) || (v > .5 && d > 20); glide([[el, away ? 'translateY(100%)' : 'translateY(0)']], true, () => { if (away) close(); }); } };
    });
  }
  return { drag, glide, at, place, hold, adopt, watch, sheet, on, set tick(f) { tick = f; } };
})();
