/* De talen van de app. De sleutel is de Engelse tekst zelf; ontbreekt een vertaling, dan blijft er gewoon Engels staan.
   tr('Hello {n}', {n: 'Tom'}) vult ook meteen iets in. De vertalingen staan in lang-nl.js en verder, gemaakt uit i18n/.
   Wat zonder tr() op het scherm komt, vertaalt watch() alsnog: het kijkt naar elke tekst die in de pagina verschijnt. */
const Lang = (() => {
  const NAMES = { en: 'English', nl: 'Nederlands', de: 'Deutsch', fr: 'Français', it: 'Italiano' }, LOCALE = { en: 'en-GB', nl: 'nl-NL', de: 'de-DE', fr: 'fr-FR', it: 'it-IT' }, book = {};
  let now = 'en', forms = null, seen = new Map(), made = new Set();
  const add = (l, words) => { book[l] = Object.assign(book[l] || {}, words); if (l === now) fresh(); };
  const fresh = () => { forms = null; seen.clear(); };
  /* Sta je op een snowboard, dan gaat het nergens over ski's. Dit past de Engelse tekst aan, en die wordt daarna gewoon vertaald. */
  let ride = false; const BOARD = [[/^Time on skis$/, 'Time on board'], [/^Ski distance$/, 'Distance'], [/^Ski vertical$/, 'Vertical'], [/^Ski avg$/, 'Ride avg'], [/^On skis$/, 'Riding'], [/^on skis$/, 'on the board'], [/^Skier type$/, 'Rider type'], [/^Spring skier$/, 'Spring rider'], [/\bon skis\b/g, 'on your board'], [/\bkind of skier\b/g, 'kind of rider'], [/\byour skis\b/g, 'your board'], [/\b(I|we|you|You|You last|who you) skied\b/g, '$1 rode']];
  const board = s => { if (!/[Ss]ki(s|ed|er| avg| dist| vert)/.test(s)) return s; for (const [a, b] of BOARD) s = s.replace(a, b); return s; };
  const t = (s, v) => { if (ride) s = board(s); const x = book[now]?.[s] ?? s, y = v ? x.replace(/\{(\w+)!?\}/g, (m, k) => v[k] ?? m) : x; if (now !== 'en') { if (made.size > 4000) made.clear(); made.add(y); } return y; };
  const best = () => { const n = typeof navigator === 'undefined' ? {} : navigator; for (const l of n.languages || [n.language || 'en']) { const k = l.slice(0, 2).toLowerCase(); if (NAMES[k]) return k; } return 'en'; };
  const pick = l => { now = NAMES[l] ? l : best(); fresh(); try { document.documentElement.lang = now; } catch (e) { /* zonder pagina */ } return now; };

  /* ---------- Een Engelse zin die al is ingevuld ---------- */
  // '12 runs' hoort bij '{n} runs'. Een {n} begint altijd met een cijfer; staan er bijna geen letters omheen, dan geldt dat voor elke plek.
  function shapes() {
    const o = []; for (const k of Object.keys(book[now] || {})) {
      if (!/\{\w+!?\}/.test(k)) continue; const parts = k.split(/\{(\w+!?)\}/), names = parts.filter((x, i) => i % 2), lit = parts.filter((x, i) => !(i % 2)), thin = lit.join('').replace(/[^a-z]/gi, '').length < 5; if (!lit.join('').trim()) continue;
      const re = new RegExp('^' + parts.map((x, i) => i % 2 ? (x === 'n' || thin ? '([−+-]?\\d[^]*?)' : '([^]+?)') : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$');
      o.push({ k, re, names, thin, need: lit.reduce((a, b) => b.length > a.length ? b : a, ''), size: lit.join('').length });
    } return o.sort((a, b) => b.size - a.size);
  }
  function known(s) {
    const b = book[now]; if (typeof b[s] === 'string') return b[s]; if (made.has(s)) return s; const many = /[.!?] \S/.test(s);
    for (const f of forms ||= shapes()) { if (!s.includes(f.need) || f.thin && many) continue; const m = f.re.exec(s); if (!m) continue; return b[f.k].replace(/\{(\w+!?)\}/g, (x, n) => { const v = m[f.names.indexOf(n) + 1]; return n.endsWith('!') ? line(v) : v; }); }
    return null;
  }
  // Eerst de hele tekst, dan zin voor zin, dan de stukken tussen komma's.
  function line(s) {
    if (typeof book[now][s] === 'string') return book[now][s];
    // Een opsomming waarvan elk stuk bekend is, gaat voor: 'Stopped 12 min, 64%' is niet '12 min, 64%' lang stil.
    const p = s.split(', '), q = p.length > 1 ? p.map(known) : []; if (q.length && q.every((z, i) => z != null || !/[A-Za-z]{2}/.test(p[i]))) return p.map((z, i) => q[i] ?? z).join(', ');
    const x = known(s); if (x != null) return x;
    const cut = s.replace(/([.!?]) (?=\S)/g, '$1\u0001').split('\u0001'); if (cut.length > 1) { const q = cut.map(line); if (q.some((z, i) => z !== cut[i])) return q.join(' '); }
    return q.length ? p.map((z, i) => q[i] ?? z).join(', ') : s;
  }
  function text(s) {
    if (ride) s = board(s);
    if (now === 'en' || !book[now] || !/[A-Za-z]{2}/.test(s)) return s; let x = seen.get(s); if (x != null) return x;
    const m = /^(\s*)([^]*?)(\s*)$/.exec(s); x = m[1] + line(m[2]) + m[3]; if (seen.size > 6000) seen.clear(); seen.set(s, x); return x;
  }

  /* ---------- De pagina volgen ---------- */
  const NO = '[translate=no],script,style,textarea', ATTR = ['aria-label', 'placeholder', 'title', 'alt'], own = new WeakMap();
  const word = n => { if (own.get(n) === n.data || n.parentElement?.closest(NO)) return; const x = text(n.data); own.set(n, x); if (x !== n.data) n.data = x; };
  const mark = (e, a) => { const v = e.getAttribute(a); if (!v) return; let o = own.get(e); if (!o) own.set(e, o = {}); if (o[a] === v || e.closest('[translate=no]')) return; o[a] = text(v); if (o[a] !== v) e.setAttribute(a, o[a]); };
  function walk(e) {
    if (e.nodeType === 3) return word(e); if (e.nodeType !== 1) return; const w = document.createTreeWalker(e, 4); for (let n = w.nextNode(); n; n = w.nextNode()) word(n);
    for (const a of ATTR) { if (e.hasAttribute(a)) mark(e, a); for (const x of e.querySelectorAll('[' + a + ']')) mark(x, a); }
  }
  function watch(root) {
    if (now === 'en' && !ride) return; walk(root);
    new MutationObserver(l => { for (const m of l) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'attributes') mark(m.target, m.attributeName); else word(m.target); }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  }

  /* ---------- Getallen ---------- */
  const comma = () => now !== 'en', one = (n, k = 1) => { const s = n.toFixed(k); return comma() ? s.replace('.', ',') : s; };
  const whole = n => { const x = Math.round(n); return Math.abs(x) >= 1e4 ? x.toLocaleString(LOCALE[now]).replace(/\u202f/g, '\u00a0') : String(x); };
  // De keuze uit de instellingen, meteen bij het laden, want andere bestanden gebruiken tr() al terwijl ze laden.
  try { const s = JSON.parse(localStorage.getItem('settings') || '{}'); ride = s.act === 'board'; pick(s.lang); } catch (e) { /* zonder pagina blijft het Engels */ }
  return { NAMES, add, board, ride(on) { ride = !!on; fresh(); }, t, pick, best, book, text, watch, has: s => known(s) != null, one, whole, get now() { return now; }, get locale() { return LOCALE[now]; } };
})();
const tr = Lang.t;
if (typeof module !== 'undefined') module.exports = Lang;
