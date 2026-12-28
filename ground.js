/* De kaart. Alles wordt op de telefoon zelf getekend (MapLibre), dus lijnen en namen zijn op elke afstand scherp,
   je kunt draaien met twee vingers, en zonder internet blijven je route, de pistes en de liften gewoon staan.
   Zoom telt hier zoals bij gewone kaarttegels van 256 punten; MapLibre telt zelf één lager. */
const Ground = (() => {
  const all = f => ({ type: 'FeatureCollection', features: f });
  const line = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: c } });
  const point = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: c } });
  const face = (c, p) => ({ type: 'Feature', properties: p, geometry: { type: 'Polygon', coordinates: [c] } });
  const zoomed = (...v) => ['interpolate', ['exponential', 1.6], ['zoom'], ...v];

  /* ---------- Laden: pas als er echt een kaart in beeld komt ---------- */
  let loading = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error(src)); document.head.append(s); });
  function load() {
    return loading ||= (async () => {
      if (typeof MapGL === 'undefined') await Promise.all([script('vendor/map.js'), script('vendor/map-worker.js')]);
      // Het achtervoegsel zegt de motor dat dit een gewoon script is. Dat werkt overal, ook binnen de app.
      MapGL.setWorkerUrl(URL.createObjectURL(new Blob([MapWorker], { type: 'text/javascript' })) + '#map.cjs');
      MapGL.addProtocol('sky', async (r, stop) => { const [, src, z, x, y] = /^sky:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/.exec(r.url); const c = { x: +x, y: +y, z: +z }; return { data: await (src === 'd' ? Winter.relief(c, stop.signal) : src === 'v' ? Winter.shapes(c, stop.signal) : src === 't' ? Winter.forest(c, stop.signal) : Tiles.image(src, c, stop.signal)) }; });
      await document.fonts?.load("600 20px 'Rubik SemiBold'").catch(() => {});
    })().catch(e => { loading = null; throw e; });
  }

  /* ---------- Hoe het eruitziet ---------- */
  const SNOWY = typeof Winter !== 'undefined';
  function style() {
    const w = SNOWY ? Winter.layers(Winter.look()) : { under: [], over: [] };
    const geo = x => ({ type: 'geojson', data: all([]), ...x }), round = { 'line-cap': 'round', 'line-join': 'round' }, is = (k, v) => ['==', ['get', k], v], c = Look.c;
    const casing = ['case', is('g', 'Black'), '#ffffff', '#0a1420'], dots = [0, 2.6];
    return {
      version: 8, sources: {
        ...(SNOWY ? Winter.sources : {}),
        far: { type: 'raster', tiles: ['sky://w/{z}/{x}/{y}'], tileSize: 256, maxzoom: 14 },
        // Iets kleinere tegels dan gewoon: scherper op een telefoonscherm, zonder veel meer te laden.
        near: { type: 'raster', tiles: ['sky://n/{z}/{x}/{y}'], tileSize: 181, minzoom: 12, maxzoom: 19 },
        pistes: geo(), names: geo(), areas: geo(), route: geo({ tolerance: .2 }), way: geo({ tolerance: .2 }), done: geo({ tolerance: .2 }), now: geo({ tolerance: 0 }), acc: geo(), stick: geo()
      },
      layers: [
        { id: 'plain', type: 'background', paint: { 'background-color': c.ice } },
        { id: 'far', type: 'raster', source: 'far', paint: { 'raster-fade-duration': 160 } },
        { id: 'near', type: 'raster', source: 'near', paint: { 'raster-fade-duration': 160 } },
        ...w.under,
        { id: 'field', type: 'fill', source: 'pistes', filter: is('k', 'a'), paint: { 'fill-color': ['get', 'c'], 'fill-opacity': .16 } },
        { id: 'pisteb', type: 'line', source: 'pistes', filter: is('k', 'p'), layout: round, paint: { 'line-color': casing, 'line-opacity': .6, 'line-width': zoomed(9, 1.6, 12, 4.4, 16, 10) } },
        { id: 'liftb', type: 'line', source: 'pistes', filter: is('k', 'l'), layout: round, paint: { 'line-color': '#0a1420', 'line-opacity': .6, 'line-width': zoomed(9, 1.4, 12, 3.4, 16, 7) } },
        { id: 'piste', type: 'line', source: 'pistes', filter: is('k', 'p'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-width': zoomed(9, 1, 12, 2.8, 16, 7) } },
        { id: 'lift', type: 'line', source: 'pistes', filter: is('k', 'l'), layout: round, paint: { 'line-color': '#ffffff', 'line-width': zoomed(9, .8, 12, 1.7, 16, 3.6) } },
        { id: 'stop', type: 'circle', source: 'pistes', filter: is('k', 's'), minzoom: 11.5, paint: { 'circle-color': '#ffffff', 'circle-stroke-color': '#0a1420', 'circle-stroke-opacity': .75, 'circle-stroke-width': zoomed(11, 1, 16, 2), 'circle-radius': zoomed(11, 2, 16, 6) } },
        { id: 'hop', type: 'line', source: 'route', filter: is('k', 'l'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-opacity': ['get', 'o'], 'line-width': 2.2, 'line-dasharray': dots } },
        { id: 'routeb', type: 'line', source: 'route', filter: ['all', is('k', 'r'), ['>', ['get', 'e'], 0]], layout: round, paint: { 'line-color': c.bg, 'line-opacity': ['get', 'o'], 'line-width': ['+', ['get', 'w'], ['get', 'e']] } },
        { id: 'route', type: 'line', source: 'route', filter: is('k', 'r'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-opacity': ['get', 'o'], 'line-width': ['get', 'w'] } },
        ...['done', 'now'].flatMap(s => [
          { id: s + 'l', type: 'line', source: s, filter: is('k', 'l'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-width': 2.4, 'line-dasharray': dots } },
          { id: s + 'b', type: 'line', source: s, filter: is('k', 'r'), layout: round, paint: { 'line-color': c.bg, 'line-width': 8.5 } },
          { id: s, type: 'line', source: s, filter: is('k', 'r'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-width': 5 } }]),
        // De weg die je gewezen wordt: paars, want dat is geen kleur van een piste.
        { id: 'wayb', type: 'line', source: 'way', filter: ['!=', ['get', 'k'], 'w'], layout: round, paint: { 'line-color': '#ffffff', 'line-width': 11, 'line-opacity': ['get', 'o'] } },
        { id: 'way', type: 'line', source: 'way', filter: is('k', 'p'), layout: round, paint: { 'line-color': '#6b2ff2', 'line-width': 6.5, 'line-opacity': ['get', 'o'] } },
        { id: 'wayl', type: 'line', source: 'way', filter: ['!=', ['get', 'k'], 'p'], layout: round, paint: { 'line-color': '#6b2ff2', 'line-width': 4.5, 'line-dasharray': [.01, 1.9], 'line-opacity': ['get', 'o'] } },
        ...w.over,
        { id: 'acc', type: 'fill', source: 'acc', paint: { 'fill-color': '#0a84ff', 'fill-opacity': .16, 'fill-outline-color': '#0a84ff' } },
        { id: 'names', type: 'symbol', source: 'names', minzoom: 11.6, layout: { 'text-field': ['get', 'n'], 'text-font': ['Rubik SemiBold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11.6, 12, 14, 14, 17, 17], 'text-variable-anchor': ['center', 'bottom', 'top', 'left', 'right'], 'text-radial-offset': .7, 'text-justify': 'auto', 'text-max-width': 11, 'text-padding': 7, 'symbol-sort-key': ['get', 's'] }, paint: { 'text-color': '#ffffff', 'text-halo-color': ['get', 'h'], 'text-halo-width': 2.2, 'text-halo-blur': .4 } },
        // Namen van skigebieden: hoe verder je uitzoomt, hoe meer alleen de grote. Ze maken plaats voor de pistenamen als je er vlak boven zit.
        { id: 'areas', type: 'symbol', source: 'areas', maxzoom: 12.4, filter: ['>=', ['get', 'k'], ['step', ['zoom'], 1400, 4, 600, 5, 250, 6, 90, 7, 30, 8, 8, 9, 0]], layout: { 'text-field': ['get', 'n'], 'text-font': ['Rubik SemiBold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 3, 12, 8, ['interpolate', ['linear'], ['get', 'k'], 50, 12.5, 2000, 15.5], 12, ['interpolate', ['linear'], ['get', 'k'], 50, 15, 2000, 19]], 'text-max-width': 8, 'text-padding': 9, 'text-line-height': 1.1, 'symbol-sort-key': ['-', 0, ['get', 'k']] }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#0a1420', 'text-halo-width': 1.8, 'text-halo-blur': .5, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 12, 1, 12.4, 0] } },
        // Foto's, nummers en je topsnelheid horen bij de kaart zelf. Als losse vakjes erboven liepen ze bij snel schuiven een beeld achter.
        { id: 'stick', type: 'symbol', source: 'stick', layout: { 'icon-image': ['get', 'i'], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'symbol-sort-key': ['get', 'z'], 'symbol-z-order': 'source' } }
      ]
    };
  }
  const COL = { Green: ['#35b36a', '#0c4a28'], Blue: ['#3f9bff', '#0b3f86'], Red: ['#f2453d', '#7c130e'], Black: ['#1b2027', '#1b2027'], Freeride: ['#ffa62b', '#6b3d00'] }, OTHER = ['#c6d0da', '#28323d'];

  // Van de lijnen in een gebied naar wat de kaart tekent. Een naam staat één keer per piste, op het langste stuk.
  function pistes(lines) {
    const draw = [], tag = [], used = new Map(), len = c => { let s = 0; for (let i = 2; i < c.length; i += 2) s += Math.hypot(c[i] - c[i - 2], (c[i + 1] - c[i - 1]) * .69); return s; };
    const list = lines.map(l => [l, len(l.c)]).sort((a, b) => b[1] - a[1]);
    for (const [l, n] of list) {
      const q = []; for (let i = 0; i < l.c.length; i += 2) q.push([l.c[i + 1] / 1e5, l.c[i] / 1e5]); if (q.length < 2) continue;
      const lift = l.k === 'l', [c, h] = lift ? ['#ffffff', '#0a1420'] : COL[l.g] || OTHER;
      const info = { n: l.n || '', g: l.g || '', t: l.t || '', len: Math.round(n * 1.11195), y0: q[0][1], x0: q[0][0] }; draw.push(l.a ? face(q, { k: 'a', c, ...info }) : line(q, { k: lift ? 'l' : 'p', c, ...info })); if (lift) draw.push(point(q[0], { k: 's' }), point(q[q.length - 1], { k: 's' }));
      if (!l.n) continue;
      let at = 0, left = n / 2; while (at < q.length - 2) { const d = Math.hypot((q[at + 1][1] - q[at][1]) * 1e5, (q[at + 1][0] - q[at][0]) * .69e5); if (d >= left) break; left -= d; at++; }
      const a = q[at], b = q[at + 1], d = Math.hypot((b[1] - a[1]) * 1e5, (b[0] - a[0]) * .69e5) || 1, r = Math.min(1, left / d), m = [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r], was = used.get(l.n) || [];
      if (was.some(p => Math.hypot(p[1] - m[1], (p[0] - m[0]) * .69) < .018)) continue; used.set(l.n, [...was, m]); tag.push(point(m, { n: l.n, h, s: -Math.round(n) }));
    }
    return { draw, tag };
  }

  /* ---------- Een kaart maken ---------- */
  function make(el, { active = true, credit = null, mode = 'photo', tilt = false, spare = false } = {}) {
    const gl = new MapGL.Map({
      container: el, style: style(), center: [9.5, 46.6], zoom: 6, maxZoom: 18, minZoom: 2, attributionControl: false, maplibreLogo: false, maxPitch: active ? 74 : 0, pitchWithRotate: active, centerClampedToGround: true, bearingSnap: 9, fadeDuration: 140,
      // De kleine kaart schuift mee met de pagina. Met twee vingers kun je hem wel vergroten en draaien.
      cooperativeGestures: !active, scrollZoom: active, doubleClickZoom: active, keyboard: active, localIdeographFontFamily: 'sans-serif', validateStyle: false
    });
    gl.touchPitch.disable(); el.classList.add('ground');
    const pins = new Map(), data = {}, m = { gl, el, touched: 0, tiles: { good: 0, bad: 0 }, mode, tilt: !!tilt && active && SNOWY, base: mode === 'snow' ? 'land' : 'far' }; let ready = false;
    let sticks = new Map(); const marks = Marks.layer(gl, pins);
    const put = n => { const s = gl.getSource(n); if (s) s.setData(all(data[n] || [])); };
    gl.on('load', () => { ready = true; dress(); if (tilt) m.lean(true, 0); for (const n in data) put(n); });
    /* Winter of foto: de lagen van allebei staan klaar en er is er steeds één zichtbaar. Lijnen en namen krijgen er kleuren bij die
       op die ondergrond goed te lezen zijn: op sneeuw donkere letters met een witte rand, op een foto andersom. */
    function dress() {
      const snow = m.mode === 'snow' && SNOWY, p = SNOWY ? Winter.look() : null, c = Look.c, see = (id, on) => gl.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'), ink = snow && !Look.dark, own = ['get', 'c'];
      for (const l of ['far', 'near']) see(l, !snow); gl.setPaintProperty('plain', 'background-color', snow ? p.ground : c.ice);
      if (SNOWY) {
        if (snow && m.worn !== p) { m.worn = p; Winter.trees(p).forEach((t, k) => gl.hasImage('tree' + k) ? gl.updateImage('tree' + k, t) : gl.addImage('tree' + k, t, { pixelRatio: 3 })); const w = Winter.layers(p); for (const l of [...w.under, ...w.over]) for (const k in l.paint) gl.setPaintProperty(l.id, k, l.paint[k]); }
        for (const l of gl.getStyle().layers) if (l.id.startsWith('s_')) see(l.id, snow && !(m.slow && l.id === 's_tree')); gl.setSky(Winter.air(snow ? p : { sky: '#6faee8', far: '#dcebf8', fog: '#d3e2ef' }));
      }
      gl.setPaintProperty('liftb', 'line-color', ink ? '#ffffff' : '#0a1420'); gl.setPaintProperty('liftb', 'line-opacity', ink ? .95 : .6); gl.setPaintProperty('lift', 'line-color', ink ? p.lift : '#ffffff');
      gl.setPaintProperty('pisteb', 'line-color', ink ? '#ffffff' : ['case', ['==', ['get', 'g'], 'Black'], '#ffffff', '#0a1420']); gl.setPaintProperty('pisteb', 'line-opacity', ink ? .95 : .6); gl.setPaintProperty('stop', 'circle-stroke-color', ink ? p.lift : '#0a1420');
      gl.setPaintProperty('names', 'text-color', ink ? ['get', 'h'] : '#ffffff'); gl.setPaintProperty('names', 'text-halo-color', ink ? '#ffffff' : ['get', 'h']); gl.setPaintProperty('areas', 'text-color', ink ? '#0a1420' : '#ffffff'); gl.setPaintProperty('areas', 'text-halo-color', ink ? '#ffffff' : '#0a1420');
      for (const l of ['hop', 'donel', 'nowl']) gl.setPaintProperty(l, 'line-color', ink ? '#0a1420' : own); for (const l of ['routeb', 'doneb', 'nowb']) gl.setPaintProperty(l, 'line-color', c.bg);
    }
    // Trekt de telefoon het bos niet, dan gaan de losse bomen eruit en blijft alleen de bosgrond over. Schokken is erger dan geen bomen.
    if (spare) { let was = 0, dt = []; gl.on('render', () => { const n = performance.now(), d = n - was; was = n; if (m.slow || m.mode !== 'snow' || gl.getZoom() < 12.4 || !gl.isMoving() || d > 400) return; dt.push(d); if (dt.length < 90) return; const mid = dt.sort((a, b) => a - b)[60]; dt = []; if (mid > 45) { m.slow = true; dress(); } }); }
    gl.on('error', e => { if (e.sourceId === m.base) { m.tiles.bad++; m.onbad?.(); } });
    gl.on('sourcedata', e => { if (e.sourceId === m.base && e.tile?.state === 'loaded' && !m.tiles.good++) m.ongood?.(); });
    for (const k of ['dragstart', 'zoomstart', 'rotatestart', 'drag', 'zoom', 'rotate']) gl.on(k, e => { if (e.originalEvent) m.touched = Date.now(); });

    // Het kompas verschijnt zodra de kaart scheef staat. Een tik zet het noorden weer boven.
    const north = document.createElement('button'); north.className = 'round compass'; north.type = 'button'; north.hidden = true; north.setAttribute('aria-label', 'Turn the map north up');
    north.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l4 9.500H8z" fill="var(--blue)"/><path d="M12 21.500l-4-9.500h8z" fill="var(--mid)"/></svg>';
    north.onclick = e => { e.stopPropagation(); gl.easeTo({ bearing: 0, duration: 320 }); }; el.append(north);
    const turn = () => { const b = gl.getBearing(); north.hidden = Math.abs(b) < .6; north.firstChild.style.transform = `rotateX(${gl.getPitch() * .7}deg) rotate(${-b}deg)`; }; gl.on('rotate', turn); gl.on('pitch', turn);

    // Tikken op een lift of piste, of lang drukken op een lege plek.
    const stuck = p => gl.queryRenderedFeatures([[p.x - 5, p.y - 5], [p.x + 5, p.y + 5]], { layers: ['stick'] }).map(f => sticks.get(f.properties.i)).filter(x => x?.tap).sort((a, b) => b.z - a.z)[0];
    if (active) {
      gl.on('click', e => { const st = marks.hit(e.point) || stuck(e.point); if (st) return st.tap(); if (!m.onspot || gl.getZoom() < 10.6) return; const { x, y } = e.point, r = 13, hit = gl.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]], { layers: ['lift', 'piste', 'field', 'names'] }).sort((a, b) => 'names lift piste field'.indexOf(a.layer.id) - 'names lift piste field'.indexOf(b.layer.id)); let f = hit.find(q => q.layer.id !== 'names'); const t = hit.find(q => q.layer.id === 'names'); if (t) f = (data.pistes || []).find(q => q.properties.n && t.properties.n === q.properties.n && q.properties.k !== 's') || f; m.onspot(f ? { k: f.properties.k === 'l' ? 'l' : 'p', n: f.properties.n, g: f.properties.g, t: f.properties.t, len: f.properties.len, lat: f.properties.y0, lon: f.properties.x0 } : null); });
      let hold = 0; const stay = () => clearTimeout(hold); gl.on('touchstart', e => { stay(); if (e.points?.length > 1) return; hold = setTimeout(() => m.onhold?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }), 600); }); for (const k of ['touchend', 'touchmove', 'touchcancel', 'movestart']) gl.on(k, stay);
    }
    gl.on('click', 'areas', e => { if (marks.hit(e.point) || stuck(e.point)) return; const f = e.features?.[0]; if (f && gl.getZoom() < 12.2) m.onarea?.(f.properties.i); });

    if (credit) { const c = document.createElement('div'); c.className = 'credit'; el.append(c); m.credit = () => { const t = credit(m); if (c._t !== t) { c._t = t; c.innerHTML = t; } }; gl.on('moveend', m.credit); }

    const pad = (t, r, b, l) => { const w = el.clientWidth, h = el.clientHeight, k = Math.min(1, (w - 40) / Math.max(1, l + r), (h - 40) / Math.max(1, t + b)); return { top: t * k, right: r * k, bottom: b * k, left: l * k }; };
    return Object.assign(m, {
      get ready() { return ready; },
      zoom: () => gl.getZoom() + 1, center: () => gl.getCenter(), turned: () => gl.getBearing(), size: () => ({ x: el.clientWidth, y: el.clientHeight }),
      at: (x, y) => gl.unproject([x, y]), resize: () => gl.resize(), on: (k, f) => gl.on(k, f),
      box() { const b = gl.getBounds(); return { s: b.getSouth(), n: b.getNorth(), w: b.getWest(), e: b.getEast() }; },
      // Is deze plek te zien, met wat ruimte tot de randen?
      sees(lat, lon, [t = 0, r = 0, b = 0, l = 0] = []) { const p = gl.project([lon, lat]); return p.x >= l && p.x <= el.clientWidth - r && p.y >= t && p.y <= el.clientHeight - b; },
      /* Past alles in de vrije ruimte? Zo niet, een stukje uitzoomen rond het midden daarvan. In 3D telt de hoogte mee: wie veel lager staat,
         zakt anders onder het paneel. */
      snug(list, [t, r, b, l]) {
        if (list.every(([lat, lon]) => m.sees(lat, lon, [t, r, b, l]))) return true; const W = el.clientWidth, H = el.clientHeight, x = (l + W - r) / 2, y = (t + H - b) / 2, P = list.map(([lat, lon]) => gl.project([lon, lat])), X = P.map(p => p.x), Y = P.map(p => p.y), mid = a => (Math.min(...a) + Math.max(...a)) / 2;
        const k = Math.max((Math.max(...X) - Math.min(...X)) / Math.max(40, W - l - r), (Math.max(...Y) - Math.min(...Y)) / Math.max(40, H - t - b)); gl.panBy([mid(X) - x, mid(Y) - y], { duration: 0 }); if (k > .95) gl.jumpTo({ zoom: Math.max(3, gl.getZoom() - Math.min(1.2, Math.log2(k) + .12)) }); return false;
      },
      view(lat, lon, zoom = m.zoom(), { ms = 0, dy = 0, turn } = {}) { gl.easeTo({ center: [lon, lat], zoom: zoom - 1, offset: [0, dy], duration: ms, ...(turn == null ? {} : { bearing: turn }) }); },
      /* `up` is de richting waarin de berg omhoog gaat. In 3D kijk je daarheen, zoals op een pistekaart: het dal vooraan, de toppen achteraan.
         De kaart ligt dan schuin en wordt in de hoogte korter, dus er past meer in beeld. */
      fit(list, { space = [24, 24, 24, 24], max = 16, turn = 0, ms = 0, up = null } = {}) {
        if (m.tilt && active && list.length) {
          const b = up ?? gl.getBearing(), r = b * Math.PI / 180, X = (lon, lat) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2], c = Math.cos(r), s = Math.sin(r); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
          for (const [lat, lon] of list) { const [x, y] = X(lon, lat), u = x * c + y * s, v = y * c - x * s; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); }
          const p = pad(...space), W = el.clientWidth - p.left - p.right, H = el.clientHeight - p.top - p.bottom, z = Math.min(max - 1, Math.log2(Math.min(W / Math.max(1e-7, x1 - x0) / 512 * .84, H / Math.max(1e-7, y1 - y0) / 512 * 1.35))), u = (x0 + x1) / 2, v = (y0 + y1) / 2, x = u * c - v * s, y = u * s + v * c;
          return void gl.easeTo({ center: [x * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI], zoom: z, bearing: b, pitch: 58, offset: [(p.left - p.right) / 2, (p.top - p.bottom) / 2 + H * .05], duration: ms, animate: ms > 0 });
        }
        let a = 90, b = 180, c = -90, d = -180; for (const [lat, lon] of list) { a = Math.min(a, lat); b = Math.min(b, lon); c = Math.max(c, lat); d = Math.max(d, lon); } if (c < a) return;
        gl.fitBounds([[b, a], [d, c]], { padding: pad(...space), maxZoom: max - 1, bearing: turn, duration: ms, animate: ms > 0 });
      },
      /* De camera van de replay. Zolang die loopt, bepaalt de vlucht zelf hoe hoog het midden ligt; anders gaat het beeld bij elke hobbel
         in het land op en neer. */
      glide(on) { if (!m.tilt && on) return; gl.setCenterClampedToGround(!on); },
      eye(c) { if (!c) { const q = gl.getCenter(); return { lat: q.lat, lon: q.lng, b: gl.getBearing(), p: gl.getPitch(), z: gl.getZoom(), e: gl.getCenterElevation?.() || 0 }; } gl.jumpTo({ center: [c.lon, c.lat], bearing: c.b, pitch: c.p, zoom: c.z, elevation: c.e }); },
      set(n, f) { data[n] = f; if (ready) put(n); },
      paint() { if (ready) dress(); marks.fresh(); },
      // Van winter naar foto en terug.
      wear(mode) { if (m.mode === mode) return; m.mode = mode; m.base = mode === 'snow' ? 'land' : 'far'; m.tiles.good = m.tiles.bad = 0; if (ready) dress(); m.credit?.(); },
      /* 3D aan of uit. Aan: de bergen komen omhoog en de kaart kantelt. Uit: eerst terug naar recht van boven, dan pas plat. */
      lean(on, ms = 700, pitch = 58) {
        if (!SNOWY || !active) return; m.tilt = on; if (!ready) { tilt = on; return; }
        if (on) { gl.setMaxPitch(74); gl.setTerrain({ source: 'dem', exaggeration: 1.25 }); gl.touchPitch.enable(); gl.easeTo({ pitch, duration: ms }); }
        else { gl.touchPitch.disable(); const flat = () => { if (!m.tilt) gl.setTerrain(null); }; if (ms) { gl.once('moveend', flat); gl.easeTo({ pitch: 0, duration: ms }); } else { gl.jumpTo({ pitch: 0 }); flat(); } }
      },
      again() { m.tiles.good = m.tiles.bad = 0; for (const s of ['far', 'near', 'dem', 'hill', 'land']) { const x = gl.getSource(s); if (x) x.setTiles(x.tiles); } },
      // Iets dat altijd rechtop op zijn plek staat: een vriend, een vlag, of waar je bent. Hoe het eruitziet staat in marks.js.
      pin(id, lat, lon, look, { z = 1, tap } = {}) { pins.set(id, { id, lat, lon, look, z, tap }); marks.again(); },
      /* Vaste plaatjes op de kaart: [{i, lat, lon, z, draw, tap}]. draw() geeft een getekend vlak op drievoudige grootte; dezelfde i is hetzelfde plaatje. */
      stick(list) {
        const old = sticks; sticks = new Map(list.map(p => [p.i, p])); const mine = sticks, show = () => m.set('stick', list.filter(p => gl.hasImage(p.i)).map(p => ({ type: 'Feature', properties: { i: p.i, z: p.z || 0 }, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } })));
        const go = async () => {
          if (mine !== sticks) return; let late = false; show();
          await Promise.all(list.filter(p => !gl.hasImage(p.i)).map(async p => { try { const c = await p.draw(); if (mine !== sticks || gl.hasImage(p.i)) return; gl.addImage(p.i, c.getContext('2d').getImageData(0, 0, c.width, c.height), { pixelRatio: 3 }); late = true; } catch (e) { /* zonder plaatje geen vlak */ } }));
          if (mine !== sticks) return; if (late) show(); for (const i of old.keys()) if (!mine.has(i) && gl.hasImage(i)) gl.removeImage(i);
        };
        ready ? go() : gl.once('load', go);
      },
      sticks: () => [...sticks.values()], hush: on => { if (ready) gl.setLayoutProperty('stick', 'visibility', on ? 'none' : 'visible'); },
      unpin(from) { for (const id of [...pins.keys()]) if (id === from || id.startsWith(from + '.')) pins.delete(id); marks.again(); },
      plain: on => marks.hide(on),
      pins: from => [...pins].filter(([id]) => id.startsWith(from + '.')).map(([id, p]) => ({ id, lat: p.lat, lon: p.lon })),
      // Het blauwe stipje zoals je dat van je telefoon kent, met een lichte cirkel zo groot als de gps onzeker is.
      me(lat, lon, r) {
        if (lat == null) { m.unpin('me'); return m.set('acc', []); }
        m.pin('me', lat, lon, Marks.me, { z: 6 }); const o = [], y = Math.min(r || 0, 3000) / 111320, x = y / Math.cos(lat * Math.PI / 180); if (r > 12) for (let i = 0; i <= 48; i++) o.push([lon + Math.cos(i / 24 * Math.PI) * x, lat + Math.sin(i / 24 * Math.PI) * y]); m.set('acc', o.length ? [face(o, {})] : []);
      }
    });
  }
  /* Tekent de pistes en liften van wat er nu in beeld is. `get` haalt een gebied op, `key` zegt in welk gebied een plek ligt. */
  async function cover(m, get, key, on = true) {
    const n = m.turn = (m.turn || 0) + 1, b = m.box(), cells = new Set(), show = (id, f, t) => { if (m.shown === id) return; m.shown = id; m.set('pistes', f); m.set('names', t); m.credit?.(); };
    if (!on || m.zoom() < 10.5) return show('', [], []);
    if (m.gl.getPitch() > 25) {
      // Schuin kijk je tot aan de horizon. Dan tellen de gebieden vlakbij en een stuk de kijkrichting in.
      const c = m.center(), px = 78271.5 * Math.cos(c.lat * Math.PI / 180) / 2 ** m.gl.getZoom(), { x: W, y: H } = m.size(), t = m.turned() * Math.PI / 180, far = Math.min(16000, H * px * 2.6);
      for (let i = -2; i <= 6; i++) for (let j = -4; j <= 4; j++) { const f = i / 6 * far, s = j / 4 * Math.min(12000, Math.max(W * px * .8, f * .5)); cells.add(key([c.lat + (f * Math.cos(t) - s * Math.sin(t)) / 111320, c.lng + (f * Math.sin(t) + s * Math.cos(t)) / 111320 / Math.cos(c.lat * Math.PI / 180)])); }
    } else for (let y = 0; y <= 6; y++) for (let x = 0; x <= 6; x++) cells.add(key([b.s + (b.n - b.s) * y / 6, b.w + (b.e - b.w) * x / 6]));
    const areas = []; for (const k of cells) { const a = await get(k); if (a) areas.push([a.spare ? k + 'r' : k, a]); }
    if (n !== m.turn) return; const id = areas.map(a => a[0]).sort().join(); if (m.shown === id) return;
    const seen = new Set(), lines = areas.flatMap(([, a]) => a.lines).filter(l => { const k = l.c.slice(0, 6).join() + l.c.length; return !seen.has(k) && seen.add(k); }), { draw, tag } = pistes(lines.map(l => l.n && l.k === 'p' ? { ...l, n: Area.title(l, lines) } : l)); show(id, draw, tag);
  }
  const PISTES = 'pistes © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://openskimap.org">OpenSkiMap</a>';
  const credit = m => [m.shown && PISTES, m.mode === 'snow' ? Winter.credit() : Earth.credit(m)].filter(Boolean).join(', ');
  return { load, make, pistes, cover, credit, line, point, COL, OTHER };
})();
if (typeof module !== 'undefined') module.exports = Ground;
