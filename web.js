/* De groep in een gewone browser, voor vrienden met Android of zonder de app.
   Deelt alleen zolang deze pagina open is. Versleuteld met dezelfde sleutel als de app. */
(() => {
  const $ = id => document.getElementById(id), T = new TextEncoder();
  Lang.watch(document.body);
  for (const [id, n] of [['mhere', 'locate'], ['shclose', 'close']]) $(id).innerHTML = icon(n);
  $('pocket').innerHTML = icon('phone') + '<span>Pocket mode</span>';

  /* ---------- Melding en venster ---------- */
  let gone = 0;
  function say(t, label = '', act) { const b = $('toast'), k = b.querySelector('button'); b.querySelector('span').textContent = t; k.hidden = !label; k.textContent = label; k.onclick = () => { b.hidden = true; act?.(); }; b.hidden = false; clearTimeout(gone); gone = setTimeout(() => { b.hidden = true; }, 7000); }
  function sheet(title, html, on) { $('shtitle').textContent = title; $('shbody').innerHTML = html; $('shbody').onclick = on || null; if (!$('sheet').open) $('sheet').showModal(); $('shclose').blur(); }
  const close = () => $('sheet').close(); $('shclose').onclick = close; $('sheet').addEventListener('click', e => { if (e.target === $('sheet')) close(); }); Slide.sheet($('sheet'), close); Slide.watch(document.body);

  /* ---------- Kaart ---------- */
  let map = null; const areas = {}, area = k => areas[k] ||= Area.spare(k).catch(() => null);
  Ground.load().then(() => {
    map = Ground.make($('big'), { credit: Ground.credit }); let t; const cover = () => Ground.cover(map, area, k => Area.key(...k)); map.when(cover); Look.change(() => map.paint()); map.on('moveend', () => { clearTimeout(t); t = setTimeout(cover, 120); }); Crew.open();
  }, () => say('The map doesn’t work in this browser. Try Chrome or Safari.'));

  /* ---------- Versleutelen en versturen ---------- */
  const raw = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), text = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
  const keys = {}, keyOf = c => keys[c.k] ||= crypto.subtle.importKey('raw', raw(c.k), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function lock(c, name, v) { const iv = crypto.getRandomValues(new Uint8Array(12)), d = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: T.encode(`${c.g}/${name}`) }, await keyOf(c), T.encode(JSON.stringify(v)))), o = new Uint8Array(12 + d.length); o.set(iv); o.set(d, 12); return text(o); }
  async function open(c, name, t) { try { const b = raw(t); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: T.encode(`${c.g}/${name}`) }, await keyOf(c), b.subarray(12)))); } catch (e) { return null; } }
  async function call(c, path, method = 'GET', body, root = 'g') { const r = await fetch(`${c.db}/${root}/${c.g}${path}.json`, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) }); if (!r.ok) throw Error(r.status); return r.json(); }
  const seal = async (c, name, v) => ({ d: await lock(c, name, v), t: { '.sv': 'timestamp' } });

  /* ---------- Waar ik ben ---------- */
  let cfg = null, watch = null, kept = [], fine = [], latest = null, near = 0, anchor = null, sentAt = 0, battery = null, awake = null, sending = false, again = false;
  navigator.getBattery?.().then(b => { battery = b; }, () => {});
  const active = () => !!cfg?.on && watch !== null && !!latest;
  function payload() {
    const on = active() || (cfg.base.h > 0 && latest), p = on ? [...kept] : []; if (on && latest[0] !== p[p.length - 1]?.[0]) p.push(latest);
    return { ...cfg.base, w: 1, a: on ? 1 : 0, p, ...(on && Crew.watched ? { l: fine.slice(-11) } : {}), s: on && anchor && latest[0] - anchor.t > 120e3 ? anchor.t : 0, b: battery ? Math.round(battery.level * 100) : null };
  }
  async function send(force) {
    if (sending) { again ||= force; return; }
    if (!cfg || !force && Date.now() - sentAt < (Crew.watched ? 5e3 : cfg.base.h ? 15e3 : anchor && Date.now() - anchor.t > 180e3 ? 60e3 : 20e3)) return; sending = true;
    try { await call(cfg, `/m/${cfg.me}`, 'PUT', await seal(cfg, cfg.me, payload())); sentAt = Date.now(); } finally { sending = false; }
    if (again) { again = false; return send(true); }
  }
  function moved(g) {
    const c = g.coords; if (c.accuracy > 150) return; const t = Math.round(g.timestamp > 1e12 ? g.timestamp : Date.now()), q = [t, +c.latitude.toFixed(6), +c.longitude.toFixed(6), c.altitude == null ? null : Math.round(c.altitude * 10) / 10];
    const first = !latest; latest = q; near = c.accuracy; if (!kept.length || t - kept[kept.length - 1][0] >= 10e3) kept.push(q); kept = kept.filter(x => t - x[0] <= 100e3); if (!fine.length || t - fine[fine.length - 1][0] >= 1400) fine.push(q); fine = fine.filter(x => t - x[0] <= 16e3);
    if (!anchor || Crew.dist(anchor, { lat: q[1], lon: q[2] }) > Math.max(35, c.accuracy)) anchor = { lat: q[1], lon: q[2], t };
    send(first).catch(() => {}); Crew.draw(); if (first) Crew.fit(); state();
  }
  const wake = async () => { try { if (!document.hidden && cfg?.on) awake = await navigator.wakeLock?.request('screen'); } catch (e) { /* mag niet, bijvoorbeeld bij een bijna lege batterij */ } };
  function follow() {
    if (cfg?.on && watch === null) { if (!navigator.geolocation) return say('This browser can’t share your location.'); watch = navigator.geolocation.watchPosition(moved, e => { if (e.code === 1) { stop(); say('Your browser may not use your location. Allow it in the settings of this page, then open the page again.'); } }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 }); wake(); }
    if (!cfg?.on && watch !== null) stop(); state();
  }
  function stop() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; kept = []; fine = []; latest = anchor = null; awake?.release?.().catch(() => {}); awake = null; Crew.draw(); state(); }
  const state = () => { $('pocket').hidden = !cfg?.on; $('dstate').textContent = active() ? 'Sharing your location' : 'Looking for your location'; };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { wake(); follow(); } });

  /* Binnenlaten en eruit zetten. Hetzelfde als SkiKeys.swift in de app: P-256, HKDF met SHA-256 en AES-GCM. */
  const code = b => text(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), EC = { name: 'ECDH', namedCurve: 'P-256' }, S = crypto.subtle;
  const other = pk => S.importKey('raw', raw(pk), EC, false, []);
  async function shared(mine, theirs, label, use) { const z = await S.deriveBits({ name: 'ECDH', public: theirs }, mine, 256), k = await S.importKey('raw', z, 'HKDF', false, ['deriveKey']); return S.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: T.encode(label) }, k, { name: 'AES-GCM', length: 256 }, false, [use]); }
  const KEYS = {
    pair: async () => { const p = await S.generateKey(EC, true, ['deriveBits']), j = await S.exportKey('jwk', p.privateKey); return { sk: j.d, pk: code(new Uint8Array(await S.exportKey('raw', p.publicKey))) }; },
    derive: async (k, label) => code(new Uint8Array(await S.sign('HMAC', await S.importKey('raw', raw(k), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), T.encode(label)))),
    wrap: async (pk, t, label) => { const p = await S.generateKey(EC, true, ['deriveBits']), iv = crypto.getRandomValues(new Uint8Array(12)), a = new Uint8Array(await S.exportKey('raw', p.publicKey)), d = new Uint8Array(await S.encrypt({ name: 'AES-GCM', iv, additionalData: T.encode(label) }, await shared(p.privateKey, await other(pk), label, 'encrypt'), T.encode(t))), o = new Uint8Array(77 + d.length); o.set(a); o.set(iv, 65); o.set(d, 77); return code(o); },
    unwrap: async (c, t, label) => { const b = raw(t), q = raw(c.pk), mine = await S.importKey('jwk', { kty: 'EC', crv: 'P-256', d: c.sk, x: code(q.subarray(1, 33)), y: code(q.subarray(33)), ext: true }, EC, false, ['deriveBits']); return new TextDecoder().decode(await S.decrypt({ name: 'AES-GCM', iv: b.subarray(65, 77), additionalData: T.encode(label) }, await shared(mine, await S.importKey('raw', b.subarray(0, 65), EC, false, []), label, 'decrypt'), b.subarray(77))); }
  };
  const room = c => ({ db: c.db, g: c.j, k: c.i });
  const io = {
    ...KEYS,
    asks: async c => { const r = await call(room(c), '', 'GET', undefined, 'r') || {}; return Promise.all(Object.entries(r).map(async ([id, x]) => ({ id, t: +x?.t || 0, a: !!x?.a, v: x?.a ? null : await open(room(c), 'ask/' + id, x?.d || '') }))); },
    ask: async (a, v) => call(room(a), '/' + a.rid, 'PUT', await seal(room(a), 'ask/' + a.rid, v), 'r'), answer: (c, rid, t) => call(room(c), `/${rid}/a`, 'PUT', t, 'r'), heard: a => call(room(a), `/${a.rid}/a`, 'GET', undefined, 'r'), drop: (c, rid) => call(room(c), '/' + rid, 'DELETE', undefined, 'r'),
    set: async c => { cfg = c; follow(); if (c.now && !latest) await new Promise(ok => navigator.geolocation.getCurrentPosition(g => { moved(g); ok(); }, ok, { enableHighAccuracy: true, timeout: 8000 })); await send(true); return true; },
    read: async c => { const r = await call(c, '') || {}, m = {}; await Promise.all(Object.entries(r.m || {}).map(async ([id, v]) => { m[id] = await open(c, id, v?.d || ''); })); return { m, meet: r.meet ? await open(c, 'meet', r.meet.d || '') : null, x: r.x ? await open(c, 'x', r.x.d || '') : null }; },
    put: async (c, what, v) => { const f = what === 'face', n = what === 'me' ? c.me : f ? `face/${c.me}` : what, p = what === 'me' ? `/m/${n}` : f ? `/${c.me}` : `/${n}`, root = f ? 'f' : 'g'; v ? await call(c, p, 'PUT', await seal(c, n, v), root) : await call(c, p, 'DELETE', undefined, root); },
    face: async (c, who) => { const r = await call(c, `/${who}`, 'GET', undefined, 'f'); return r?.d ? open(c, `face/${who}`, r.d) : null; },
    leave: async c => { cfg = null; stop(); await call(c, `/m/${c.me}`, 'DELETE'); }
  };

  /* ---------- Zakstand: scherm blijft aan maar zwart, en reageert niet op aanrakingen ---------- */
  let hold = 0; const lift = () => { clearTimeout(hold); $('dark').style.color = ''; };
  $('pocket').onclick = () => { $('dark').hidden = false; wake(); document.documentElement.requestFullscreen?.().catch(() => {}); };
  const wakeUp = () => { $('dark').hidden = true; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  $('dark').addEventListener('pointerdown', e => { e.preventDefault(); clearTimeout(hold); $('dark').style.color = '#fff'; hold = setTimeout(() => { lift(); wakeUp(); }, 2000); });
  for (const x of ['pointerup', 'pointercancel', 'pointerleave']) $('dark').addEventListener(x, lift); $('dark').addEventListener('contextmenu', e => e.preventDefault());

  function qr(t) { const q = qrcode(0, 'M'); q.addData(t); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return `<svg viewBox="-4 -4 ${n + 8} ${n + 8}" role="img" aria-label="QR code with the link" shape-rendering="crispEdges"><path fill="currentColor" d="${d}"/></svg>`; }
  const me = () => latest && Date.now() - latest[0] < 300e3 ? { t: latest[0], lat: latest[1], lon: latest[2], ele: latest[3], acc: near } : null, home = location.href.split('#')[0], came = location.hash, phone = /iPhone|iPad|Android/.test(navigator.userAgent), us = /^en-US/.test(navigator.language);
  Crew.init({
    box: $('crew'), map: () => map, me, on: active, io, db: HOME.db, web: home, icon, sheet, close, qr, miles: () => us, feet: () => us, top: () => $('mbar').getBoundingClientRect().bottom, open: () => {}, changed: () => {},
    say: (t, l, f) => { say(t, l, () => { wakeUp(); f?.(); }); }, tap: () => { navigator.vibrate?.([200, 100, 200, 100, 400]); if (!$('dark').hidden) wakeUp(); },
    share: s => { const t = Lang.text(s); return navigator.share ? navigator.share({ text: t }).catch(() => {}) : navigator.clipboard?.writeText(t).then(() => say('Copied. Paste it in a message.'), () => say('Copy the link instead.')); },
    how: { on: 'Your group sees you while this page is open.', wait: 'Looking for your location. Go outside if this takes long.' }, when: 'Sharing works while this page is open and your screen is on. Pocket mode keeps the screen on, but black.',
    extra: () => phone && came ? `<a class="pill wide" href="skitracker://join${Crew.escape(came)}">Open in the Skitracker app</a>` : ''
  });
  Crew.open();
  // De app voor iPhone, zodra hij in de App Store staat. Voor Android is er nog geen winkel, dus daar blijft dit weg. Een keer wegtikken is genoeg.
  { const bar = $('getapp'), x = bar.querySelector('button'); let no = false; try { no = !!localStorage.getItem('noapp'); } catch (e) { /* geen opslag */ }
    x.innerHTML = icon('close'); bar.querySelector('a').href = HOME.app || '#'; bar.hidden = no || !/^https:\/\/apps\.apple\.com\//.test(HOME.app || '') || /Android/.test(navigator.userAgent); x.onclick = () => { bar.hidden = true; try { localStorage.setItem('noapp', 1); } catch (e) { /* dan volgende keer weer */ } }; }
  $('mhere').onclick = () => { const m = me(); if (m) map?.view(m.lat, m.lon, Math.max(map.zoom(), 14), { ms: 450 }); else say(cfg?.on ? 'Still looking for your location.' : 'Turn on sharing first, with the three dots.'); };
  // De sleutel blijft niet in de adresbalk staan.
  if (came) { history.replaceState(null, '', home); if (!Crew.invited(came)) say('This link doesn’t work. Ask your friend to send it again.'); }
})();
