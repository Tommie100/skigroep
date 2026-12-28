/* Je groep: wie meedoet, waar iedereen is, het verzamelpunt, berichten en hulp vragen.
   Draait in de app en op de webpagina voor Android. Het versturen zelf zit in `io`, dat per plek anders is. */
const Crew = (() => {
  const COL = ['#6a4fd6', '#0b7d87', '#a03a7d', '#1d3a7a', '#8a5a3c', '#2f7fd0', '#56687a', '#2b2f77'];
  const REAL = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{200,16000}$/;
  const SAY = ['On my way', 'Taking a break', 'Wait for me', 'Last run for me', 'Where are you?'];
  const PK = /^[A-Za-z0-9_-]{87}$/, SK = /^[A-Za-z0-9_-]{43}$/, ROOM = /^[A-Za-z0-9_-]{24}$/, DAY = 864e5;
  const FRESH = 180e3, GONE = 18 * 3600e3, NEAR = 75, rad = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';'), num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;

  /* ---------- Rekenen, zonder scherm ---------- */
  const dist = (a, b) => { const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad), y = (b.lat - a.lat) * rad; return Math.hypot(x, y) * 6371000; };
  const bearing = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * rad), b.lat - a.lat) / rad + 360) % 360;
  const at = m => { const q = m?.p?.[m.p.length - 1]; return q ? { t: q[0], lat: q[1], lon: q[2], ele: q[3] } : null; };
  const mins = ms => { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // Wat anderen sturen is invoer van buiten: alleen wat klopt blijft over.
  function clean(m) {
    if (!m || typeof m !== 'object') return null;
    const p = (Array.isArray(m.p) ? m.p : []).filter(q => Array.isArray(q) && num(q[0], 1e12, 1e13) && num(q[1], -90, 90) && num(q[2], -180, 180)).slice(-12).map(q => [q[0], q[1], q[2], num(q[3], -500, 9000) ? q[3] : null]);
    return { n: String(m.n || 'Someone').slice(0, 24), c: Math.abs(Math.floor(+m.c || 0)) % COL.length, a: m.a ? 1 : 0, p, s: num(m.s, 1e12, 1e13) ? m.s : 0, b: num(m.b, 0, 100) ? Math.round(m.b) : null, h: num(m.h, 1e12, 1e13) ? m.h : 0, q: Array.isArray(m.q) && num(m.q[1], 1e12, 1e13) ? [String(m.q[0]).slice(0, 40), m.q[1]] : null, w: m.w ? 1 : 0, ...(/^[a-z0-9]{6,14}$/.test(m.f || '') ? { f: m.f } : {}), ...(PK.test(m.e || '') ? { e: m.e } : {}), ...(m.y && typeof Wrap !== 'undefined' && Wrap.clean(m.y) ? { y: m.y } : {}) };
  }
  function cleanMeet(m) { return m && num(m.lat, -90, 90) && num(m.lon, -180, 180) && num(m.t, 1e12, 1e13) ? { lat: m.lat, lon: m.lon, ele: num(m.ele, -500, 9000) ? m.ele : null, at: num(m.at, 1e12, 1e13) ? m.at : 0, l: String(m.l || '').slice(0, 40), by: String(m.by || 'Someone').slice(0, 24), t: m.t } : null; }
  function status(m, now) {
    const z = at(m); if (!m.a || !z) return { k: m.h ? 'help' : 'off', t: m.h ? 'Needs help' : 'Not sharing now' };
    const age = now - z.t; if (m.h) return { k: 'help', t: age > FRESH ? `Needs help, seen ${mins(age)} ago` : 'Needs help' };
    if (age > FRESH) return { k: 'old', t: `Last seen ${mins(age)} ago` };
    if (m.s && now - m.s > 120e3) return { k: 'still', t: `Stopped ${mins(now - m.s)}` };
    const a = m.p[0], sec = (z.t - a[0]) / 1000, v = sec >= 15 && a[3] != null && z.ele != null ? (z.ele - a[3]) / sec : 0;
    return v > .5 ? { k: 'up', t: 'Going up' } : v < -.5 ? { k: 'ski', t: 'Skiing down' } : { k: 'move', t: 'Moving' };
  }
  const where = (me, z) => me && z ? { d: dist(me, z), dz: Number.isFinite(me.ele) && Number.isFinite(z.ele) ? z.ele - me.ele : null, b: bearing(me, z) } : null;
  // Wat er nieuw is sinds de vorige keer, voor een melding.
  function news(old, now, mine) {
    const o = []; if (!old) return o;
    for (const [id, m] of Object.entries(now.m)) {
      if (id === mine) continue; const b = old.m[id];
      if (m.h && !b?.h) o.push({ k: 'help', id, t: tr('{name} needs help.', { name: m.n }) });
      else if (!m.h && b?.h) o.push({ k: 'ok', id, t: tr('{name} is OK.', { name: m.n }) });
      if (!b) { o.push({ k: 'new', id, t: tr('{name} joined your group.', { name: m.n }) }); continue; }
      // Een vriend begint: hij deelde niet, of zijn laatste plek is van een eerdere keer.
      const z = at(m), y = at(b); if (m.a && z && !m.h && (!b.a || !y || z.t - y.t > 45 * 6e4)) o.push({ k: 'on', id, t: tr('{name} is on the slopes', { name: m.n }) });
      if (m.q && m.q[1] !== b.q?.[1]) o.push({ k: 'say', id, t: `${m.n}: ${tr(m.q[0])}` });
      if (now.meet && old.meet && now.meet.t === old.meet.t && at(m) && at(b) && dist(at(m), now.meet) < NEAR && dist(at(b), now.meet) >= NEAR) o.push({ k: 'there', id, t: tr('{name} is at the meeting point.', { name: m.n }) });
    }
    if (now.meet && now.meet.t !== old.meet?.t && now.meet.by !== now.m[mine]?.n) o.push({ k: 'meet', t: tr('{name} set a meeting point.', { name: now.meet.by }) });
    return o;
  }

  // Iemand die wil meedoen: naam, zijn openbare sleutel en misschien een foto.
  function cleanAsk(v) { return v && typeof v === 'object' && PK.test(v.e || '') && String(v.n || '').trim() ? { n: String(v.n).trim().slice(0, 24), c: Math.abs(Math.floor(+v.c || 0)) % COL.length, e: v.e, f: REAL.test(v.f || '') ? v.f : '' } : null; }

  // Maakt van ruwe gegevens een nette stand van de groep.
  function tidy(r, t) {
    const d = { m: {}, meet: null }; for (const [id, v] of Object.entries(r?.m || {})) { const m = clean(v); if (m && /^[\w-]{4,40}$/.test(id)) d.m[id] = m; }
    d.meet = cleanMeet(r?.meet); if (d.meet && t - Math.max(d.meet.t, d.meet.at) > 6 * 3600e3) d.meet = null; return d;
  }
  /* Met wie je vandaag skiede: de seconden dat iemand dicht bij je was terwijl jullie allebei deelden. Loopt mee in de bewaarde stand,
     zodat het ook telt met je telefoon in je zak. Bij twee kijkbeurten ver uit elkaar telt hooguit anderhalve minuut. */
  function together(old, d, me, spot, t) {
    const day = new Date(t).toDateString(), w = old?.w?.day === day ? { ...old.w, p: { ...old.w.p } } : { day, t, p: {}, m: [] }, dt = Math.max(0, Math.min(90, (t - w.t) / 1000)); w.t = t; if (!spot) return w;
    for (const [id, m] of Object.entries(d.m)) { const z = at(m); if (id === me || !m.a || !z || t - z.t > 180e3 || dist(spot, z) > 150) continue; const was = w.p[id]; w.p[id] = { n: m.n, c: m.c, s: Math.round((was?.s || 0) + (was ? dt : 0)) }; }
    if (d.meet && dist(spot, d.meet) < NEAR && !w.m.includes(d.meet.t)) w.m = [...w.m, d.meet.t].slice(-20); return w;
  }
  // Voor het Swift-deel, dat dit zonder scherm gebruikt om meldingen te maken.
  function digest(oldText, newText, me, spot, units) {
    const open = t => { try { return JSON.parse(t); } catch (e) { return null; } }, r = open(newText) || {}, m = {}; for (const k in r.m || {}) m[k] = open(r.m[k]);
    const d = tidy({ m, meet: r.meet ? open(r.meet) : null }, now()); o ||= { miles: () => units?.d === 'mi', feet: () => units?.h === 'ft' };
    const at1 = spot?.lat != null ? spot : null, body = z => { const w = where(at1, z); return w ? `${tr('{n} away', { n: far(w.d) })}${w.dz == null ? '' : `, ${high(w.dz)}`}.` : tr('Open Skitracker to see where.'); };
    const mute = units?.f === '0' ? ['on', 'new', 'there'] : [], list = news(oldText ? open(oldText) : null, d, me).filter(x => !mute.includes(x.k)).map(x => ({ ...x, ...(x.k === 'on' ? { b: tr('Share where you are too, so you can find each other.') } : x.k === 'help' ? { b: body(at(d.m[x.id])) } : x.k === 'meet' ? { b: `${d.meet.at ? tr('Meet at {t}', { t: hm(d.meet.at) }) + '. ' : ''}${d.meet.l ? d.meet.l + ', ' : ''}${body(d.meet)}` } : {}) }));
    // Wie wil meedoen. Dat meld je ook als je net begint te kijken, want anders staat iemand voor niets te wachten.
    const had = (oldText && open(oldText)?.r) || [], q = Object.entries(r.ask || {}).map(([id, t]) => [id, cleanAsk(open(t))]).filter(x => x[1]);
    for (const [id, a] of q) if (!had.includes(id)) list.push({ k: 'ask', id, t: tr('{name} wants to join your group.', { name: a.n }), b: tr('Tap to let them in.') });
    return JSON.stringify({ state: JSON.stringify({ ...d, r: q.map(x => x[0]), w: together(oldText ? open(oldText) : null, d, me, at1, now()) }), news: list });
  }

  /* ---------- Uitnodiging: alles zit achter het # en gaat dus nooit naar een server ----------
     Met de link kom je alleen bij de deur (j) van de groep, met een eigen sleutel (i) voor de aanvraag. De groep zelf (g) en de sleutel (k)
     krijg je pas als iemand uit de groep je toelaat. De oude soort link, met alles erin, werkt nog. */
  const b64 = { to: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), from: s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))) };
  const HOST = /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)?\.(firebaseio\.com|firebasedatabase\.app)|http:\/\/(localhost|127\.0\.0\.1):\d+)$/;
  const rnd = n => { const a = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const link = (g, web) => `${web}#${b64.to(JSON.stringify(g.j && g.i ? [2, g.db, g.j, g.i, g.n] : [1, g.db, g.g, g.k, g.n]))}`;
  function parse(text) {
    try {
      const m = /#([A-Za-z0-9_-]{60,900})/.exec(text || ''), [v, db, g, k, n] = JSON.parse(b64.from(m[1]));
      if (v === 2) return HOST.test(db) && ROOM.test(g) && SK.test(k) ? { ask: true, db, j: g, i: k, n: String(n || 'Ski group').slice(0, 24) } : null;
      return v === 1 && HOST.test(db) && /^[A-Za-z0-9_-]{22,40}$/.test(g) && /^[A-Za-z0-9_-]{43}$/.test(k) ? { db, g, k, n: String(n || 'Ski group').slice(0, 24) } : null;
    } catch (e) { return null; }
  }
  const make = (db, n) => ({ db, g: rnd(18), k: rnd(32), n });

  /* ---------- Scherm ---------- */
  // list zijn al je groepen, cfg is de groep die open staat. Alleen daarmee deel je je plek.
  let o, list = [], cfg = null, last = '', data = null, got = 0, bad = 0, busy = false, timer = 0, sel = '', shown = false, fitted = 0, moved = false, snug = 0, flat = false, tall = false, held = false, mine = { q: null, h: 0 }, asks = [], doors = [], met = new Set(), knocker = 0;
  const box = () => o.box, key = 'crew', now = () => Date.now();
  const whole = g => g && typeof g === 'object' && HOST.test(g.db) && g.g && g.k && g.me && g.name;
  function load() {
    let v = null; try { v = JSON.parse(localStorage.getItem(key)); } catch (e) { /* leeg of kapot */ }
    list = (Array.isArray(v?.list) ? v.list : v?.g ? [v] : []).filter(whole); last = v?.name || list[0]?.name || ''; cfg = list.find(g => g.g === (v?.at ?? v?.g)) || null;
    mine = { q: v?.mine?.q || null, h: v?.mine?.h || 0 }; asks = (Array.isArray(v?.asks) ? v.asks : []).filter(a => a && HOST.test(a.db) && ROOM.test(a.j) && SK.test(a.i) && SK.test(a.sk) && PK.test(a.pk) && a.rid && a.name);
  }
  const keep = () => { try { localStorage.setItem(key, JSON.stringify({ list, at: cfg?.g || '', name: last, mine, ...(asks.length ? { asks } : {}) })); } catch (e) { /* opslag vol */ } };
  const far = m => { const mi = o.miles(); return mi ? (m < 300 ? `${Math.round(m * 3.28084 / 50) * 50} ft` : `${Lang.one(m / 1609.344)} mi`) : m < 995 ? `${Math.round(m / 10) * 10} m` : `${Lang.one(m / 1000)} km`; };
  const high = dz => { const ft = o.feet(), n = Math.round(Math.abs(dz) * (ft ? 3.28084 : 1) / 10) * 10; return n < 20 ? tr('same height') : tr(dz > 0 ? '{n} above you' : '{n} below you', { n: `${n} ${ft ? 'ft' : 'm'}` }); };
  const ini = n => { const w = n.trim().split(/\s+/); return ((w[0]?.[0] || '?') + (w[1]?.[0] || '')).toUpperCase(); };
  /* Foto's van je groep. Die staan apart, want ze zijn groter dan de rest: bij iemand staat alleen een kenmerk, en pas als dat nieuw is
     wordt de foto één keer opgehaald. Alleen een gewoon klein plaatje mag erdoor. */
  const pics = new Map(), wanted = new Set();
  try { for (const [k, v] of JSON.parse(localStorage.getItem('faces') || '[]')) if (REAL.test(v)) pics.set(k, v); } catch (e) { /* dan opnieuw ophalen */ }
  const face = (m, k = '') => `<i class="face ${k}${m.f && pics.has(m.f) ? ' photo' : ''}" style="--c:${COL[m.c]}${m.f && pics.has(m.f) ? `;background-image:url(${pics.get(m.f)})` : ''}">${esc(ini(m.n))}</i>`;
  async function faces(c, d) {
    for (const [id, m] of Object.entries(d.m)) { if (id === c.me || !m.f || pics.has(m.f) || wanted.has(m.f) || !o.io.face) continue; wanted.add(m.f); try { const v = await o.io.face(c, id); if (REAL.test(v?.p || '')) { pics.set(m.f, v.p); while (pics.size > 24) pics.delete(pics.keys().next().value); try { localStorage.setItem('faces', JSON.stringify([...pics])); } catch (e) { /* opslag vol */ } if (cfg === c) draw(); } } catch (e) { setTimeout(() => wanted.delete(m.f), 6e4); } }
  }
  // Je eigen foto: eenmalig naar de groep die open staat, en opnieuw als hij verandert.
  let facing = false; async function sendFace() {
    const c = cfg, p = o.photo?.() || null; if (!c || facing || !o.io.face || (c.fv || '') === (p?.v || '')) return; facing = true;
    try { await o.io.put(c, 'face', p ? { p: p.p } : null); if (p) c.fv = p.v; else delete c.fv; keep(); push(); } catch (e) { /* bij de volgende keer kijken opnieuw */ } finally { facing = false; }
  }
  const hm = t => new Date(t).toLocaleTimeString(Lang.locale, { hour: '2-digit', minute: '2-digit' });
  const others = () => Object.entries(data?.m || {}).filter(([id, m]) => id !== cfg?.me && !(at(m) && now() - at(m).t > GONE && !m.h));
  const base = () => ({ n: cfg.name, c: cfg.c, q: mine.q && now() - mine.q[1] < 20 * 6e4 ? mine.q : null, h: mine.h, ...(cfg.fv ? { f: cfg.fv } : {}), ...(cfg.pk ? { e: cfg.pk } : {}), ...(cfg.wrap && o.sum?.() ? { y: o.sum() } : {}) });
  const push = () => cfg && (keep(), o.io.set({ ...cfg, on: !!cfg.share, base: base() }).catch(() => {}));

  // In een groep die je dichtdoet, sta je daarna op niet delen. Lukt dat niet meteen, dan later nog eens.
  async function quiet(g) { try { await o.io.put(g, 'me', { n: g.name, c: g.c, a: 0, p: [], h: 0, q: null }); delete g.late; } catch (e) { g.late = true; } keep(); }
  function tidyOld() { for (const g of list) if (g.late && g !== cfg) quiet(g); }
  async function open(g, tell) {
    if (g === cfg) return o.open(); if (mine.h) return o.say('You asked for help in this group. Tap I’m OK before you switch.');
    const old = cfg; cfg = g; delete g.late; mine = { q: null, h: 0 }; data = null; sel = ''; got = bad = 0; fitted = 0; moved = false; doors = []; keep(); draw(); o.changed(); await ready(g).catch(() => {}); if (cfg !== g) return; await push(); if (old) quiet(old); poll();
    if (tell) o.say(g.share ? `You’re in ${g.n} now. Only this group can see you.` : `You’re in ${g.n} now. You’re not sharing here.`);
  }

  async function poll() {
    clearTimeout(timer); tidyOld(); if (!cfg) return; const c = cfg;
    if (!busy) {
      busy = true;
      try {
        await ready(c).catch(() => {}); const [r, q] = await Promise.all([o.io.read(c), c.j && o.io.asks ? o.io.asks(c).catch(() => null) : null]), d = tidy(r, now()); if (cfg !== c) return;
        if (r.x && typeof r.x === 'object') return void await follow(c, r.x); if (q) knocks(c, q);
        for (const x of news(data, d, cfg.me)) { if (o.mute?.(x.k)) continue; o.tap(); if (x.k === 'on' && !o.on()) o.say(x.t + '.', tr('Share too'), o.join); else o.say(x.t, x.id && at(d.m[x.id]) ? 'Show' : '', () => show(x.id)); }
        data = d; got = now(); bad = 0; faces(c, d); sendFace(); if (movie() === 'ready') o.keepsake?.({ n: c.n, l: stars() });
      } catch (e) { if (cfg === c) bad++; } finally { busy = false; if (cfg !== c) setTimeout(poll, 0); }
      if (cfg !== c) return;
      draw();
    }
    timer = setTimeout(poll, document.hidden ? 60000 : porch() ? 3500 : shown ? 10000 : 30000);
  }

  /* ---------- Binnenlaten en eruit zetten ----------
     Iedereen heeft een eigen sleutelpaar (sk, pk). Met het openbare deel pakt een ander iets in dat alleen jij kunt openen: de sleutel van de
     groep als je wordt toegelaten, of de nieuwe sleutel als er iemand uit is gezet. Het rekenen zelf zit in `io`. */
  async function ready(g) {
    if (!o.io.pair || g.pk && g.j) return; if (!g.pk) Object.assign(g, await o.io.pair());
    if (!g.j) { const j = await o.io.derive(g.k, 'room'), i = await o.io.derive(g.k, 'ask'); g.j = j.slice(0, 24); g.i = i; } keep();
  }
  const json = t => { try { return JSON.parse(t); } catch (e) { return null; } };
  // Staat het venster met de QR-code open? Dan komen de aanvragen daar.
  const porch = () => { const e = document.getElementById('asks'); return e?.closest('dialog')?.open ? e : null; };
  // Wat er aan de deur staat. Beantwoord of ouder dan een dag telt niet meer.
  function knocks(c, q) {
    for (const x of q) if (now() - x.t > DAY + 6e4) o.io.drop(c, x.id).catch(() => {});
    const l = q.filter(x => !x.a && now() - x.t < DAY).map(x => ({ id: x.id, t: x.t, ...cleanAsk(x.v) })).filter(x => x.e).sort((a, b) => a.t - b.t).slice(0, 6);
    for (const x of l) if (!met.has(x.id)) { met.add(x.id); if (!porch()) { o.tap(); o.say(tr('{name} wants to join your group.', { name: x.n }), 'Show', () => { o.open(); draw(); }); } }
    doors = l.map(x => doors.find(y => y.id === x.id) || x);
  }
  const doorRows = () => doors.map(x => `<div class="knock"><i class="face${x.f ? ' photo' : ''}" style="--c:${COL[x.c]}${x.f ? `;background-image:url(${x.f})` : ''}">${esc(ini(x.n))}</i><span><b>${esc(x.n)}</b><small>${tr('Wants to join')}</small></span><button class="round" data-c="no" data-r="${esc(x.id)}" aria-label="${esc(tr('Refuse {name}', { name: x.n }))}"${x.busy ? ' disabled' : ''}>${o.icon('close')}</button><button class="pill dark" data-c="let" data-r="${esc(x.id)}"${x.busy ? ' disabled' : ''}>${tr('Allow')}</button></div>`).join('');
  const waitRows = () => asks.map(a => `<div class="knock"><i class="face" style="--c:${COL[a.c]}">${esc(ini(a.n))}</i><span><b>${esc(a.n)}</b><small>${tr('Waiting for an answer')}</small></span><button class="pill" data-c="undo" data-r="${esc(a.rid)}">${tr('Cancel')}</button></div>`).join('');
  async function admit(rid, yes) {
    const c = cfg, q = doors.find(x => x.id === rid); if (!c || !q || q.busy) return; q.busy = true; draw();
    try {
      await o.io.answer(c, rid, await o.io.wrap(q.e, JSON.stringify(yes ? { g: c.g, k: c.k, n: c.n } : { no: 1 }), `join/${c.j}/${rid}`));
      o.tap(true); o.say(tr(yes ? '{name} is let in.' : '{name} is refused.', { name: q.n })); doors = doors.filter(x => x !== q); if (yes) setTimeout(poll, 4000);
    } catch (e) {
      // Was een ander uit de groep eerder, dan is het goed. Anders blijft de aanvraag staan.
      const l = await o.io.asks(c).catch(() => null); q.busy = false; if (l && !l.some(x => x.id === rid && !x.a)) doors = doors.filter(x => x !== q); else o.say('That didn’t work. Check your connection and try again.');
    }
    draw();
  }
  // Jij wacht zelf: is er al een antwoord?
  async function knock() {
    clearTimeout(knocker); if (!asks.length || !o.io.heard) return;
    for (const a of [...asks]) {
      let t = null; try { t = await o.io.heard(a); } catch (e) { continue; } if (!asks.includes(a)) continue;
      if (!t) { if (now() - a.t > DAY) { asks = asks.filter(x => x !== a); keep(); o.say(tr('Nobody answered in {n}. Ask again.', { n: a.n })); } continue; }
      const v = json(await o.io.unwrap(a, t, `join/${a.j}/${a.rid}`).catch(() => '')); asks = asks.filter(x => x !== a); keep(); o.io.drop(a, a.rid).catch(() => {});
      if (!v?.g || !/^[A-Za-z0-9_-]{22,40}$/.test(v.g) || !SK.test(v.k || '')) { o.say(v?.no ? tr('You weren’t let in to {n}.', { n: a.n }) : tr('Nobody answered in {n}. Ask again.', { n: a.n })); continue; }
      const x = { db: a.db, g: v.g, k: v.k, n: String(v.n || a.n).slice(0, 24), me: a.me, name: a.name, c: a.c, share: true, wrap: a.wrap, sk: a.sk, pk: a.pk }; if (list.some(y => y.g === x.g)) continue;
      list.push(x); keep(); o.tap(true); if (mine.h) { o.say(tr('You’re in {n}.', { n: x.n })); continue; } o.open(); await open(x); o.say(tr('You’re in {n}.', { n: x.n }));
    }
    draw(); if (asks.length) knocker = setTimeout(knock, document.hidden ? 60000 : shown ? 4000 : 15000);
  }
  /* Iemand eruit zetten. De groep verhuist naar een nieuw nummer met een nieuwe sleutel. Iedereen die blijft krijgt die ingepakt op zijn eigen
     sleutel, en verhuist vanzelf bij de volgende keer kijken. Wie eruit is, kan het niet openen. Het briefje (x) kan maar één keer geschreven worden. */
  async function expel(id) {
    const c = cfg, all = data?.m, who = all?.[id]; if (!who || !c.pk) return false; const n = make(c.db, c.n), x = { ...c, g: n.g, k: n.k }; delete x.j; delete x.i; delete x.fv; await ready(x);
    const stay = Object.entries(all).filter(([q, m]) => q !== id && q !== c.me && m.e), to = {}, clear = g => Promise.all([...stay.map(s => s[0]), c.me].map(q => o.io.put({ ...g, me: q }, 'me', null).catch(() => {})));
    try {
      await Promise.all(stay.map(async ([q, m]) => { to[q] = await o.io.wrap(m.e, JSON.stringify([x.g, x.k]), `move/${c.g}/${q}`); await o.io.put({ ...x, me: q }, 'me', m); }));
      if (data.meet) await o.io.put(x, 'meet', data.meet); await o.io.put(c, 'x', { by: c.name, out: id, n: who.n, to });
    } catch (e) { clear(x); setTimeout(poll, 0); return false; }
    settle(c, x, Object.fromEntries(Object.entries(all).filter(([q]) => q !== id))); clear(c); for (const [k, q] of [['me', id], ['face', id], ['face', c.me]]) o.io.put({ ...c, me: q }, k, null).catch(() => {}); return true;
  }
  // Verder in de nieuwe groep, met alles wat je al had.
  function settle(c, x, m) { list = list.map(g => g === c ? x : g); if (cfg === c) { cfg = x; doors = []; if (data) data = { ...data, m: m || data.m }; push(); setTimeout(poll, 0); o.changed(); } keep(); draw(); }
  async function follow(c, v) {
    const t = v.to?.[c.me], q = typeof t === 'string' && c.sk ? json(await o.io.unwrap(c, t, `move/${c.g}/${c.me}`).catch(() => '')) : null, who = { by: String(v.by || '').slice(0, 24), name: String(v.n || '').slice(0, 24), n: c.n };
    if (Array.isArray(q) && /^[A-Za-z0-9_-]{22,40}$/.test(q[0]) && SK.test(q[1])) { const x = { ...c, g: q[0], k: q[1] }; delete x.j; delete x.i; delete x.fv; await ready(x).catch(() => {}); if (data) delete data.m[v.out]; settle(c, x); o.io.put(c, 'me', null).catch(() => {}); if (c.fv) o.io.put(c, 'face', null).catch(() => {}); return o.say(tr('{by} removed {name} from the group.', who)); }
    list = list.filter(g => g !== c); if (cfg === c) { cfg = null; data = null; sel = ''; doors = []; mine = { q: null, h: 0 }; clearTimeout(timer); } keep(); o.close(); o.changed(); draw(); o.io.leave(c).catch(() => {});
    o.say(tr(v.out === c.me ? 'You’re no longer in {n}. Nobody there sees you now.' : '{n} has a new invitation. Ask a friend for the link.', who));
  }

  function row([id, m], me) {
    const s = status(m, now()), z = at(m), w = where(me, z), old = s.k === 'old' || s.k === 'off', says = m.q && now() - m.q[1] < 20 * 6e4;
    return `<button class="mate k-${s.k}" data-id="${esc(id)}">${face(m, old ? 'dim' : '')}<span><b>${esc(m.n)}</b><small>${esc(says && !m.h ? `“${tr(m.q[0])}”` : Lang.text(s.t))}${m.b != null && s.k !== 'off' ? `, ${m.b}%` : ''}</small></span>${w && s.k !== 'off' ? `<em><b>${far(w.d)}<svg viewBox="0 0 16 16" style="transform:rotate(${Math.round(w.b)}deg)"><path d="M8 2l4.500 11L8 10.500 3.500 13z" fill="currentColor"/></svg></b><small>${w.dz == null ? '' : high(w.dz)}</small></em>` : ''}</button>`;
  }
  const pickRow = g => `<button class="mate" data-g="${esc(g.g)}"><i class="face" style="--c:${COL[g.c]}">${esc(ini(g.n))}</i><span><b>${esc(g.n)}</b><small>You’re ${esc(g.name)} here</small></span></button>`;
  // Wie doen er mee aan de groepsfilm? Jijzelf ook, als je dat aan hebt staan.
  const stars = () => { const l = Object.entries(data?.m || {}).filter(([id, m]) => id !== cfg?.me && m.y).map(([, m]) => ({ n: m.n, c: m.c, y: m.y })), y = cfg?.wrap && o.sum?.(); return y ? [{ n: cfg.name, c: cfg.c, y, me: true }, ...l] : l; };
  // Pas na de vakantie: eerder is er nog niets om op terug te kijken.
  const movie = () => { if (!o.over?.()) return ''; const l = stars(); return cfg?.wrap && o.film?.(l, cfg.n, true) ? 'ready' : l.length || cfg?.wrap ? 'wait' : ''; };
  function filmSheet() {
    const l = stars(); if (cfg.wrap && o.film(l, cfg.n)) return; o.sheet(tr('Your group Wrapped'), `<p>${tr('Your trip together: who skied the most with whom, who had the longest lunch, and a prize for everyone. No prize for speed.')}</p><ul class="facts"><li>${tr('It uses your totals of this trip: metres, runs, lifts, lunch, and who you were with. Only this group can read them.')}</li><li>${cfg.wrap ? l.length > 1 ? tr('Your trips don’t overlap yet.') : tr('You’re in. It’s ready as soon as a friend’s numbers are in too.') : l.length ? tr('{list} already joined.', { list: l.map(x => esc(x.n)).join(', ') }) : tr('Everyone chooses for themselves.')}</li></ul><div class="act"><button class="pill dark" data-c="in">${cfg.wrap ? tr('Stop taking part') : tr('Join with my numbers')}</button></div>`, e => { if (!e.target.closest('[data-c=in]')) return; cfg.wrap = !cfg.wrap; keep(); push(); o.close(); draw(); if (cfg.wrap && !o.film(stars(), cfg.n)) o.say(tr('You’re in. It’s ready as soon as a friend’s numbers are in too.')); });
  }
  const HOW = () => ({ on: 'Your group sees where you are.', wait: 'Tap Start on Record to share your location.', off: 'You’re not sharing. Your group can’t see you.', ...o.how });
  function draw() {
    if (!shown || held) return; const el = box(), me = o.me(); let h = ''; el.classList.toggle('tall', tall);
    if (!cfg) {
      h = waitRows() + (asks.length && !list.length ? '' : list.length ? `<h2>Choose a group</h2><p>You share with one group at a time: the one you open.</p><div class="mates">${list.map(pickRow).join('')}</div><div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>`
        : `<h2>See where everyone is</h2><p>Start a group and send your friends the link. You see each other on the map while you ski, and nobody else can.</p><div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>`);
    } else {
      const l = others().sort((a, b) => (b[1].h ? 1 : 0) - (a[1].h ? 1 : 0) || (status(a[1], now()).k === 'off') - (status(b[1], now()).k === 'off') || (me ? (at(a[1]) ? dist(me, at(a[1])) : 1e9) - (at(b[1]) ? dist(me, at(b[1])) : 1e9) : a[1].n < b[1].n ? -1 : 1)), how = !cfg.share ? 'off' : o.on() ? 'on' : 'wait';
      const mt = data?.meet, wm = mt && where(me, mt), there = mt ? l.filter(([, m]) => at(m) && dist(at(m), mt) < NEAR).map(([, m]) => m.n) : [];
      h = `<header><button class="grip" data-c="flat" aria-label="${flat ? 'Show the list' : 'Hide the list'}"></button><button class="which" data-c="groups" aria-label="${esc(cfg.n)}, change group"><h2>${esc(cfg.n)}</h2>${o.icon('down')}</button><p class="k-${how}">${bad > 1 ? `No connection${got ? `, from ${hm(got)}` : ''}` : HOW()[how]}</p><button class="round" data-c="more" aria-label="Group settings">${o.icon('more')}</button></header>`
        + (mine.h ? `<div class="sos"><span><b>You asked for help</b><small>Your group sees your location.</small></span><button class="pill" data-c="ok">I’m OK</button></div>` : '')
        + doorRows() + waitRows() + `<div class="mates"${flat ? ' hidden' : ''}>`
        + (mt ? `<button class="mate" data-c="meetinfo"><i class="face flag">${o.icon('flag')}</i><span><b>${mt.at ? `Meet at ${hm(mt.at)}` : 'Meeting point'}</b><small>${esc(there.length ? `${there.join(', ')} ${there.length > 1 ? 'are' : 'is'} there` : mt.l || `Set by ${mt.by}`)}</small></span>${wm ? `<em><b>${wm.d < NEAR ? 'Here' : far(wm.d)}</b><small>${wm.dz == null || wm.d < NEAR ? '' : high(wm.dz)}</small></em>` : ''}</button>` : '')
        + (movie() ? `<button class="mate gfilm" data-c="film"><i class="face">${o.icon('play')}</i><span><b>${tr('Your trip together, wrapped')}</b><small>${tr(movie() === 'ready' ? 'Ready to watch' : 'Who had the longest lunch?')}</small></span>${o.icon('next')}</button>` : '')
        + (l.length ? l.map(x => row(x, me)).join('') : `<div class="alone"><p>${data ? 'You’re the first one here.' : bad ? 'Your group shows here when you have a connection.' : 'Looking for your group.'}</p><button class="pill dark" data-c="invite">Invite friends</button></div>`)
        + `</div>${sel && data?.m[sel] && at(data.m[sel]) ? `<button class="pill dark wide goto" data-c="way">${o.icon('route')}<span>${tr('Take me to {name}', { name: esc(data.m[sel].n.split(' ')[0]) })}</span></button>` : ''}<div class="act"><button class="pill" data-c="meet">${o.icon('flag')}<span>Meet</span></button><button class="pill" data-c="say">${o.icon('chat')}<span>Message</span></button><button class="pill dark" data-c="help">Help</button></div>`;
    }
    if (el._h !== h) { el._h = h; const s = el.querySelector('.mates')?.scrollTop || 0; el.innerHTML = h; const n = el.querySelector('.mates'); if (n) n.scrollTop = s; }
    const at2 = porch(), rows = at2 && doorRows(); if (at2 && at2._h !== rows) { at2._h = rows; at2.innerHTML = rows; }
    o.map()?.el.style.setProperty('--foot', el.offsetHeight + 'px');
    pins(me);
  }

  // Mensen op de kaart. Wie lang niets stuurde, wordt lichter.
  function pins(me) {
    const map = o.map(); if (!shown || !map) return;
    const seen = new Set(), put = (id, z, look, over, tap) => { seen.add('crew.' + id); map.pin('crew.' + id, z.lat, z.lon, look, { z: over, tap }); };
    if (cfg && data) {
      for (const [id, m] of others()) { const z = at(m); if (!z || !m.a && !m.h) continue; const s = status(m, now()); put(id, z, Marks.mate({ ini: ini(m.n), name: m.n.split(' ')[0], c: COL[m.c], pic: m.f && pics.get(m.f) || '', dim: s.k === 'old', sos: !!m.h, sel: sel === id }), m.h ? 9 : sel === id ? 8 : 4, () => show(id)); }
      if (data.meet) put('_meet', data.meet, Marks.flag(data.meet.at ? hm(data.meet.at) : tr('Meet')), 5, () => meetInfo());
    }
    me ? map.me(me.lat, me.lon, me.acc) : map.me();
    for (const p of map.pins('crew')) if (!seen.has(p.id)) map.unpin(p.id);
    // Iedereen in beeld, tot je zelf de kaart verschuift.
    const n = seen.size + (me ? 1 : 0); if (!moved && n > fitted) { fitted = n; fit(); }
  }
  function fit() {
    const map = o.map(), me = o.me(); if (!map) return; const ll = [...map.pins('crew').map(p => [p.lat, p.lon]), ...(me ? [[me.lat, me.lon]] : [])]; if (!ll.length) return;
    const space = () => [o.top() + 34, 44, box().offsetHeight + 44, 44]; map.resize(); map.fit(ll, { space: space(), max: 15 });
    // Nameten: in 3D zakt wie veel lager staat uit beeld, en de hoogtes komen soms pas later binnen. Zodra je zelf schuift, houdt het op.
    const t0 = Date.now(); let n = 0; clearTimeout(snug); const look = ms => { snug = setTimeout(() => { if (shown && !moved && !sel && o.map() === map && !(map.touched > t0) && !map.snug(ll, space().map((v, i) => i % 2 ? 30 : v - 12)) && ++n < 14) look(120); }, ms); }; look(450); map.gl.once('idle', () => { if (Date.now() - t0 < 12000) { clearTimeout(snug); look(60); } });
  }
  function show(id) { const z = at(data?.m[id]); if (!z) return; o.open(); sel = id; moved = true; draw(); const map = o.map(); if (map) map.view(z.lat, z.lon, Math.max(map.zoom(), 14.5), { dy: (o.top() - box().offsetHeight) / 2, ms: 450 }); }

  /* ---------- Vensters ---------- */
  const field = (id, label, v, x = '') => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(v || '')}" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done" ${x}></label>`;
  const val = id => document.getElementById(id).value.trim();
  const PROMISE = () => '<ul class="facts"><li>Everyone in the group sees your name, photo, location, altitude and battery level.</li><li>' + (o.when || 'Sharing starts when you tap Start and stops when you save the day.') + '</li><li>Your locations are locked with a key that only your group has.</li><li>You share with one group at a time, and you can stop or leave whenever you want.</li></ul>';
  // Meedoen aan de Wrapped van de groep, al bij het begin. Anders heeft na de vakantie nog niemand ja gezegd en is er niets.
  const both = (on, k) => `<div class="seg" ${k}><button data-v="1" aria-pressed="${!!on}">On</button><button data-v="" aria-pressed="${!on}">Off</button></div>`;
  const consent = on => o.sum ? `<div class="tile rows crewwrap"><div><span>${tr('Group Wrapped')}<small>${tr('After your holiday the group gets a Wrapped of your trip together. It uses your totals, like metres, runs and lunch. Only this group sees them.')}</small></span>${both(on, 'data-y')}</div></div>` : '';
  function join(g) {
    const been = g && list.find(x => g.ask ? x.j === g.j : x.g === g.g); if (g?.ask && asks.some(a => a.j === g.j)) { o.open(); draw(); return o.say('You already asked. Someone in the group has to let you in.'); } if (been) { o.open(); return open(been, true); }
    if (list.length > 11) return o.say('You’re in 12 groups. Leave one first.');
    o.sheet(g ? tr('Join {name}', { name: g.n }) : 'Start a group', `${field('cname', 'Your name', o.name?.() || last)}${g ? '' : field('cgroup', 'Name of the group', '', 'placeholder="For example: Family"')}${consent(true)}${PROMISE()}${o.extra?.(g) || ''}<div class="act"><button class="pill dark" data-c="go">${g?.ask ? 'Ask to join' : g ? 'Join' : 'Start'}</button></div>`, async e => {
      const y = e.target.closest('[data-y] button'); if (y) { for (const b of y.parentNode.children) b.setAttribute('aria-pressed', b === y); return; }
      if (!e.target.closest('[data-c=go]')) return; const name = val('cname'); if (!name) return document.getElementById('cname').focus(); const wrap = !!document.querySelector('#shbody [data-y] [data-v="1"][aria-pressed=true]');
      if (mine.h) return o.say('You asked for help in your group. Tap I’m OK there first.');
      if (g?.ask) return ask(g, name, wrap);
      const x = { ...(g || make(o.db, val('cgroup') || 'Ski group')), me: rnd(9), name, c: Math.floor(Math.random() * COL.length), share: true, wrap }; last = name; o.named?.(name); list.push(x); o.close(); o.open();
      open(x, list.length > 1); if (!g) invite();
    });
  }
  // Aankloppen: alleen je naam, je foto en je openbare sleutel gaan mee, op slot met de sleutel uit de link.
  let sending = false; async function ask(g, name, wrap) {
    if (sending) return; sending = true; const a = { db: g.db, j: g.j, i: g.i, n: g.n, rid: rnd(9), me: rnd(9), name, c: Math.floor(Math.random() * COL.length), wrap, t: now() }, p = o.photo?.()?.p;
    try { Object.assign(a, await o.io.pair()); await o.io.ask(a, { n: name, c: a.c, e: a.pk, ...(REAL.test(p || '') ? { f: p } : {}) }); } catch (e) { return o.say('That didn’t work. Check your connection and try again.'); } finally { sending = false; }
    last = name; o.named?.(name); asks.push(a); keep(); o.close(); o.open(); draw(); o.say(tr('Asked. Someone in {n} has to let you in.', { n: g.n })); knocker = setTimeout(knock, 2500);
  }
  // Al je groepen. Je deelt alleen met de groep die open staat.
  function groups() {
    o.sheet('My groups', `<p>You share with one group at a time: the one that’s open.</p>${list.map(g => `<button class="opt" data-g="${esc(g.g)}" aria-pressed="${g === cfg}"><i class="face" style="--c:${COL[g.c]}">${esc(ini(g.n))}</i><span>${esc(g.n)}<small>${g === cfg ? 'Open now' : `You’re ${esc(g.name)} here`}</small></span></button>`).join('')}<div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>`, e => {
      const b = e.target.closest('[data-g]'), c = e.target.closest('[data-c]')?.dataset.c; if (b) { o.close(); open(list.find(g => g.g === b.dataset.g), true); } if (c === 'new') start(); if (c === 'join') askLink();
    });
  }
  /* Het adres van de database: ingebouwd, van de webpagina, eerder bewaard, of één keer zelf geplakt. */
  const HOMEKEY = 'crewdb', kept = () => { try { const d = localStorage.getItem(HOMEKEY) || ''; return HOST.test(d) ? d : ''; } catch (e) { return ''; } };
  const setHome = d => { o.db = d; try { localStorage.setItem(HOMEKEY, d); } catch (e) { /* opslag vol: volgende keer opnieuw */ } };
  const address = s => { const m = /^(?:https:\/\/)?([a-z0-9.-]+\.(?:firebaseio\.com|firebasedatabase\.app))(?:[/?#].*)?$/i.exec((s || '').trim()), d = m && `https://${m[1].toLowerCase()}`; return d && HOST.test(d) ? d : ''; };
  async function lookup() {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
    try { const r = await fetch(o.web + 'home.json', { cache: 'no-store', signal: c.signal }), d = r.ok ? address((await r.json()).db) : ''; if (d) setHome(d); return r.ok || r.status === 404; } catch (e) { return false; } finally { clearTimeout(t); }
  }
  let asking = false;
  async function start() {
    if (o.db) return join(); if (asking) return; asking = true;
    const online = await lookup(); asking = false; if (!o.db && kept()) o.db = kept(); if (o.db) return join();
    if (!online && navigator.onLine === false) return o.say('You need internet to start a group.');
    o.sheet('Set up groups', `<p>Groups run on your own free Firebase database. You only do this once. Copy the address of your database and paste it here.</p>${field('chome', 'Database address', '', 'inputmode="url" placeholder="https://….firebasedatabase.app"').replace('maxlength="24"', 'maxlength="200"').replace('autocapitalize="words"', 'autocapitalize="none" autocorrect="off" spellcheck="false"')}<div class="act"><button class="pill dark" data-c="next">Next</button></div>`, async e => {
      if (!e.target.closest('[data-c=next]')) return; const d = address(val('chome')); if (!d) return o.say('That isn’t a database address. It ends with firebasedatabase.app.');
      const g = make(d, 'x'); g.me = rnd(9); try { await o.io.put(g, 'me', { n: 'x', c: 0, a: 0, p: [], h: 0, q: null }); await o.io.put(g, 'me', null).catch(() => {}); } catch (e) { return o.say('This database doesn’t answer. Check the address and the rules, then try again.'); }
      setHome(d); join();
    });
  }
  function askLink() {
    o.sheet('Join with a link', `<p>Copy the link a friend sent you and paste it here.</p>${field('clink', 'Link', '', 'inputmode="url"').replace('maxlength="24"', 'maxlength="1200"')}<div class="act"><button class="pill dark" data-c="next">Next</button></div>`, e => { if (!e.target.closest('[data-c=next]')) return; const g = parse(val('clink')); if (!g) return o.say('That link doesn’t work. Ask your friend to send it again.'); join(g); });
  }
  async function invite() {
    const c = cfg; try { await ready(c); } catch (e) { /* zie hieronder */ } if (cfg !== c) return; if (o.io.pair && !c.j) return o.say('That didn’t work. Check your connection and try again.'); const l = link(c, o.web);
    o.sheet('Invite friends', `<div id="asks"></div><div class="qr">${o.qr ? o.qr(l) : ''}</div><p>Let friends scan this, or send them the link. It also works without the app, in a browser. They ask to join, and anyone in the group can let them in.</p><div class="act"><button class="pill dark" data-c="send">Send link</button><button class="pill" data-c="copy">Copy link</button></div>`, e => {
      const b = e.target.closest('[data-c]'), c = b?.dataset.c; if (c === 'let' || c === 'no') return admit(b.dataset.r, c === 'let'); if (c === 'send') o.share(`Join my ski group: ${l}`); if (c === 'copy') navigator.clipboard?.writeText(l).then(() => o.say('Link copied.'), () => o.share(l));
    }); draw(); poll();
  }
  function more() {
    const all = Object.entries(data?.m || {}).length;
    o.sheet(cfg.n, `<div class="tile rows"><div><span>Share my location</span><div class="seg" data-s><button data-v="1" aria-pressed="${!!(cfg.share)}">On</button><button data-v="" aria-pressed="${!cfg.share}">Off</button></div></div></div>${consent(cfg.wrap)}<button class="opt" data-c="invite">${o.icon('plus')}<span>Invite friends<small>${all > 1 ? `${all} people in this group` : 'Only you so far'}</small></span></button>${others2().length ? `<button class="opt" data-c="crowd">${o.icon('people')}<span>${tr('People')}<small>${esc(others2().map(([, m]) => m.n.split(' ')[0]).join(', '))}</small></span>${o.icon('next')}</button>` : ''}<button class="opt" data-c="name">${o.icon('person')}<span>Change my name<small>${esc(cfg.name)}</small></span></button><button class="opt" data-c="leave">${o.icon('close')}<span>Leave this group<small>Your location is removed right away</small></span></button>`, e => {
      const s = e.target.closest('[data-s] button'), c = e.target.closest('[data-c]')?.dataset.c;
      if (s) { cfg.share = !!s.dataset.v; keep(); push(); o.changed(); draw(); more(); }
      const y = e.target.closest('[data-y] button'); if (y) { cfg.wrap = !!y.dataset.v; keep(); push(); draw(); more(); }
      if (c === 'invite') invite(); if (c === 'crowd') crowd();
      if (c === 'name' && o.profile) { o.close(); o.profile(); } else if (c === 'name') o.sheet('Your name', `${field('cname', 'Name', cfg.name)}<div class="act"><button class="pill dark" data-c="go">Save</button></div>`, e => { if (!e.target.closest('[data-c=go]') || !val('cname')) return; cfg.name = last = val('cname'); keep(); push(); o.close(); draw(); });
      if (c === 'leave') o.sheet('Leave this group?', `<p>Your friends in this group won’t see you anymore, and you won’t see them. You need the link to come back.</p><div class="act"><button class="pill" data-c="no">Stay</button><button class="pill dark" data-c="yes">Leave</button></div>`, async e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'no') o.close(); if (c === 'yes') { o.close(); await leave(); } });
    });
  }
  // Iedereen die erin zit, ook wie al lang niets stuurde.
  const others2 = () => Object.entries(data?.m || {}).filter(([id]) => id !== cfg?.me);
  function crowd() {
    o.sheet(tr('People'), others2().map(([id, m]) => `<div class="knock">${face(m)}<span><b>${esc(m.n)}</b><small>${esc(Lang.text(status(m, now()).t))}</small></span>${cfg.pk ? `<button class="pill" data-out="${esc(id)}">${tr('Remove')}</button>` : ''}</div>`).join('') + `<p class="hint">${tr('Everyone in the group can let people in and remove them.')}</p>`, e => {
      const id = e.target.closest('[data-out]')?.dataset.out, m = data?.m[id]; if (!m) return; const name = esc(m.n), old = others2().filter(([q, x]) => q !== id && !x.e).map(([, x]) => esc(x.n));
      o.sheet(tr('Remove {name}?', { name: m.n }), `<p>${tr('{name} can’t see this group anymore, and you don’t see {name}. The invitation you sent stops working.', { name })}</p>${old.length ? `<p>${tr('These people have an old version and have to ask to join again: {list}.', { list: old.join(', ') })}</p>` : ''}<div class="act"><button class="pill" data-c="no">${tr('Cancel')}</button><button class="pill dark" data-c="yes">${tr('Remove')}</button></div>`, async e => {
        const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'no') return crowd(); if (c !== 'yes' || sending) return; sending = true; let ok = false; try { ok = await expel(id); } finally { sending = false; }
        o.close(); o.say(ok ? tr('{name} is removed. Send a new invitation to add people.', { name: m.n }) : 'That didn’t work. Check your connection and try again.');
      });
    });
  }
  async function leave() { const c = cfg; list = list.filter(g => g !== c); cfg = null; data = null; sel = ''; mine = { q: null, h: 0 }; doors = []; keep(); clearTimeout(timer); o.changed(); draw(); o.say(`You left ${c.n}. Nobody sees you now.`); if (c.fv) o.io.put(c, 'face', null).catch(() => {}); await o.io.leave(c).catch(() => o.say('You left. Your last location disappears as soon as you have a connection.')); }
  function meetInfo() {
    const m = data?.meet; if (!m) return;
    o.sheet(m.at ? `Meet at ${hm(m.at)}` : 'Meeting point', `<p>${m.l ? `<b>${esc(m.l)}</b><br>` : ''}Set by ${esc(m.by)} at ${hm(m.t)}.</p><button class="pill dark wide" data-c="way">${o.icon('route')}${tr('Take me there')}</button><div class="act" style="margin-top:8px"><button class="pill" data-c="show">Show on map</button><button class="pill" data-c="gone">Remove</button></div>`, e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'way') { o.close(); o.way({ lat: m.lat, lon: m.lon, n: m.l || tr('the meeting point') }); } if (c === 'show') { o.close(); o.open(); o.map()?.view(m.lat, m.lon, Math.max(15, o.map().zoom()), { dy: (o.top() - box().offsetHeight) / 2, ms: 450 }); }
      if (c === 'gone') { o.close(); data.meet = null; draw(); o.io.put(cfg, 'meet', null).catch(() => o.say('That didn’t work. Check your connection and try again.')); }
    });
  }
  function setMeet() {
    let place = o.me() ? 'me' : 'map', when = 0; const T = [[0, 'No time'], [15, '15 min'], [30, '30 min'], [60, '1 hour']];
    /* Een eerlijke plek: een liftstation waar niemand lang naartoe hoeft. */
    let spots = null, picked = 0; const people = () => { const l = others().filter(([, m]) => at(m) && m.a && now() - at(m).t < 20 * 6e4).map(([, m]) => ({ n: m.n.split(' ')[0], lat: at(m).lat, lon: at(m).lon })), me = o.me(); return me ? [{ n: tr('You'), lat: me.lat, lon: me.lon }, ...l] : l; };
    const fair = () => place !== 'fair' ? '' : !spots ? `<p>${tr('Looking for a spot that’s close for everyone.')}</p>` : spots.list ? spots.list.map((x, i) => `<button class="opt" data-f="${i}" aria-pressed="${i === picked}"><span>${esc(x.n)}, ${tr(x.top ? 'top' : 'bottom')}<small>${people().map((p, k) => `${esc(p.n)} ${Math.max(1, Math.round(x.t[k] / 60))} min`).slice(0, 5).join(', ')}</small></span>${o.icon('save').replace('class="ic', 'class="tick ic')}</button>`).join('') : `<p>${tr(people().length < 2 ? 'For this, at least one friend has to share a location.' : 'No spot found that everyone can reach over pistes and lifts.')}</p>`;
    const html = () => `<h3>Where</h3><div class="seg wide" data-w><button data-v="fair" aria-pressed="${place === 'fair'}">${tr('Fair spot')}</button><button data-v="me" aria-pressed="${!!(place === 'me')}">Where I am</button><button data-v="map" aria-pressed="${!!(place === 'map')}">On the map</button></div>${fair()}<h3>When</h3><div class="seg wide" data-t>${T.map(([v, l]) => `<button data-v="${v}" aria-pressed="${!!(when === v)}">${l}</button>`).join('')}</div>${field('cplace', 'What’s there', document.getElementById('cplace')?.value, 'placeholder="For example: restaurant"').replace('maxlength="24"', 'maxlength="40"')}<div class="act"><button class="pill dark" data-c="set">Set meeting point</button></div>`;
    const go = () => o.sheet('Meet up', html(), async e => {
      const w = e.target.closest('[data-w] button'), t = e.target.closest('[data-t] button'); const f = e.target.closest('[data-f]'); if (f) { picked = +f.dataset.f; return go(); } if (w) { place = w.dataset.v; go(); if (place === 'fair' && !spots) { const p = people(); spots = p.length < 2 ? { fail: 'few' } : await o.fair(p).catch(() => ({ fail: 'none' })); if (place === 'fair' && document.querySelector('#shbody [data-w]')) go(); } return; } if (t) { when = +t.dataset.v; return go(); }
      if (!e.target.closest('[data-c=set]')) return; const me = o.me(); let q = me; if (place === 'fair') { const x = spots?.list?.[picked]; if (!x) return; q = { lat: x.lat, lon: x.lon, ele: x.ele }; if (!val('cplace')) document.getElementById('cplace').value = `${x.n}, ${tr(x.top ? 'top' : 'bottom')}`.slice(0, 40); } else if (place === 'map' || !me) { const c = center(); q = { lat: c.lat, lon: c.lng, ele: null }; }
      const at5 = when ? Math.ceil((now() + when * 6e4) / 3e5) * 3e5 : 0, m = { lat: +q.lat.toFixed(6), lon: +q.lon.toFixed(6), ele: Number.isFinite(q.ele) ? Math.round(q.ele) : null, at: at5, l: val('cplace'), by: cfg.name, t: now() };
      o.close(); try { await o.io.put(cfg, 'meet', m); (data ||= { m: {}, meet: null }).meet = m; draw(); o.say('Meeting point set. Your group sees it on the map.'); } catch (e) { o.say('That didn’t work. Check your connection and try again.'); }
    }); go();
  }
  // Het midden van het stuk kaart dat je nog ziet, boven de lijst.
  const center = () => { const m = o.map(), s = m.size(); return m.at(s.x / 2, (o.top() + s.y - box().offsetHeight) / 2); };
  const dms = (v, p, n) => { const a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60); return `${d}° ${m}′ ${((a - d) * 3600 - m * 60).toFixed(1)}″ ${v < 0 ? n : p}`; };
  /* Een hulpsein geeft alleen een melding bij wie nu zelf meet (of de pagina open heeft): een app die niet draait, kijkt niet.
     Zonder betaald Apple-account kunnen er geen meldingen van buitenaf komen. Dus zeggen we vooraf wie het krijgt. */
  function hears(all, t) { const on = [], off = []; for (const m of all) (m.a && at(m) && t - at(m).t <= FRESH ? on : off).push(m.n); return { on, off }; }
  const names = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '';
  const plea = me => `I need help. I’m here: https://www.google.com/maps?q=${me.lat.toFixed(5)},${me.lon.toFixed(5)} (${me.lat.toFixed(5)}, ${me.lon.toFixed(5)}${Number.isFinite(me.ele) ? `, ${Math.round(me.ele)} m altitude` : ''})`;
  function help() {
    const me = o.me(), h = hears(others().map(x => x[1]), now());
    o.sheet('Need help?', `<p>Hurt or in danger? Call first. Your group isn’t a rescue service.</p>${(o.sos?.(me) || [['112', '']]).map(([n, t], i) => `<a class="pill dark wide sosb" href="tel:${n}">${tr('Call {n}', { n })}${t ? `<small>${tr(t)}</small>` : ''}</a>`).join('')}${me ? `<p class="pos">${dms(me.lat, 'N', 'S')}<br>${dms(me.lon, 'E', 'W')}${Number.isFinite(me.ele) ? `<br>${Math.round(me.ele)} m altitude` : ''}</p>` : ''}`
      + `<ul class="facts">${h.on.length ? `<li><b>${esc(names(h.on))}</b> ${h.on.length > 1 ? 'get' : 'gets'} an alert, usually within a minute.</li>` : ''}${h.off.length ? `<li><b>${esc(names(h.off))}</b> ${h.off.length > 1 ? 'aren’t' : 'isn’t'} sharing now, and only ${h.off.length > 1 ? 'see' : 'sees'} it after opening the app. Send a message too.</li>` : ''}${h.on.length + h.off.length ? '' : '<li>Nobody else is in this group yet.</li>'}</ul>`
      + `<div class="act"><button class="pill dark" data-c="alert">Alert my group</button>${me ? '<button class="pill" data-c="text">Send a message</button>' : ''}</div>`, async e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'text') return o.share(plea(o.me() || me));
      if (c !== 'alert') return; o.close(); mine.h = now(); keep(); draw(); const ok = await o.io.set({ ...cfg, on: true, base: base(), now: true }).then(r => r !== false, () => false);
      const x = hears(others().map(x => x[1]), now()); o.say(!ok ? 'No connection yet. Your alert goes out as soon as you’re online.' : x.on.length ? `Sent. ${names(x.on)} ${x.on.length > 1 ? 'get' : 'gets'} an alert.` : 'Sent, but nobody in your group is sharing now. Send them a message too.');
    });
  }
  function tell() { o.sheet('Send a message', SAY.map(t => `<button class="opt" data-t="${esc(t)}"><span>${esc(t)}</span></button>`).join('') + '<p>Your group sees it next to your name for 20 minutes.</p>', e => { const b = e.target.closest('[data-t]'); if (!b) return; mine.q = [b.dataset.t, now()]; push(); o.close(); o.say('Sent to your group.'); }); }

  function init(opts) {
    o = opts; load();
    // De lijst met je vinger groter of kleiner maken: dicht, gewoon of hoog.
    Slide.drag(box(), 'y', e => {
      const el = box(), m = el.querySelector('.mates'); if (!cfg || !m || e.target.closest('.act, .sos, .knock')) return null; const inside = m.contains(e.target);
      let from = 0, size = [0, 0, 0], h = 0;
      return {
        ok: d => !inside || (d > 0 ? m.scrollTop <= 0 : !tall && m.scrollHeight > m.clientHeight + 4 && m.scrollTop <= 0),
        begin() { held = true; from = m.hidden ? 0 : m.offsetHeight; m.hidden = false; const full = m.scrollHeight, max = k => { el.classList.toggle('tall', k); return Math.min(full, parseFloat(getComputedStyle(m).maxHeight) || full); }; size = [0, max(false), max(true)]; m.style.maxHeight = 'none'; m.style.height = from + 'px'; },
        move(d) { h = Math.max(0, Math.min(size[2], from - d)); m.style.height = h + 'px'; o.map()?.el.style.setProperty('--foot', el.offsetHeight + 'px'); },
        end(d, v) {
          const want = h - v * 140, i = size.reduce((a, x, k) => Math.abs(x - want) < Math.abs(size[a] - want) - 1 ? k : a, 0); m.style.transition = 'height .22s ease-out'; m.style.height = size[i] + 'px';
          setTimeout(() => { held = false; flat = i === 0; tall = i === 2; m.removeAttribute('style'); m.hidden = flat; box()._h = ''; draw(); }, 230);
        }
      };
    });
    box().onclick = e => {
      const b = e.target.closest('[data-c],[data-id],[data-g]'); if (!b) return; if (b.dataset.id) return show(b.dataset.id); if (b.dataset.g) return open(list.find(g => g.g === b.dataset.g), true);
      ({ film: filmSheet, let: () => admit(b.dataset.r, true), no: () => admit(b.dataset.r, false), undo: () => { const a = asks.find(x => x.rid === b.dataset.r); if (!a) return; asks = asks.filter(x => x !== a); keep(); draw(); o.io.answer(a, a.rid, 'x').catch(() => {}); }, way: () => { const z = at(data?.m[sel]); if (z) o.way({ lat: z.lat, lon: z.lon, n: data.m[sel].n }); }, new: start, join: askLink, groups, more, invite, meet: setMeet, meetinfo: meetInfo, say: tell, help, ok: () => { mine.h = 0; push(); draw(); }, flat: () => { flat = !flat; tall = false; draw(); } })[b.dataset.c]?.();
    };
    if (cfg) { push(); poll(); } knock();
    document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (cfg) poll(); knock(); });
  }
  return {
    COL, escape: esc, address, cleanAsk, init, digest, together, tidy, hears, plea, parse, link, make, clean, status, where, news, dist, at, draw, fit,
    open() { shown = true; fitted = 0; moved = false; const m = o.map(); if (m && !m.crew) { m.crew = true; m.on('dragstart', () => { moved = true; }); } draw(); if (cfg) poll(); }, shut() { shown = false; const m = o.map(); m?.unpin('crew'); m?.el.style.removeProperty('--foot'); },
    invited(text) { const g = parse(text); if (!g) return false; o.open(); join(g); return true; },
    shareOn() { if (!cfg) return; cfg.share = true; push(); o.changed(); draw(); },
    // Met wie je op deze dag was, uit de stand die de iPhone bijhoudt.
    async company(t) { if (!cfg || !o.io.state) return null; let s = null; try { s = JSON.parse(await o.io.state() || 'null'); } catch (e) { return null; } if (s?.w?.day !== new Date(t).toDateString()) return null; const l = Object.values(s.w.p).filter(p => p.s >= 300).sort((a, b) => b.s - a.s).slice(0, 12); return l.length || s.w.m.length ? { list: l.map(p => [p.n, p.s, p.c]), met: s.w.m.length } : null; },
    // Een nieuwe naam of foto uit je profiel geldt meteen in al je groepen.
    rename(n) { if (n) { for (const g of list) g.name = n; last = n; } keep(); push(); sendFace(); draw(); },
    push, get color() { return COL[cfg?.c ?? 0]; }, get sharing() { return !!cfg?.share; }, get inGroup() { return !!cfg; }, get size() { return others().length; }
  };
})();
if (typeof module !== 'undefined') module.exports = Crew;
