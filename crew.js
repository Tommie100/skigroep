/* Je groep: wie meedoet, waar iedereen is, het verzamelpunt, berichten en hulp vragen.
   Draait in de app en op de webpagina voor Android. Het versturen zelf zit in `io`, dat per plek anders is.
   Op de webpagina is de groep een paneel over de kaart. In de app (`o.page`) is het een eigen pagina, en staan je vrienden op de gewone kaart. */
const Crew = (() => {
  const COL = ['#6a4fd6', '#0b7d87', '#a03a7d', '#1d3a7a', '#8a5a3c', '#2f7fd0', '#56687a', '#2b2f77'];
  const REAL = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{200,16000}$/;
  const SAY = ['On my way', 'Taking a break', 'Wait for me', 'Last run for me', 'Where are you?'];
  // Aan één iemand.
  const DIRECT = ['Wait for me!', 'I’m right behind you', 'Where are you?', 'On my way', 'See you at the lift'];
  // Wat stil blijft als je bij Settings de meldingen van vrienden uitzet. Hulp, een trefpunt en een vraag aan jou komen altijd.
  const QUIET = ['on', 'new', 'there', 'pic', 'back', 'vote', 'plan'];
  const PK = /^[A-Za-z0-9_-]{87}$/, SK = /^[A-Za-z0-9_-]{43}$/, ROOM = /^[A-Za-z0-9_-]{24}$/, DAY = 864e5;
  const FRESH = 180e3, LIVE = 25e3, GONE = 18 * 3600e3, NEAR = 75, rad = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';'), num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;

  /* ---------- Rekenen, zonder scherm ---------- */
  const dist = (a, b) => { const x = (b.lon - a.lon) * rad * Math.cos((a.lat + b.lat) / 2 * rad), y = (b.lat - a.lat) * rad; return Math.hypot(x, y) * 6371000; };
  const bearing = (a, b) => (Math.atan2((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * rad), b.lat - a.lat) / rad + 360) % 360;
  const hm = t => new Date(t).toLocaleTimeString(typeof Lang === 'undefined' ? 'en-GB' : Lang.locale, { hour: '2-digit', minute: '2-digit' });
  const at = m => { const q = m?.p?.[m.p.length - 1]; return q ? { t: q[0], lat: q[1], lon: q[2], ele: q[3] } : null; };
  const mins = ms => { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // Wat anderen sturen is invoer van buiten: alleen wat klopt blijft over.
  function clean(m) {
    if (!m || typeof m !== 'object') return null;
    const spots = v => (Array.isArray(v) ? v : []).filter(q => Array.isArray(q) && num(q[0], 1e12, 1e13) && num(q[1], -90, 90) && num(q[2], -180, 180)).slice(-12).map(q => [q[0], q[1], q[2], num(q[3], -500, 9000) ? q[3] : null]), p = spots(m.p), l = spots(m.l);
    return { n: String(m.n || 'Someone').slice(0, 24), c: Math.abs(Math.floor(+m.c || 0)) % COL.length, a: m.a ? 1 : 0, p, s: num(m.s, 1e12, 1e13) ? m.s : 0, b: num(m.b, 0, 100) ? Math.round(m.b) : null, h: num(m.h, 1e12, 1e13) ? m.h : 0, q: Array.isArray(m.q) && num(m.q[1], 1e12, 1e13) ? [String(m.q[0]).slice(0, 40), m.q[1], ...(/^[\w-]{4,40}$/.test(m.q[2] || '') ? [m.q[2]] : [])] : null, w: m.w ? 1 : 0, ...(num(m.v, 1e12, 1e13) ? { v: m.v } : {}), ...(l.length ? { l } : {}), ...(/^[a-z0-9]{6,14}$/.test(m.f || '') ? { f: m.f } : {}), ...(PK.test(m.e || '') ? { e: m.e } : {}), ...(typeof m.i === 'string' && m.i.length <= 480 && /^([a-z0-9]{8})+$/.test(m.i) ? { i: m.i } : {}), ...(cleanPact(m)), ...(m.y && typeof Wrap !== 'undefined' && Wrap.clean(m.y) ? { y: m.y } : {}) };
  }
  /* Afspreken: een stemming (k), je stem (z), dat je terug bent (d), een plan voor een andere dag (j) en een vraag aan iemand (u). Zie pact.js. */
  const spot3 = (la, lo, e) => num(la, -90, 90) && num(lo, -180, 180) ? { lat: la, lon: lo, ele: num(e, -500, 9000) ? e : null } : {};
  function cleanPact(m) {
    const x = {}, ms = v => num(v, 1e12, 1e13), k = m.k, j = m.j;
    if (k && ms(k.t) && Array.isArray(k.c) && k.c.length > 1 && k.c.length < 5 && k.c.every(c => Array.isArray(c) && String(c[0] || '').trim())) x.k = { t: k.t, at: ms(k.at) ? k.at : 0, c: k.c.map(c => ({ l: String(c[0]).slice(0, 40), ...spot3(c[1], c[2], c[3]) })) };
    if (Array.isArray(m.z) && ms(m.z[0]) && Number.isInteger(m.z[1]) && num(m.z[1], 0, 3)) x.z = [m.z[0], m.z[1]];
    if (ms(m.d)) x.d = m.d; if (Array.isArray(m.u) && /^[\w-]{4,40}$/.test(m.u[0]) && ms(m.u[1])) x.u = [m.u[0], m.u[1]];
    if (j && ms(j.t)) { if (j.x) x.j = { t: j.t, x: 1 }; else if (ms(j.at)) x.j = { t: j.t, at: j.at, l: String(j.l || '').slice(0, 40), ...spot3(j.la, j.lo, j.e) }; }
    return x;
  }
  // De stemming die nu loopt: de nieuwste, tot vlak na de afgesproken tijd, en niet meer als er al een trefpunt uit kwam.
  function ballot(m, meet, t) {
    let b = null; for (const [id, p] of Object.entries(m)) { const k = p.k; if (k && t < (k.at ? k.at + 12e5 : k.t + 3 * 36e5) && meet?.o !== k.t && (!b || k.t > b.t)) b = { ...k, by: id, n: p.n }; } if (!b) return null;
    b.v = b.c.map(() => []); for (const [id, p] of Object.entries(m)) if (p.z?.[0] === b.t) b.v[p.z[1]]?.push({ id, n: p.n, c: p.c, ...(p.f ? { f: p.f } : {}) }); return b;
  }
  // Het laatste plan dat iemand maakte, tot een half uur na de tijd. Haalt iemand het weg, dan is dat ook een laatste plan.
  function scheme(m, t) { let b = null; for (const [id, p] of Object.entries(m)) if (p.j && (!b || p.j.t > b.t)) b = { ...p.j, by: id, n: p.n }; return b && !b.x && t < b.at + 18e5 ? b : null; }
  const today = (a, t) => !!a && new Date(a).toDateString() === new Date(t).toDateString();
  // Wie er vandaag op pad was, en wie al zei dat hij terug is.
  function homes(m, t) { const back = [], out = []; for (const [id, p] of Object.entries(m)) { const x = { id, n: p.n }; if (today(p.d, t)) back.push(x); else if (p.a || today(at(p)?.t, t)) out.push(x); } return { back, out }; }
  function cleanMeet(m) { return m && num(m.lat, -90, 90) && num(m.lon, -180, 180) && num(m.t, 1e12, 1e13) ? { lat: m.lat, lon: m.lon, ele: num(m.ele, -500, 9000) ? m.ele : null, at: num(m.at, 1e12, 1e13) ? m.at : 0, l: String(m.l || '').slice(0, 40), by: String(m.by || 'Someone').slice(0, 24), t: m.t, ...(num(m.o, 1e12, 1e13) ? { o: m.o } : {}) } : null; }
  function status(m, now) {
    const z = at(m); if (!m.h && today(m.d, now) && (!m.a || !z || now - z.t > FRESH || m.s)) return { k: 'back', t: `Back since ${hm(m.d)}` };
    if (!m.a || !z) return { k: m.h ? 'help' : 'off', t: m.h ? 'Needs help' : 'Not sharing now' };
    const age = now - z.t; if (m.h) return { k: 'help', t: age > FRESH ? `Needs help, seen ${mins(age)} ago` : 'Needs help' };
    if (age > FRESH) return { k: 'old', t: `Last seen ${mins(age)} ago` };
    if (m.s && now - m.s > 120e3) return { k: 'still', t: `Stopped ${mins(now - m.s)}` };
    const a = m.p[0], sec = (z.t - a[0]) / 1000, v = sec >= 15 && a[3] != null && z.ele != null ? (z.ele - a[3]) / sec : 0;
    return v > .5 ? { k: 'up', t: 'Going up' } : v < -.5 ? { k: 'ski', t: 'Skiing down' } : { k: 'move', t: 'Moving' };
  }
  // Gedeelde foto's: bij iemand staan alleen de nummers, van acht tekens. De foto's zelf staan los; zie roll.js.
  const shots = m => (m?.i || '').match(/.{8}/g) || [];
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
      const had = shots(b), fresh = shots(m).filter(x => !had.includes(x)).length; if (fresh) o.push({ k: 'pic', id, t: tr(fresh === 1 ? '{name} shared a photo.' : '{name} shared {n} photos.', { name: m.n, n: fresh }) });
      if (m.d && m.d !== b.d && today(m.d, z?.t > m.d ? z.t : m.d)) o.push({ k: 'back', id, t: tr('{name} is back.', { name: m.n }) });
      if (m.k && m.k.t !== b.k?.t) o.push({ k: 'vote', id, t: tr('{name} asks where to have lunch.', { name: m.n }) });
      if (m.j && !m.j.x && m.j.t !== b.j?.t) o.push({ k: 'plan', id, t: tr('{name} made a plan for tomorrow: {t}', { name: m.n, t: hm(m.j.at) }) });
      if (m.u && m.u[0] === mine && m.u[1] !== b.u?.[1]) o.push({ k: 'where', id, t: tr('{name} asks where you are.', { name: m.n }) });
      if (m.q && m.q[1] !== b.q?.[1] && (!m.q[2] || m.q[2] === mine)) o.push({ k: 'say', id, t: `${m.n}: ${tr(m.q[0])}`, ...(m.q[2] ? { to: 1 } : {}) });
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
  // Kijkt er nu iemand naar de kaart van de groep? Alleen dan gaat je telefoon live.
  const awaited = (d, me, t) => Object.entries(d.m).some(([id, m]) => id !== me && m.v && Math.abs(t - m.v) < 90e3);
  const isLive = (m, t) => !!(m.a && m.l && at(m) && t - at(m).t < LIVE);
  /* Live meebewegen. De punten komen in pakketjes van een paar seconden binnen. Het teken rijdt daar in het echte tempo overheen, een paar
     seconden achter, zodat er altijd nog wat weg voor ligt. Zo staat het niet stil en springt het niet, en volgt het de echte bochten.
     Loopt het ver achter, zoals bij het begin, dan haalt het in over de weg die iemand echt aflegde. */
  function glider() {
    let q = [], s0 = 0, t0 = 0, rate = 0, gap = 5000, last = 0; const SOFT = 3000, end = () => q[q.length - 1][0];
    // Raakt de weg op, bijvoorbeeld door slecht bereik, dan rolt het zacht uit in plaats van ineens stil te staan.
    const when = t => { const left = end() - s0, go = rate * (t - t0); return go <= left - SOFT ? s0 + go : end() - Math.min(left, SOFT) * Math.exp(-(go - Math.max(0, left - SOFT)) / SOFT); };
    return {
      feed(list, t) {
        const add = list.filter(p => !q.length || p[0] > end() + 300).sort((a, b) => a[0] - b[0]); if (!add.length) return; const s = q.length ? when(t) : add[Math.max(0, add.length - 4)][0];
        if (last) gap = gap * .6 + Math.max(2000, Math.min(15000, t - last)) * .4; last = t; q = q.concat(add); const from = end() - s > 150e3 ? end() - 8000 : s; q = q.filter((p, i) => i > q.length - 80 && (p[0] > from - 20e3));
        // Zoveel weg ligt er nog voor je. Een beetje te veel of te weinig? Dan iets sneller of langzamer dan echt, zodat je het niet ziet.
        const left = end() - from, want = gap * 1.25; s0 = from; t0 = t; rate = left > 35e3 ? left / (gap * 1.15) : Math.max(.55, Math.min(1.9, 1 + (left - want) / 9000));
      },
      at(t) { if (!q.length) return null; const s = when(t); let i = q.length - 1; while (i > 0 && q[i - 1][0] >= s) i--; const b = q[i], a = q[i - 1] || b, f = b[0] > a[0] ? Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0]))) : 1; return { t: s, lat: a[1] + (b[1] - a[1]) * f, lon: a[2] + (b[2] - a[2]) * f }; },
      busy: t => q.length > 0 && rate > 0 && end() - when(t) > 60
    };
  }
  // Voor het Swift-deel, dat dit zonder scherm gebruikt om meldingen te maken.
  function digest(oldText, newText, me, spot, units) {
    const open = t => { try { return JSON.parse(t); } catch (e) { return null; } }, r = open(newText) || {}, m = {}; for (const k in r.m || {}) m[k] = open(r.m[k]);
    const d = tidy({ m, meet: r.meet ? open(r.meet) : null }, now()); o ||= { miles: () => units?.d === 'mi', feet: () => units?.h === 'ft' };
    const at1 = spot?.lat != null ? spot : null, body = z => { const w = where(at1, z); return w ? `${tr('{n} away', { n: far(w.d) })}${w.dz == null ? '' : `, ${high(w.dz)}`}.` : tr('Open Skitracker to see where.'); };
    const mute = units?.f === '0' ? QUIET : [], list = news(oldText ? open(oldText) : null, d, me).filter(x => !mute.includes(x.k)).map(x => ({ ...x, ...(x.k === 'on' ? { b: tr('Share where you are too, so you can find each other.') } : x.k === 'pic' ? { b: tr('Open your group to see and keep them.') } : x.k === 'vote' ? { b: tr('Open your group to vote.') } : x.k === 'where' ? { b: tr('Open your group to share your location.') } : x.to ? { b: tr('Only to you.') } : x.k === 'help' ? { b: body(at(d.m[x.id])) } : x.k === 'meet' ? { b: `${d.meet.at ? tr('Meet at {t}', { t: hm(d.meet.at) }) + '. ' : ''}${d.meet.l ? d.meet.l + ', ' : ''}${body(d.meet)}` } : {}) }));
    // Wie wil meedoen. Dat meld je ook als je net begint te kijken, want anders staat iemand voor niets te wachten. Is er deze keer niet
    // aan de deur gekeken, dan blijft staan wie er al gemeld was; anders komt dezelfde melding nog een keer.
    const had = (oldText && open(oldText)?.r) || [], q = Object.entries(r.ask || {}).map(([id, t]) => [id, cleanAsk(open(t))]).filter(x => x[1]);
    for (const [id, a] of q) if (!had.includes(id)) list.push({ k: 'ask', id, t: tr('{name} wants to join your group.', { name: a.n }), b: tr('Tap to let them in.') });
    const live = awaited(d, me, now()); for (const x of Object.values(d.m)) { delete x.l; delete x.v; }
    return JSON.stringify({ state: JSON.stringify({ ...d, r: r.ask ? q.map(x => x[0]) : had, w: together(oldText ? open(oldText) : null, d, me, at1, now()) }), news: list, live });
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
    } catch (e) { return shortCode(text); }
  }
  /* ---------- De korte link ----------
     .../#Ski-friends-k7qm-x2dp-9rtv. De twaalf tekens zijn een code van zestig bits, gemaakt uit de sleutel van de groep, dus voor iedereen in
     de groep dezelfde. Uit die code volgen een kamer in de database en een sleutel; daar ligt, versleuteld, de gewone uitnodiging. Raden
     heeft geen zin: per poging moet je vijftigduizend keer rekenen, en ook dan moet iemand uit de groep je nog binnenlaten. */
  const ABC = '0123456789abcdefghjkmnpqrstvwxyz', CARD = 'link0001';
  const KS = [], H0 = []; for (let n = 2; KS.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (!p) continue; const f = x => (x - Math.floor(x)) * 4294967296 | 0; if (H0.length < 8) H0.push(f(n ** .5)); KS.push(f(Math.cbrt(n))); }
  function sha256(b) {
    const n = b.length, L = (n + 72 >> 6) << 6, m = new Uint8Array(L), v = new DataView(m.buffer), h = Int32Array.from(H0), w = new Int32Array(64); m.set(b); m[n] = 128; v.setUint32(L - 4, n * 8);
    for (let o = 0; o < L; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4); for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0; }
      let [a, b, c, d, e, f, g, k] = h; for (let i = 0; i < 64; i++) { const t = k + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + KS[i] + w[i] | 0, u = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0; k = g; g = f; f = e; e = d + t | 0; d = c; c = b; b = a; a = t + u | 0; }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    }
    const q = new Uint8Array(32), z = new DataView(q.buffer); h.forEach((x, i) => z.setInt32(i * 4, x)); return q;
  }
  const bytes = t => Uint8Array.from(t, c => c.charCodeAt(0)), b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Van de code naar de kamer en de sleutel.
  function porchOf(code) { let k = sha256(bytes('skitracker link ' + code)); for (let i = 0; i < 5e4; i++) k = sha256(k); const of = t => b64u(sha256(Uint8Array.from([...k, ...bytes(t)]))); return { j: of('room').slice(0, 24), i: of('ask') }; }
  const codeOf = secret => { const b = Uint8Array.from(atob(secret.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); let s = '', v = 0, n = 0; for (const x of b) { v = v << 8 | x; n += 8; while (n >= 5 && s.length < 12) { s += ABC[v >>> n - 5 & 31]; n -= 5; } v &= (1 << n) - 1; } return s; };
  const slug = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
  const shortLink = (code, n, web) => `${web}#${[slug(n), ...code.match(/.{4}/g)].filter(Boolean).join('-')}`;
  // Een code mag ook los overgetikt worden. Een o is dan een nul, en een i of l een een.
  function shortCode(text) {
    const t = String(text || '').trim(), q = /#([^\s#]{12,80})/.exec(t)?.[1] ?? (t.length < 60 ? t.replace(/\s+/g, '-') : ''), m = /^(.*?)-?([0-9a-z]{4})-?([0-9a-z]{4})-?([0-9a-z]{4})$/i.exec(q); if (!m) return null;
    const code = (m[2] + m[3] + m[4]).toLowerCase().replace(/o/g, '0').replace(/[il]/g, '1'); return [...code].every(c => ABC.includes(c)) ? { short: code, n: m[1].replace(/-+/g, ' ').trim().slice(0, 24) || 'Ski group' } : null;
  }
  const make = (db, n) => ({ db, g: rnd(18), k: rnd(32), n });

  /* ---------- Scherm ---------- */
  let X = null; // pact.js: stemmen, plan, terug en vragen
  // list zijn al je groepen, cfg is de groep die open staat. Alleen daarmee deel je je plek.
  let o, list = [], cfg = null, last = '', data = null, got = 0, bad = 0, busy = false, timer = 0, sel = '', shown = false, fitted = 0, moved = false, snug = 0, flat = false, tall = false, held = false, mine = { q: null, h: 0 }, asks = [], doors = [], met = new Set(), knocker = 0, looked = 0, doorAt = 0, chase = '', rolling = 0, openAt = 0, mapped = false, goal = null; const glide = new Map();
  // Hoeveel van de kaart onderaan bedekt is.
  const foot = () => o.page ? o.foot() : box().offsetHeight;
  const box = () => o.box, key = 'crew', now = () => Date.now();
  const whole = g => g && typeof g === 'object' && HOST.test(g.db) && g.g && g.k && g.me && g.name;
  function load() {
    let v = null; try { v = JSON.parse(localStorage.getItem(key)); } catch (e) { /* leeg of kapot */ }
    list = (Array.isArray(v?.list) ? v.list : v?.g ? [v] : []).filter(whole); last = v?.name || list[0]?.name || ''; cfg = list.find(g => g.g === (v?.at ?? v?.g)) || null;
    mine = { q: v?.mine?.q || null, h: v?.mine?.h || 0, ...pact(v?.mine) }; asks = (Array.isArray(v?.asks) ? v.asks : []).filter(a => a && HOST.test(a.db) && ROOM.test(a.j) && SK.test(a.i) && SK.test(a.sk) && PK.test(a.pk) && a.rid && a.name);
  }
  // Wat je zelf met de groep afsprak. Oude dingen gaan niet meer mee.
  const pact = v => { const t = now(), o = {}; if (!v) return o; if (v.k && t < (v.k.at ? v.k.at + 12e5 : v.k.t + 108e5)) o.k = v.k; if (v.z && t - v.z[0] < DAY) o.z = v.z; if (v.d && today(v.d, t) && !(o_on() > v.d)) o.d = v.d; if (v.j && t < (v.j.x ? v.j.t + 3 * DAY : v.j.at + 18e5)) o.j = v.j; if (v.u && t - v.u[1] < 2 * 36e5) o.u = v.u; if (v.no) o.no = v.no; return o; };
  // Begin je na 'terug' toch weer te meten, dan ben je niet meer terug.
  const o_on = () => o?.since?.() || 0;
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
  const others = () => Object.entries(data?.m || {}).filter(([id, m]) => id !== cfg?.me && !(at(m) && now() - at(m).t > GONE && !m.h));
  const everyone = () => ({ ...Object.fromEntries(others()), ...(cfg ? { [cfg.me]: { ...(data?.m?.[cfg.me] || { p: [], a: 0 }), ...cleanPact(sendPact()), n: cfg.name, c: cfg.c, me: 1, a: o.on() ? 1 : 0, ...(cfg.fv ? { f: cfg.fv } : {}) } } : {}) });
  const base = () => ({ n: cfg.name, c: cfg.c, q: mine.q && now() - mine.q[1] < 20 * 6e4 ? mine.q : null, h: mine.h, ...(cfg.fv ? { f: cfg.fv } : {}), ...(cfg.pk ? { e: cfg.pk } : {}), ...(cfg.pix?.length ? { i: cfg.pix.map(x => x.i).join('') } : {}), ...(cfg.wrap && o.sum?.() ? { y: o.sum() } : {}), ...(now() - looked < 90e3 ? { v: looked } : {}), ...sendPact() });
  const sendPact = () => { const { no, ...x } = pact(mine); return x; };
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
        await ready(c).catch(() => {});
        // De deur hoeft niet elke keer.
        const door = c.j && o.io.asks && (porch() || now() - doorAt > 45e3); if (door) doorAt = now();
        const [r, q] = await Promise.all([o.io.read(c), door ? o.io.asks(c).catch(() => null) : null]), d = tidy(r, now()); if (cfg !== c) return;
        if (r.x && typeof r.x === 'object') return void await follow(c, r.x); if (q) knocks(c, q);
        for (const x of news(data, d, cfg.me)) { if (o.mute?.(x.k)) continue; o.tap(); if (x.k === 'on' && !o.on()) o.say(x.t + '.', tr('Share too'), o.join); else if (x.k === 'pic') o.say(x.t, o.pics ? 'Show' : '', () => o.pics()); else if (x.k === 'where') o.say(x.t, tr('Share'), () => { o.on() ? shareOn() : o.join ? o.join() : shareOn(); }); else if (x.k === 'vote' || x.k === 'plan') o.say(x.t, shown ? '' : 'Show', () => o.open()); else if (x.k === 'back') o.say(x.t); else if (x.to) o.say(x.t, tr('Reply'), () => tell(x.id)); else o.say(x.t, x.id && at(d.m[x.id]) ? 'Show' : '', () => show(x.id)); }
        const was = data?.m || {}, plan0 = data && scheme(everyone(), now())?.t; data = d; if (plan0 !== scheme(everyone(), now())?.t) o.planned?.(); got = now(); bad = 0; faces(c, d);
        for (const [id, m] of others()) {
          if (!m.a) { glide.delete(id); continue; } const y = at(was[id]), z = at(m); if (!z || !glide.has(id) && !isLive(m, now())) continue;
          // Het begin van live: vertrek waar het teken nu staat.
          if (!glide.has(id)) { glide.set(id, glider()); if (y && z.t - y.t < 150e3) glide.get(id).feed([[y.t, y.lat, y.lon]], now() - 1); }
          glide.get(id).feed([...m.p.filter(q => !m.l || q[0] < m.l[0][0]), ...(m.l || [])], now());
        }
        // Laat de anderen weten dat je kijkt; dan versturen hun telefoons hun plek vaker.
        if (watching() && !document.hidden && now() - looked > 35e3 && others().some(([, m]) => m.a)) { looked = now(); push(); }
        sendFace(); o.synced?.(); if (movie() === 'ready') o.keepsake?.({ n: c.n, l: stars() });
      } catch (e) { if (cfg === c) bad++; } finally { busy = false; if (cfg !== c) setTimeout(poll, 0); }
      if (cfg !== c) return;
      draw();
    }
    if (document.hidden && o.asleep) return; timer = setTimeout(poll, document.hidden ? 60000 : porch() ? 3500 : shown || mapped ? pulse() : 45000);
  }

  // Hoe vaak kijken met de kaart open: snel als er iemand live is of dat zo kan worden, anders rustig.
  /* Kijkt er iemand mee, dan sturen de telefoons van de anderen hun plek veel vaker, en dat kost hun batterij. In de app staat iedereen op de
     gewone kaart; daarom telt het pas als je iemand volgt of als er echt een vriend in beeld is. */
  const watching = () => { if (!o.page) return shown; const m = o.map(); return mapped && !!m && others().some(([id, x]) => { const z = at(x); return x.a && z && (id === chase || m.sees(z.lat, z.lon)); }); };
  const pulse = () => { const l = others().filter(([, m]) => m.a); return l.some(([, m]) => isLive(m, now())) ? 2500 : l.length && now() - openAt < 120e3 ? 4000 : 12000; };
  // Je kijkt niet meer: dat meteen zeggen, want dan kunnen de telefoons van de anderen weer slapen.
  const unwatch = () => { clearTimeout(rolling); rolling = 0; if (looked) { looked = 0; push(); } };
  function roll() {
    clearTimeout(rolling); rolling = 0; const map = o.map(), t = now(); if (!(o.page ? mapped : shown) || !map || document.hidden) return; let more = false;
    for (const [id, g] of glide) { const p = g.at(t); if (!p) continue; map.nudge('crew.' + id, p.lat, p.lon); if (g.busy(t)) more = true; if (id === chase && !held && t - lastPan > 1100 && !(map.touched > chaseAt) && !map.sees(p.lat, p.lon, [o.top() + 70, 80, (flat && !o.page ? 150 : foot()) + 60, 80])) { lastPan = t; map.view(p.lat, p.lon, map.zoom(), { dy: (o.top() - foot()) / 2, ms: 900 }); } }
    if (more) rolling = setTimeout(roll, 66);
  }
  let lastPan = 0, chaseAt = 0;

  /* ---------- Binnenlaten en eruit zetten ----------
     Iedereen heeft een eigen sleutelpaar (sk, pk). Met het openbare deel pakt een ander iets in dat alleen jij kunt openen: de sleutel van de
     groep als je wordt toegelaten, of de nieuwe sleutel als er iemand uit is gezet. Het rekenen zelf zit in `io`. */
  async function ready(g) {
    if (!o.io.pair || g.pk && g.j) return; if (!g.pk) Object.assign(g, await o.io.pair());
    if (!g.j) { const j = await o.io.derive(g.k, 'room'), i = await o.io.derive(g.k, 'ask'); g.j = j.slice(0, 24); g.i = i; } keep();
  }
  // De korte link van deze groep. Ligt de uitnodiging er nog niet, dan wordt hij nu neergelegd. Lukt dat niet, dan is er altijd nog de lange.
  // Kent de webpagina de korte link al? Een oude pagina zou er niets mee kunnen; dan blijft het de lange.
  let modern = false; const knows = async () => { if (modern) return true; const r = await fetch(o.web + 'home.json', { cache: 'no-store' }); return modern = r.ok && (await r.json()).s === 1; };
  async function brief(c) {
    if (c.db !== o.db || !o.io.asks || !c.j || !await knows()) return ''; if (c.s) return c.s; const code = codeOf(await o.io.derive(c.k, 'link')), r = { db: c.db, ...porchOf(code) }, old = (await o.io.asks(r)).find(x => x.id === CARD);
    if (old?.v?.j !== c.j) { if (old) return ''; await o.io.ask({ ...r, rid: CARD }, { j: c.j, i: c.i, n: c.n }); } c.s = code; keep(); return code;
  }
  // Iemand kwam binnen met een korte link: zoek de uitnodiging erbij.
  async function find(q) {
    o.sheet(tr('Join {name}', { name: q.n }), `<p>${tr('Looking up the invitation.')}</p>`); const oops = t => { o.close(); o.say(t); };
    try { if (!o.db) await lookup(); if (!o.db) throw Error('db'); const r = { db: o.db, ...porchOf(q.short) }, v = (await o.io.asks(r)).find(x => x.id === CARD)?.v; if (!v || !ROOM.test(v.j) || !SK.test(v.i)) return oops('That link doesn’t work. Ask your friend to send it again.'); join({ ask: true, db: o.db, j: v.j, i: v.i, n: String(v.n || q.n).slice(0, 24) }); } catch (e) { oops('That didn’t work. Check your connection and try again.'); }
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
  // Net toegelaten, maar hun telefoon heeft zich nog niet gemeld: dan staan ze er al wel, zodat je weet dat het gelukt is.
  let let_in = []; const soonRows = () => { const here = others().map(([, m]) => m.n); let_in = let_in.filter(q => now() - q.t < 10 * 6e4 && !here.includes(q.n)); return let_in.map(q => `<div class="mate k-off"><i class="face dim${q.f ? ' photo' : ''}" style="--c:${COL[q.c]}${q.f ? `;background-image:url(${q.f})` : ''}">${esc(ini(q.n))}</i><span><b>${esc(q.n)}</b><small>${tr('Let in. Waiting for their phone.')}</small></span></div>`).join(''); };
  async function admit(rid, yes) {
    const c = cfg, q = doors.find(x => x.id === rid); if (!c || !q || q.busy) return; q.busy = true; draw();
    try {
      await o.io.answer(c, rid, await o.io.wrap(q.e, JSON.stringify(yes ? { g: c.g, k: c.k, n: c.n } : { no: 1 }), `join/${c.j}/${rid}`));
      o.tap(true); o.say(tr(yes ? '{name} is let in.' : '{name} is refused.', { name: q.n })); doors = doors.filter(x => x !== q); if (yes) { let_in.push({ n: q.n, c: q.c, f: q.f, t: now() }); setTimeout(poll, 4000); }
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
    const c = cfg, all = data?.m, who = all?.[id]; if (!who || !c.pk) return false; const n = make(c.db, c.n), x = { ...c, g: n.g, k: n.k }; delete x.j; delete x.i; delete x.s; delete x.fv; await ready(x);
    const stay = Object.entries(all).filter(([q, m]) => q !== id && q !== c.me && m.e), to = {}, clear = g => Promise.all([...stay.map(s => s[0]), c.me].map(q => o.io.put({ ...g, me: q }, 'me', null).catch(() => {})));
    try {
      await Promise.all(stay.map(async ([q, m]) => { to[q] = await o.io.wrap(m.e, JSON.stringify([x.g, x.k]), `move/${c.g}/${q}`); await o.io.put({ ...x, me: q }, 'me', m); }));
      if (data.meet) await o.io.put(x, 'meet', data.meet); await o.io.put(c, 'x', { by: c.name, out: id, n: who.n, to });
    } catch (e) { clear(x); setTimeout(poll, 0); return false; }
    o.moving?.(c, x); settle(c, x, Object.fromEntries(Object.entries(all).filter(([q]) => q !== id))); clear(c); for (const [k, q] of [['me', id], ['face', id], ['face', c.me]]) o.io.put({ ...c, me: q }, k, null).catch(() => {}); return true;
  }
  // Verder in de nieuwe groep, met alles wat je al had.
  function settle(c, x, m) { list = list.map(g => g === c ? x : g); if (cfg === c) { cfg = x; doors = []; if (data) data = { ...data, m: m || data.m }; push(); setTimeout(poll, 0); o.changed(); } keep(); draw(); }
  async function follow(c, v) {
    const t = v.to?.[c.me], q = typeof t === 'string' && c.sk ? json(await o.io.unwrap(c, t, `move/${c.g}/${c.me}`).catch(() => '')) : null, who = { by: String(v.by || '').slice(0, 24), name: String(v.n || '').slice(0, 24), n: c.n };
    if (Array.isArray(q) && /^[A-Za-z0-9_-]{22,40}$/.test(q[0]) && SK.test(q[1])) { const x = { ...c, g: q[0], k: q[1] }; delete x.j; delete x.i; delete x.s; delete x.fv; await ready(x).catch(() => {}); if (data) delete data.m[v.out]; o.moving?.(c, x); settle(c, x); o.io.put(c, 'me', null).catch(() => {}); if (c.fv) o.io.put(c, 'face', null).catch(() => {}); return o.say(tr('{by} removed {name} from the group.', who)); }
    list = list.filter(g => g !== c); if (cfg === c) { cfg = null; data = null; sel = ''; doors = []; mine = { q: null, h: 0 }; clearTimeout(timer); } keep(); o.close(); o.changed(); draw(); o.io.leave(c).catch(() => {});
    o.say(tr(v.out === c.me ? 'You’re no longer in {n}. Nobody there sees you now.' : '{n} has a new invitation. Ask a friend for the link.', who));
  }

  // Een bericht aan een ander laat je met rust.
  const heard = m => m.q && (!m.q[2] || m.q[2] === cfg?.me);
  function row([id, m], me) {
    const s = status(m, now()), z = at(m), w = where(me, z), old = s.k === 'old' || s.k === 'off', says = heard(m) && now() - m.q[1] < 20 * 6e4, live = isLive(m, now());
    // Nog niet live? Dan staat erbij hoe oud de plek is, zodat je weet wat je ziet.
    const ago = !live && !old && !m.h && s.k !== 'still' && s.k !== 'back' && z && now() - z.t > 45e3 ? ', ' + tr('{n} ago', { n: mins(now() - z.t) }) : '';
    return `<button class="mate k-${s.k}" data-id="${esc(id)}">${face(m, old ? 'dim' : '')}<span><b>${esc(m.n)}</b><small>${live ? `<u class="live">${tr('Live')}</u>` : ''}${esc(says && !m.h ? `“${tr(m.q[0])}”` : Lang.text(s.t))}${ago}${m.b != null && !old && s.k !== 'back' ? `, ${m.b}%` : ''}</small></span>${s.k === 'off' && X ? `<em class="askme">${tr(X.asked(id) ? 'Asked' : 'Ask')}</em>` : w && s.k !== 'off' && !(s.k === 'back' && !m.a) ? `<em><b>${far(w.d)}<svg viewBox="0 0 16 16" style="transform:rotate(${Math.round(w.b)}deg)"><path d="M8 2l4.500 11L8 10.500 3.500 13z" fill="currentColor"/></svg></b><small>${w.dz == null ? '' : high(w.dz)}</small></em>` : ''}</button>`;
  }
  const pickRow = g => `<button class="mate" data-g="${esc(g.g)}"><i class="face" style="--c:${COL[g.c]}">${esc(ini(g.n))}</i><span><b>${esc(g.n)}</b><small>You’re ${esc(g.name)} here</small></span></button>`;
  // Wie doen er mee aan de groepsfilm? Jijzelf ook, als je dat aan hebt staan.
  const stars = () => { const l = Object.entries(data?.m || {}).filter(([id, m]) => id !== cfg?.me && m.y).map(([, m]) => ({ n: m.n, c: m.c, y: m.y })), y = cfg?.wrap && o.sum?.(); return y ? [{ n: cfg.name, c: cfg.c, y, me: true }, ...l] : l; };
  // Pas na de vakantie: eerder is er nog niets om op terug te kijken.
  const movie = () => { if (!o.over?.()) return ''; const l = stars(); return cfg?.wrap && o.film?.(l, cfg.n, true) ? 'ready' : l.length || cfg?.wrap ? 'wait' : ''; };
  function filmSheet() {
    const l = stars(); if (cfg.wrap && o.film(l, cfg.n)) { cfg.saw = now(); keep(); return; } o.sheet(tr('Your group recap'), `<p>${tr('Your trip together: who skied the most with whom, who had the longest lunch, and a prize for everyone. No prize for speed.')}</p><ul class="facts"><li>${tr('It uses your totals of this trip: metres, runs, lifts, lunch, and who you were with. Only this group can read them.')}</li><li>${cfg.wrap ? l.length > 1 ? tr('Your trips don’t overlap yet.') : tr('You’re in. It’s ready as soon as a friend’s numbers are in too.') : l.length ? tr('{list} already joined.', { list: l.map(x => esc(x.n)).join(', ') }) : tr('Everyone chooses for themselves.')}</li></ul><div class="act"><button class="pill dark" data-c="${cfg.wrap ? 'ok' : 'in'}">${cfg.wrap ? tr('Done') : tr('Join with my numbers')}</button></div>${cfg.wrap ? `<button class="quiet" data-c="out">${tr('Stop taking part')}</button>` : ''}`, e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'ok') return o.close(); if (c === 'out') return (o.ask || ((a, b, y, n, f) => { o.close(); f(); }))(tr('Stop taking part?'), tr('Your numbers leave the group recap. You can join again later.'), tr('Stop'), tr('Keep taking part'), () => { cfg.wrap = false; keep(); push(); draw(); }); if (c !== 'in') return; cfg.wrap = true; keep(); push(); o.close(); draw(); if (o.film(stars(), cfg.n)) { cfg.saw = now(); keep(); } else o.say(tr('You’re in. It’s ready as soon as a friend’s numbers are in too.')); });
  }
  // Stijgt iemand vlot, dan zit hij in een lift.
  const rising = m => { const p = m.p.filter(q => q[3] != null), a = p[0], b = p[p.length - 1], s = a ? (b[0] - a[0]) / 1000 : 0; return s >= 15 && Math.abs(b[3] - a[3]) / s > .4 ? Math.sign(b[3] - a[3]) : 0; };
  // Wie kijkt er nu mee? Dat mag je weten: het gaat om jouw plek.
  const eyes = () => others().filter(([, m]) => m.v && Math.abs(now() - m.v) < 90e3).map(([, m]) => m.n);
  const HOW = () => ({ on: 'Your group sees where you are.', wait: 'Tap Start on Record to share your location.', off: 'You’re not sharing. Your group can’t see you.', ...o.how });
  /* ---------- De pagina in de app ----------
     In stukken, zodat alleen verandert wat anders is: je leest rustig door terwijl de afstanden lopen. */
  const fill = (e, h) => { if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };
  const sorted = me => others().sort((a, b) => (b[1].h ? 1 : 0) - (a[1].h ? 1 : 0) || /off|back/.test(status(a[1], now()).k) - /off|back/.test(status(b[1], now()).k) || (me ? (at(a[1]) ? dist(me, at(a[1])) : 1e9) - (at(b[1]) ? dist(me, at(b[1])) : 1e9) : a[1].n < b[1].n ? -1 : 1));
  const meetRow = me => { const mt = data?.meet, w = mt && where(me, mt), there = mt ? others().filter(([, m]) => at(m) && dist(at(m), mt) < NEAR).map(([, m]) => m.n) : []; return mt ? `<button class="mate" data-c="meetinfo"><i class="face flag">${o.icon('flag')}</i><span><b>${mt.at ? `Meet at ${hm(mt.at)}` : 'Meeting point'}</b><small>${esc(there.length ? `${there.join(', ')} ${there.length > 1 ? 'are' : 'is'} there` : mt.l || `Set by ${mt.by}`)}</small></span>${w ? `<em><b>${w.d < NEAR ? 'Here' : far(w.d)}</b><small>${w.dz == null || w.d < NEAR ? '' : high(w.dz)}</small></em>` : ''}</button>` : ''; };
  const myFace = () => { const p = o.photo?.()?.p; return `<i class="face${p ? ' photo' : ''}" style="--c:${COL[cfg.c]}${p ? `;background-image:url(${p})` : ''}">${esc(ini(cfg.name))}</i>`; };
  const filmRow = () => movie() ? `<button class="mate gfilm" data-c="film"><i class="face">${o.icon('play')}</i><span><b>${tr('Relive your trip')}</b><small>${tr(movie() === 'ready' ? 'Ready to watch' : 'Who had the longest lunch?')}</small></span>${o.icon('next')}</button>` : '';
  // De terugblik staat bovenaan tot je hem gezien hebt; daarna gewoon tussen de rest.
  const filmCard = k => o.cover ? o.cover(tr('Relive your trip'), tr(k === 'ready' ? 'Ready to watch' : 'Who had the longest lunch?')) : `<div class="tile crowd">${filmRow()}</div>`;
  // Het trefpunt, het plan voor morgen en wie er terug is, bij elkaar in één vak.
  const dates = me => { const h = meetRow(me) + (X?.planRow() || '') + (X?.backRow() || ''); return h && `<div class="tile crowd">${h}</div>`; };
  const line = () => { const how = !cfg.share ? 'off' : o.on() ? 'on' : 'wait'; return bad > 1 ? `No connection${got ? `, from ${hm(got)}` : ''}` : how === 'on' && eyes().length ? tr('Looking now: {list}', { list: esc(eyes().join(', ')) }) : HOW()[how]; };
  function page() {
    const el = box(), me = o.me(), part = k => el.querySelector(`[data-p=${k}]`); el.classList.toggle('in', !!cfg);
    fill(part('head'), cfg ? `<button class="which" data-c="groups" aria-label="${esc(cfg.n)}, change group"><h1 translate="no">${esc(cfg.n)}</h1>${o.icon('down')}</button><button class="round" data-c="invite" aria-label="Invite friends">${o.icon('plus')}</button><button class="round" data-c="more" aria-label="Group settings">${o.icon('more')}</button>` : `<h1>${tr('Group')}</h1>`);
    if (!cfg) {
      const act = '<div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>';
      fill(part('top'), waitRows() + (asks.length && !list.length ? '' : list.length ? `<h2 class="cap">Choose a group</h2><p class="sub">You share with one group at a time: the one you open.</p><div class="tile crowd">${list.map(pickRow).join('')}</div>${act}` : `<div class="tile empty"><h2>Ski together</h2><p>Start a group and send your friends the link. You see each other on the map while you ski, share photos and set a meeting point. Nobody else can see it.</p>${act}</div>`));
      fill(part('act'), ''); return o.roll?.(null);
    }
    const l = sorted(me), seen = l.some(([, m]) => at(m) && (m.a || m.h));
    const film = movie(), first = film && !(cfg.saw && now() - cfg.saw > 6e4);
    fill(part('top'), (mine.h ? `<div class="sos"><span><b>You asked for help</b><small>Your group sees your location.</small></span><button class="pill" data-c="ok">I’m OK</button></div>` : '') + doorRows() + waitRows() + (X?.askedMe() || '') + (first ? filmCard(film) : '') + (X?.pollCard() || '')
      + `<div class="tile crowd"><button class="mate me" role="switch" aria-checked="${!!cfg.share}" data-c="share" aria-label="Share my location">${myFace()}<span><b>${tr('You')}</b><small>${line()}</small></span><i class="sw"></i></button>${l.map(x => row(x, me)).join('')}${soonRows()}${seen ? `<button class="mate all" data-c="map"><i class="face flat">${o.icon('map')}</i><span><b>${tr('Everyone on the map')}</b></span>${o.icon('next')}</button>` : ''}</div>`
      + (l.length || let_in.length ? '' : `<div class="alone"><p>${data ? 'You’re the first one here.' : bad ? 'Your group shows here when you have a connection.' : 'Looking for your group.'}</p><button class="pill dark" data-c="invite">Invite friends</button></div>`)
      + dates(me) + (film && !first ? `<div class="tile crowd">${filmRow()}</div>` : ''));
    fill(part('act'), `<button class="pill dark" data-c="help">Help</button><button class="pill" data-c="meet">${o.icon('flag')}<span>Meet</span></button><button class="pill" data-c="say">${o.icon('chat')}<span>Message</span></button>`); o.roll?.(part('pics'));
  }
  // Onder op de kaart: wie je aantikte, met een knop om erheen te gaan.
  function card() {
    const e = o.card(), m = sel && data?.m[sel], z = m && at(m); if (!mapped || !z || !o.clear()) { if (e && !e.hidden) { e.hidden = true; e._h = ''; o.carded?.(); } return; }
    const s = status(m, now()), w = where(o.me(), z), live = isLive(m, now()), says = heard(m) && now() - m.q[1] < 20 * 6e4 && !m.h, t = says ? `“${tr(m.q[0])}”` : Lang.text(s.t), more = [w && far(w.d), w && w.dz != null && high(w.dz)].filter(Boolean).join(', ');
    fill(e, `${face(m, s.k === 'old' || s.k === 'off' ? 'dim' : '')}<span><b>${esc(m.n)}</b><small>${live ? `<u class="live">${tr('Live')}</u>` : ''}${esc(t)}</small>${more ? `<small>${more}</small>` : ''}</span><button class="round" data-c="say" aria-label="${esc(tr('Message to {name}', { name: m.n }))}">${o.icon('chat')}</button><button class="round go" data-c="way" aria-label="${tr('Take me')}">${o.icon('route')}</button><button class="round" data-c="x" aria-label="${tr('Close')}">${o.icon('close')}</button>`); if (e.hidden) { e.hidden = false; o.carded?.(); }
  }
  // Na een sprong naar de kaart: iedereen in beeld, één vriend, of het trefpunt.
  function arrive() {
    const g = goal, map = o.map(); if (!g || !map) return; goal = null; if (g.id) return aim(g.id); if (g.at) return map.view(g.at.lat, g.at.lon, Math.max(15, map.zoom()), { dy: (o.top() - foot()) / 2 }); fitted = 0; moved = false; sel = chase = ''; card(); fit();
  }
  const travel = g => { goal = g; if (mapped && !document.getElementById('map').hidden) { o.free?.(); return arrive(); } o.toMap(); };
  function aim(id, ms = 0) { const z = glide.get(id)?.at(now()) || at(data?.m[id]), map = o.map(); if (!z || !map) return; sel = chase = id; chaseAt = now(); moved = true; pins(o.me()); card(); map.view(z.lat, z.lon, Math.max(map.zoom(), 14.5), { dy: (o.top() - foot()) / 2, ms }); if (cfg) poll(); }
  const porchRows = () => { const e = porch(), rows = e && doorRows(); if (e && e._h !== rows) { e._h = rows; e.innerHTML = rows; } };

  function draw() {
    if (o.page) { if (shown) page(); if (mapped) { pins(o.me()); card(); } return porchRows(); }
    if (!shown || held) return; const el = box(), me = o.me(); let h = ''; el.classList.toggle('tall', tall);
    if (!cfg) {
      h = waitRows() + (asks.length && !list.length ? '' : list.length ? `<h2>Choose a group</h2><p>You share with one group at a time: the one you open.</p><div class="mates">${list.map(pickRow).join('')}</div><div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>`
        : `<h2>See where everyone is</h2><p>Start a group and send your friends the link. You see each other on the map while you ski, and nobody else can.</p><div class="act"><button class="pill dark" data-c="new">Start a group</button><button class="pill" data-c="join">Join with a link</button></div>`);
    } else {
      const l = sorted(me), how = !cfg.share ? 'off' : o.on() ? 'on' : 'wait';
      h = `<header><button class="grip" data-c="flat" aria-label="${flat ? 'Show the list' : 'Hide the list'}"></button><button class="which" data-c="groups" aria-label="${esc(cfg.n)}, change group"><h2>${esc(cfg.n)}</h2>${o.icon('down')}</button><p class="k-${how}">${line()}</p><button class="round" data-c="more" aria-label="Group settings">${o.icon('more')}</button></header>`
        + (mine.h ? `<div class="sos"><span><b>You asked for help</b><small>Your group sees your location.</small></span><button class="pill" data-c="ok">I’m OK</button></div>` : '')
        + doorRows() + waitRows() + `<div class="mates"${flat ? ' hidden' : ''}>`
        + (X?.askedMe() || '') + (X?.pollCard() || '') + meetRow(me) + (X?.planRow() || '')
        + filmRow()
        + (l.length ? l.map(x => row(x, me)).join('') + soonRows() + (X?.backRow() || '') : soonRows() || `<div class="alone"><p>${data ? 'You’re the first one here.' : bad ? 'Your group shows here when you have a connection.' : 'Looking for your group.'}</p><button class="pill dark" data-c="invite">Invite friends</button></div>`)
        + `</div>${sel && data?.m[sel] && at(data.m[sel]) ? `<button class="pill dark wide goto" data-c="way">${o.icon('route')}<span>${tr('Take me to {name}', { name: esc(data.m[sel].n.split(' ')[0]) })}</span></button>` : ''}<div class="act"><button class="pill dark" data-c="help">Help</button><button class="pill" data-c="meet">${o.icon('flag')}<span>Meet</span></button><button class="pill" data-c="say">${o.icon('chat')}<span>Message</span></button></div>`;
    }
    if (el._h !== h) { el._h = h; const s = el.querySelector('.mates')?.scrollTop || 0; el.innerHTML = h; const n = el.querySelector('.mates'); if (n) n.scrollTop = s; }
    porchRows(); o.map()?.el.style.setProperty('--foot', el.offsetHeight + 'px');
    pins(me);
  }

  // Mensen op de kaart. Wie lang niets stuurde, wordt lichter.
  function pins(me) {
    const map = o.map(); if (!map || !(o.page ? mapped : shown)) return; if (o.page && !o.clear()) return void map.unpin('crew');
    const seen = new Set(), put = (id, z, look, over, tap) => { seen.add('crew.' + id); map.pin('crew.' + id, z.lat, z.lon, look, { z: over, tap }); };
    if (cfg && data) {
      for (const [id, m] of others()) { const z = glide.get(id)?.at(now()) || at(m); if (!z || !m.a && !m.h) continue; const s = status(m, now()); put(id, z, Marks.mate({ ini: ini(m.n), name: m.n.split(' ')[0], c: COL[m.c], pic: m.f && pics.get(m.f) || '', dim: s.k === 'old', sos: !!m.h, sel: sel === id }), m.h ? 9 : sel === id ? 8 : 4, () => show(id)); }
      if (data.meet) put('_meet', data.meet, Marks.flag(data.meet.at ? hm(data.meet.at) : tr('Meet')), 5, () => meetInfo());
    }
    o.flag?.(cfg && data?.meet || null);
    if (!o.page) me ? map.me(me.lat, me.lon, me.acc) : map.me();
    for (const p of map.pins('crew')) if (!seen.has(p.id)) map.unpin(p.id);
    // Iedereen in beeld, tot je zelf de kaart verschuift. In de app alleen als je daarom vroeg.
    const n = seen.size + (me ? 1 : 0); if (!o.page && !moved && n > fitted) { fitted = n; fit(); }
    if (!rolling && glide.size) roll();
  }
  function fit() {
    const map = o.map(), me = o.me(); if (!map) return; const ll = [...map.pins('crew').map(p => [p.lat, p.lon]), ...(me ? [[me.lat, me.lon]] : [])]; if (!ll.length) return;
    const space = () => [o.top() + 34, 44, foot() + 44, 44]; map.resize(); map.fit(ll, { space: space(), max: 15 });
    // Nameten: in 3D zakt wie veel lager staat uit beeld, en de hoogtes komen soms pas later binnen. Zodra je zelf schuift, houdt het op.
    const t0 = Date.now(); let n = 0; clearTimeout(snug); const look = ms => { snug = setTimeout(() => { if ((o.page ? mapped : shown) && !moved && !sel && o.map() === map && !(map.touched > t0) && !map.snug(ll, space().map((v, i) => i % 2 ? 30 : v - 12)) && ++n < 14) look(120); }, ms); }; look(450); map.gl.once('idle', () => { if (Date.now() - t0 < 12000) { clearTimeout(snug); look(60); } });
  }
  function show(id) { const z = glide.get(id)?.at(now()) || at(data?.m[id]); if (!z) return; if (o.page) return travel({ id }); o.open(); sel = chase = id; chaseAt = now(); moved = true; draw(); const map = o.map(); if (map) map.view(z.lat, z.lon, Math.max(map.zoom(), 14.5), { dy: (o.top() - box().offsetHeight) / 2, ms: 450 }); }

  /* ---------- Vensters ---------- */
  const field = (id, label, v, x = '') => `<label class="field"><span>${label}</span><input id="${id}" value="${esc(v || '')}" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done" ${x}></label>`;
  const val = id => document.getElementById(id).value.trim();
  const PROMISE = () => '<ul class="facts"><li>Everyone in the group sees your name, photo, location, altitude and battery level.</li><li>' + (o.when || 'Sharing starts when you tap Start and stops when you save the day.') + '</li><li>Your locations are locked with a key that only your group has.</li><li>You share with one group at a time, and you can stop or leave whenever you want.</li></ul>';
  // Meedoen aan de terugblik van de groep, al bij het begin. Anders heeft na de vakantie nog niemand ja gezegd en is er niets.
  const both = (on, k) => `<div class="seg onoff" ${k}><button data-v="1" aria-pressed="${!!on}">On</button><button data-v="" aria-pressed="${!on}">Off</button></div>`;
  const consent = on => o.sum ? `<div class="tile rows crewwrap"><div><span>${tr('Group recap')}<small>${tr('After your holiday the group gets a recap of your trip together. It uses your totals, like metres, runs and lunch. Only this group sees them.')}</small></span>${both(on, 'data-y')}</div></div>` : '';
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
    o.sheet('Join with a link', `<p>${tr('Paste the link a friend sent you, or type the last twelve characters.')}</p>${field('clink', 'Link', '', 'inputmode="url"').replace('maxlength="24"', 'maxlength="1200"')}<div class="act"><button class="pill dark" data-c="next">Next</button></div>`, e => { if (!e.target.closest('[data-c=next]')) return; const g = parse(val('clink')); if (!g) return o.say('That link doesn’t work. Ask your friend to send it again.'); g.short ? find(g) : join(g); });
  }
  async function invite() {
    const c = cfg; try { await ready(c); } catch (e) { /* zie hieronder */ } if (cfg !== c) return; if (o.io.pair && !c.j) return o.say('That didn’t work. Check your connection and try again.'); const code = await Promise.race([brief(c).catch(() => ''), new Promise(r => setTimeout(r, 5000, ''))]); if (cfg !== c) return; const l = code ? shortLink(code, c.n, o.web) : link(c, o.web);
    o.sheet('Invite friends', `<div id="asks"></div><div class="qr">${o.qr ? o.qr(l) : ''}</div><p>Let friends scan this, or send them the link. It also works without the app, in a browser. They ask to join, and anyone in the group can let them in.</p><div class="act"><button class="pill dark" data-c="send">Send link</button><button class="pill" data-c="copy">Copy link</button></div>`, e => {
      const b = e.target.closest('[data-c]'), c = b?.dataset.c; if (c === 'let' || c === 'no') return admit(b.dataset.r, c === 'let'); if (c === 'send') o.share(`Join my ski group: ${l}`); if (c === 'copy') navigator.clipboard?.writeText(l).then(() => o.say('Link copied.'), () => o.share(l));
    }); draw(); poll();
  }
  function more() {
    const all = Object.entries(data?.m || {}).length;
    o.sheet(cfg.n, `<div class="tile rows"><div><span>Share my location</span><div class="seg onoff" data-s><button data-v="1" aria-pressed="${!!(cfg.share)}">On</button><button data-v="" aria-pressed="${!cfg.share}">Off</button></div></div></div>${consent(cfg.wrap)}<button class="opt" data-c="invite">${o.icon('plus')}<span>Invite friends<small>${all > 1 ? `${all} people in this group` : 'Only you so far'}</small></span></button>${others2().length ? `<button class="opt" data-c="crowd">${o.icon('people')}<span>${tr('People')}<small>${esc(others2().map(([, m]) => m.n.split(' ')[0]).join(', '))}</small></span>${o.icon('next')}</button>` : ''}<button class="opt" data-c="name">${o.icon('person')}<span>Change my name<small>${esc(cfg.name)}</small></span></button><button class="opt" data-c="leave">${o.icon('close')}<span>Leave this group<small>Your location is removed right away</small></span></button>`, e => {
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
  const shareOn = () => { if (!cfg) return; cfg.share = true; push(); o.changed(); draw(); };
  async function leave() { const c = cfg; o.left?.(c); list = list.filter(g => g !== c); cfg = null; data = null; sel = ''; mine = { q: null, h: 0 }; doors = []; keep(); clearTimeout(timer); o.changed(); draw(); o.say(`You left ${c.n}. Nobody sees you now.`); if (c.fv) o.io.put(c, 'face', null).catch(() => {}); await o.io.leave(c).catch(() => o.say('You left. Your last location disappears as soon as you have a connection.')); }
  function meetInfo() {
    const m = data?.meet; if (!m) return;
    o.sheet(m.at ? `Meet at ${hm(m.at)}` : 'Meeting point', `<p>${m.l ? `<b>${esc(m.l)}</b><br>` : ''}Set by ${esc(m.by)} at ${hm(m.t)}.</p><button class="pill dark wide" data-c="way">${o.icon('route')}${tr('Take me there')}</button><div class="act" style="margin-top:8px"><button class="pill" data-c="show">Show on map</button><button class="pill" data-c="gone">Remove</button></div>`, e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'way') { o.close(); o.way({ lat: m.lat, lon: m.lon, n: m.l || tr('the meeting point') }); } if (c === 'show' && o.page) { o.close(); return travel({ at: m }); } if (c === 'show') { o.close(); o.open(); o.map()?.view(m.lat, m.lon, Math.max(15, o.map().zoom()), { dy: (o.top() - box().offsetHeight) / 2, ms: 450 }); }
      if (c === 'gone') { o.close(); data.meet = null; draw(); o.io.put(cfg, 'meet', null).catch(() => o.say('That didn’t work. Check your connection and try again.')); }
    });
  }
  async function putMeet(q, at5, l, more = {}, text = '') {
    const m = { lat: +q.lat.toFixed(6), lon: +q.lon.toFixed(6), ele: Number.isFinite(q.ele) ? Math.round(q.ele) : null, at: at5, l, by: cfg.name, t: now(), ...more }; o.close();
    try { await o.io.put(cfg, 'meet', m); (data ||= { m: {}, meet: null }).meet = m; draw(); o.say(text || 'Meeting point set. Your group sees it on the map.'); } catch (e) { o.say('That didn’t work. Check your connection and try again.'); }
  }
  // Wie nu zijn plek deelt, met jezelf erbij.
  const crowdNow = () => { const l = others().filter(([, m]) => at(m) && m.a && now() - at(m).t < 20 * 6e4).map(([, m]) => ({ n: m.n.split(' ')[0], lat: at(m).lat, lon: at(m).lon, up: rising(m) })), me = o.me(); return me ? [{ n: tr('You'), lat: me.lat, lon: me.lon, up: me.up }, ...l] : l; };
  function setMeet() {
    let place = o.me() ? 'me' : 'map', when = 0; const T = [[0, 'No time'], [15, '15 min'], [30, '30 min'], [60, '1 hour']];
    /* Een eerlijke plek: een liftstation waar niemand lang naartoe hoeft. */
    let spots = null, picked = 0; const people = crowdNow;
    const fair = () => place !== 'fair' ? '' : !spots ? `<p>${tr('Looking for a spot that’s close for everyone.')}</p>` : spots.list ? spots.list.map((x, i) => `<button class="opt" data-f="${i}" aria-pressed="${i === picked}"><span>${esc(x.n)}, ${tr(x.top ? 'top' : 'bottom')}<small>${people().map((p, k) => `${esc(p.n)} ${Math.max(1, Math.round(x.t[k] / 60))} min`).slice(0, 5).join(', ')}</small></span>${o.icon('save').replace('class="ic', 'class="tick ic')}</button>`).join('') : `<p>${tr(people().length < 2 ? 'For this, at least one friend has to share a location.' : 'No spot found that everyone can reach over pistes and lifts.')}</p>`;
    const html = () => `${X ? X.tabs() : ''}<h3>Where</h3><div class="seg wide" data-w><button data-v="fair" aria-pressed="${place === 'fair'}">${tr('Fair spot')}</button><button data-v="me" aria-pressed="${!!(place === 'me')}">Where I am</button><button data-v="map" aria-pressed="${!!(place === 'map')}">On the map</button></div>${fair()}<h3>When</h3><div class="seg wide" data-t>${T.map(([v, l]) => `<button data-v="${v}" aria-pressed="${!!(when === v)}">${l}</button>`).join('')}</div>${field('cplace', 'What’s there', document.getElementById('cplace')?.value, 'placeholder="For example: restaurant"').replace('maxlength="24"', 'maxlength="40"')}<div class="act"><button class="pill dark" data-c="set">${o.place && (place === 'map' || place === 'me' && !o.me()) ? tr('Choose on the map') : 'Set meeting point'}</button></div>`;
    const send = (q, at5, l) => putMeet(q, at5, l);
    const go = () => o.sheet('Meet up', X && X.tab !== 'now' ? X.body() : html(), async e => {
      if (X?.clicked(e, go)) return;
      const w = e.target.closest('[data-w] button'), t = e.target.closest('[data-t] button'); const f = e.target.closest('[data-f]'); if (f) { picked = +f.dataset.f; return go(); } if (w) { place = w.dataset.v; go(); if (place === 'fair' && !spots) { const p = people(); spots = p.length < 2 ? { fail: 'few' } : await o.fair(p).catch(() => ({ fail: 'none' })); if (place === 'fair' && document.querySelector('#shbody [data-w]')) go(); } return; } if (t) { when = +t.dataset.v; return go(); }
      if (!e.target.closest('[data-c=set]')) return; const me = o.me(); let q = me; if (place === 'fair') { const x = spots?.list?.[picked]; if (!x) return; q = { lat: x.lat, lon: x.lon, ele: x.ele }; if (!val('cplace')) document.getElementById('cplace').value = `${x.n}, ${tr(x.top ? 'top' : 'bottom')}`.slice(0, 40); } else if (o.place && (place === 'map' || !me)) { const l = val('cplace'), w = when; o.close(); return o.place(others().filter(([, m]) => m.a && at(m)).map(([, m]) => at(m)), p => send(p, w ? Math.ceil((now() + w * 6e4) / 3e5) * 3e5 : 0, l)); } else if (place === 'map' || !me) { const c = center(); q = { lat: c.lat, lon: c.lng, ele: null }; }
      return send(q, when ? Math.ceil((now() + when * 6e4) / 3e5) * 3e5 : 0, val('cplace'));
    }); meetSheet = go; go();
  }
  // Het venster opnieuw, na een uitstapje naar de kaart.
  let meetSheet = null;
  // Het midden van het stuk kaart dat je nog ziet, boven de lijst.
  const center = () => { const m = o.map(), s = m.size(); return m.at(s.x / 2, (o.top() + s.y - box().offsetHeight) / 2); };
  // Eerst afronden en dan splitsen, anders komt er een keer 60 seconden te staan.
  const dms = (v, p, n) => { const x = Math.round(Math.abs(v) * 36000) / 10, d = Math.floor(x / 3600), m = Math.floor((x - d * 3600) / 60); return `${d}° ${m}′ ${(x - d * 3600 - m * 60).toFixed(1)}″ ${v < 0 ? n : p}`; };
  /* Een hulpsein geeft alleen een melding bij wie nu zelf meet (of de pagina open heeft): een app die niet draait, kijkt niet.
     Zonder betaald Apple-account kunnen er geen meldingen van buitenaf komen. Dus zeggen we vooraf wie het krijgt. */
  function hears(all, t) { const on = [], off = []; for (const m of all) (m.a && at(m) && t - at(m).t <= FRESH ? on : off).push(m.n); return { on, off }; }
  const names = a => a.length > 1 ? tr('{a} and {b}', { a: a.slice(0, -1).join(', '), b: a[a.length - 1] }) : a[0] || '';
  const plea = me => `I need help. I’m here: https://www.google.com/maps?q=${me.lat.toFixed(5)},${me.lon.toFixed(5)} (${me.lat.toFixed(5)}, ${me.lon.toFixed(5)}${Number.isFinite(me.ele) ? `, ${Math.round(me.ele)} m altitude` : ''})`;
  /* Waar je nu bent, groot genoeg om door de telefoon voor te lezen. Loopt mee zolang het venster open staat. Een oude plek staat er als oud bij:
     een hulpdienst moet weten of je daar nog bent. */
  let hereTimer = 0; const deg = (v, p, n) => `${Math.abs(v).toFixed(5)}° ${v < 0 ? n : p}`;
  function hereRows() {
    const q = o.me(); if (!q) return `<p>${tr('Looking for your location. It’s faster outside with a clear view of the sky.')}</p>`; const old = q.t ? now() - q.t : 0;
    const cell = (l, v, s) => `<div><dt>${tr(l)}</dt><dd>${v}</dd>${s ? `<small>${s}</small>` : ''}</div>`;
    return `<dl>${cell('Latitude', deg(q.lat, 'N', 'S'), dms(q.lat, 'N', 'S'))}${cell('Longitude', deg(q.lon, 'E', 'W'), dms(q.lon, 'E', 'W'))}${cell('Altitude', Number.isFinite(q.ele) ? `${Math.round(q.ele)}<i class="u"> m</i>` : '–')}${cell('Accuracy', q.acc > 0 ? `${Math.max(1, Math.round(q.acc))}<i class="u"> m</i>` : '–')}</dl>`
      + (Math.abs(now()) - Math.abs(grabbed) < 2500 ? `<p class="yes">${grabbed > 0 ? tr('Copied. Paste it in a message or in Maps.') : tr('Copying didn’t work. Use Send instead.')}</p>` : q.t ? `<p${old > 6e4 ? ' class="old"' : ''}>${old > 6e4 ? tr('This is where you were {n} ago', { n: mins(old) }) : tr('Measured at {time}. Tap to copy.', { time: new Date(q.t).toLocaleTimeString(Lang.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })}</p>` : '');
  }
  function hereTile() {
    clearInterval(hereTimer); const at0 = o.me(); if (o.find && !o.on() && (!at0 || now() - (at0.t || 0) > 15e3)) o.find();
    const paint = () => { const e = document.getElementById('here'); if (!e || !e.closest('dialog')?.open) { clearInterval(hereTimer); return; } const h = hereRows(); if (e._h !== h) { e._h = h; e.innerHTML = h; } const q = o.me(); for (const b of document.querySelectorAll('#sheet [data-c=text], #sheet [data-c=maps], #sheet [data-c=grab]')) { b.hidden = !q; if (q && b.dataset.c === 'maps') b.href = o.maps(q.lat, q.lon); } };
    hereTimer = setInterval(paint, 1000); setTimeout(paint, 0); return `<button class="tile" id="here" data-c="grab" aria-label="${tr('Copy your location')}">${hereRows()}</button>`;
  }
  // Tik op je plek en hij staat op het klembord, zo dat Kaarten en Google Maps hem begrijpen.
  let grabbed = 0;
  function grab() { const q = o.me(); if (!q) return; o.copy(`${q.lat.toFixed(5)}, ${q.lon.toFixed(5)}`).then(() => { grabbed = now(); o.tap(); }, () => { grabbed = -now(); }).then(() => { const e = document.getElementById('here'); if (e) { e._h = ''; e.innerHTML = hereRows(); } }); }
  // Hetzelfde venster zonder groep, bij Record.
  const hereSheet = () => o.sheet('My position', `${hereTile()}<div class="act"><button class="pill dark" data-c="text">Send</button><button class="pill" data-c="grab">Copy</button><a class="pill" data-c="maps" target="_blank">Maps</a></div>`, e => { const q = o.me(); if (e.target.closest('[data-c=grab]')) return grab(); if (q && e.target.closest('[data-c=text]')) o.share(`${tr('I’m here')}: https://www.google.com/maps?q=${q.lat.toFixed(5)},${q.lon.toFixed(5)} (${q.lat.toFixed(5)}, ${q.lon.toFixed(5)}${Number.isFinite(q.ele) ? `, ${tr('{n} m altitude', { n: Math.round(q.ele) })}` : ''})`); });
  function help() {
    const me = o.me(), h = hears(others().map(x => x[1]), now());
    o.sheet('Need help?', `<p>Hurt or in danger? Call first. Your group isn’t a rescue service.</p>${(o.sos?.(me) || [['112', '']]).map(([n, t], i) => `<a class="pill dark wide sosb" href="tel:${n}">${tr('Call {n}', { n })}${t ? `<small>${tr(t)}</small>` : ''}</a>`).join('')}${hereTile()}`
      + `<ul class="facts">${h.on.length ? `<li><b>${esc(names(h.on))}</b> ${h.on.length > 1 ? 'get' : 'gets'} an alert, usually within a minute.</li>` : ''}${h.off.length ? `<li><b>${esc(names(h.off))}</b> ${h.off.length > 1 ? 'aren’t' : 'isn’t'} sharing now, and only ${h.off.length > 1 ? 'see' : 'sees'} it after opening the app. Send a message too.</li>` : ''}${h.on.length + h.off.length ? '' : '<li>Nobody else is in this group yet.</li>'}</ul>`
      + `<div class="act"><button class="pill dark" data-c="alert">Alert my group</button><button class="pill" data-c="text"${me ? '' : ' hidden'}>Send a message</button></div>`, async e => {
      const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'grab') return grab(); if (c === 'text') return void ((o.me() || me) && o.share(plea(o.me() || me)));
      if (c !== 'alert') return; o.close(); mine.h = now(); keep(); draw(); const ok = await o.io.set({ ...cfg, on: true, base: base(), now: true }).then(r => r !== false, () => false);
      const x = hears(others().map(x => x[1]), now()); o.say(!ok ? 'No connection yet. Your alert goes out as soon as you’re online.' : x.on.length ? `Sent. ${names(x.on)} ${x.on.length > 1 ? 'get' : 'gets'} an alert.` : 'Sent, but nobody in your group is sharing now. Send them a message too.');
    });
  }
  function tell(to) {
    const m = to && data?.m[to], n = m && m.n.split(' ')[0]; o.sheet(m ? tr('Message to {name}', { name: n }) : 'Send a message', (m ? DIRECT : SAY).map(t => `<button class="opt" data-t="${esc(t)}"><span>${esc(t)}</span></button>`).join('') + `<p>${m ? esc(tr(m.a ? 'Only {name} gets it, usually within a minute.' : '{name} isn’t recording now, so it can take a while.', { name: n })) : 'Your group sees it next to your name for 20 minutes.'}</p>`, e => {
      const b = e.target.closest('[data-t]'); if (!b) return; mine.q = [b.dataset.t, now(), ...(m ? [to] : [])]; push(); o.close(); o.say(m ? tr('Sent to {name}.', { name: n }) : 'Sent to your group.');
    });
  }

  const toward = () => { const z = at(data?.m[sel]), n = data?.m[sel]?.n; if (!z) return; if (o.page) { sel = chase = ''; card(); } o.way({ lat: z.lat, lon: z.lon, n }); };
  function init(opts) {
    o = opts; X = typeof Pact === 'undefined' ? null : Pact; X?.init({ o, get cfg() { return cfg; }, get data() { return data; }, get mine() { return mine; }, all: everyone, others, push, keep, draw, at, where, far, high, face, esc, hm, meet: putMeet, crowd: crowdNow, sheet: () => meetSheet ? meetSheet() : setMeet() }); load();
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'vplace') { e.preventDefault(); X?.enter(() => meetSheet?.()); } });
    // De lijst met je vinger groter of kleiner maken: dicht, gewoon of hoog.
    if (!o.page) Slide.drag(box(), 'y', e => {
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
      const b = e.target.closest('[data-c],[data-id],[data-g]'); if (!b) return; if (b.dataset.id) { const m = data?.m[b.dataset.id]; if (X && m && status(m, now()).k === 'off') return X.lost(b.dataset.id); return show(b.dataset.id); } if (X?.run(b)) return; if (b.dataset.g) return open(list.find(g => g.g === b.dataset.g), true);
      ({ film: filmSheet, let: () => admit(b.dataset.r, true), no: () => admit(b.dataset.r, false), undo: () => { const a = asks.find(x => x.rid === b.dataset.r); if (!a) return; asks = asks.filter(x => x !== a); keep(); draw(); o.io.answer(a, a.rid, 'x').catch(() => {}); }, way: toward, map: () => travel({ all: 1 }), share: () => { cfg.share = !cfg.share; o.tap(); keep(); push(); o.changed(); draw(); }, new: start, join: askLink, groups, more, invite, meet: () => { X?.open(); setMeet(); }, meetinfo: meetInfo, say: () => tell(), help, ok: () => { mine.h = 0; push(); draw(); }, flat: () => { flat = !flat; tall = false; draw(); } })[b.dataset.c]?.();
    };
    if (o.page) o.card().onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'way') return toward(); if (c === 'say') return tell(sel); if (c === 'x') { sel = chase = ''; return draw(); } if (sel) aim(sel, 450); };
    if (cfg) { push(); poll(); } knock();
    document.addEventListener('visibilitychange', () => { if (document.hidden) return (shown || mapped) && unwatch(); doorAt = 0; openAt = now(); if (cfg) poll(); knock(); });
  }
  return {
    sha256, porchOf, codeOf, shortLink, COL, QUIET, escape: esc, address, cleanAsk, init, digest, together, tidy, hears, plea, hereSheet, parse, link, make, clean, status, where, news, dist, at, draw, fit,
    // De gewone kaart van de app gaat open of dicht. Staan er vrienden op, dan lopen ze mee zolang hij open is.
    map(on) { const was = mapped; mapped = !!on && !!cfg && o.friends(); const m = o.map(); if (!mapped) { sel = chase = ''; if (was) unwatch(); if (!shown) glide.clear(); m?.unpin('crew'); return card(); } if (m && !m.crew) { m.crew = true; m.on('dragstart', () => { moved = true; chase = ''; }); } if (!was) openAt = now(); pins(o.me()); card(); if (goal) arrive(); if (!was) poll(); },
    get goal() { return !!goal; }, get picked() { return !!sel; }, unpick() { sel = chase = ''; if (mapped) draw(); },
    // Voor de foto's van de groep.
    get group() { return cfg; }, keep, push, shots, people: () => data ? Object.entries(data.m).map(([id, m]) => ({ id, n: id === cfg.me ? cfg.name : m.n, c: m.c, me: id === cfg.me, i: id === cfg.me ? (cfg.pix || []).map(x => x.i) : shots(m) })) : [],
    open() { shown = true; openAt = now(); if (o.page) { draw(); if (cfg) { doorAt = 0; poll(); } return; } chase = ''; fitted = 0; moved = false; const m = o.map(); if (m && !m.crew) { m.crew = true; m.on('dragstart', () => { moved = true; chase = ''; }); } draw(); if (cfg) { doorAt = 0; poll(); } }, shut() { shown = false; if (o.page) return; unwatch(); glide.clear(); const m = o.map(); m?.unpin('crew'); m?.el.style.removeProperty('--foot'); },
    invited(text) { const g = parse(text); if (!g) return false; o.open(); g.short ? find(g) : join(g); return true; },
    shareOn,
    ballot, scheme, homes, get plan() { return cfg && data ? scheme(everyone(), now()) : null; },
    // Met wie je op deze dag was, uit de stand die de iPhone bijhoudt.
    async company(t) { if (!cfg || !o.io.state) return null; let s = null; try { s = JSON.parse(await o.io.state() || 'null'); } catch (e) { return null; } if (s?.w?.day !== new Date(t).toDateString()) return null; const l = Object.values(s.w.p).filter(p => p.s >= 300).sort((a, b) => b.s - a.s).slice(0, 12); return l.length || s.w.m.length ? { list: l.map(p => [p.n, p.s, p.c]), met: s.w.m.length } : null; },
    // Een nieuwe naam of foto uit je profiel geldt meteen in al je groepen.
    rename(n) { if (n) { for (const g of list) g.name = n; last = n; } keep(); push(); sendFace(); draw(); },
    // Wie uit je groep nu zijn plek deelt, voor de route.
    mates: () => others().filter(([, m]) => m.a && at(m) && now() - at(m).t < 20 * 6e4).map(([, m]) => ({ n: m.n, lat: at(m).lat, lon: at(m).lon })),
    glider, get watched() { return !!data && awaited(data, cfg?.me, now()); }, push, get color() { return COL[cfg?.c ?? 0]; }, get sharing() { return !!cfg?.share; }, get inGroup() { return !!cfg; }, get size() { return others().length; }
  };
})();
if (typeof module !== 'undefined') module.exports = Crew;
