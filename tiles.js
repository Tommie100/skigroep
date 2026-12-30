/* Kaartbeelden, ook zonder internet. Een bewaard gebied is een map met losse beelden (tegels) op de telefoon.
   Alleen van bronnen waar dat mag. Bronnen: w = de hele wereld (Sentinel-2), n = luchtfoto van het land zelf. */
const Tiles = (() => {
  const LEVELS = { photo: { w: [8, 14], n: [12, 16] }, snow: { d: [8, 14], v: [8, 14] } }, WANT = { w: null, n: null }, LIMIT = 1500;
  const col = (lon, z) => (lon + 180) / 360 * 2 ** z, row = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * 2 ** z; };
  // De tegels van een gebied [zuid, west, noord, oost] op één niveau.
  const span = ([s, w, n, e], z) => ({ x0: Math.floor(col(w, z)), x1: Math.floor(col(e, z)), y0: Math.floor(row(n, z)), y1: Math.floor(row(s, z)) });
  let areas = [], disk = null, stop = false, busy = null;

  /* ---------- Onthouden ----------
     Wat je één keer hebt gezien, blijft op de telefoon staan. Dat scheelt data en batterij, en op de berg is de kaart er dan ook zonder
     bereik. Hooguit MOST bytes; wat je het langst niet hebt gezien, gaat er als eerste uit. Lukt er iets niet, dan gaat het gewoon via het internet. */
  const Attic = (() => {
    const MOST = 150e6, OLD = 45 * 864e5; let db = null, size = -1, busy = false, bad = 0;
    const want = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), hurry = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('traag')), ms))]);
    function base() {
      if (typeof indexedDB === 'undefined' || bad > 4) return Promise.reject(Error('geen opslag'));
      return db ||= (async () => { const r = indexedDB.open('kaart', 1); r.onupgradeneeded = () => { r.result.createObjectStore('beeld'); r.result.createObjectStore('lijst', { keyPath: 'u' }).createIndex('t', 't'); }; const d = await want(r); d.onclose = d.onversionchange = () => { db = null; }; return d; })().catch(e => { db = null; throw e; });
    }
    const slip = e => { if (e?.message === 'traag') return; bad++; db = null; }; // traag is niet stuk: de telefoon kan het even druk hebben
    async function tidy() {
      if (busy) return; busy = true;
      try {
        const d = await base(), all = await want(d.transaction('lijst').objectStore('lijst').index('t').getAll()); size = all.reduce((a, x) => a + x.s, 0); const now = Date.now(), out = [];
        for (const x of all) if (size > MOST * .85 && (size > MOST || out.length) || now - x.t > OLD * 2) { size -= x.s; out.push(x.u); }
        if (out.length) { const t = d.transaction(['beeld', 'lijst'], 'readwrite'); for (const u of out) { t.objectStore('beeld').delete(u); t.objectStore('lijst').delete(u); } }
      } catch (e) { slip(e); } finally { busy = false; }
    }
    return {
      async get(u) {
        try {
          const d = await hurry(base(), 4000), t = d.transaction(['beeld', 'lijst']), [b, x] = await hurry(Promise.all([want(t.objectStore('beeld').get(u)), want(t.objectStore('lijst').get(u))]), 4000); if (!b || !x) return null;
          const now = Date.now(); if (now - x.t0 > OLD && navigator.onLine !== false) return null; if (now - x.t > 864e5) d.transaction('lijst', 'readwrite').objectStore('lijst').put({ ...x, t: now }); return b;
        } catch (e) { slip(e); return null; }
      },
      async put(u, b) {
        try { if (!(b?.byteLength >= 0) || b.byteLength > 3e6) return; const d = await base(), t = d.transaction(['beeld', 'lijst'], 'readwrite'), now = Date.now(); t.objectStore('beeld').put(b, u); t.objectStore('lijst').put({ u, s: b.byteLength + 200, t: now, t0: now }); if (size < 0) return tidy(); size += b.byteLength + 200; if (size > MOST) tidy(); } catch (e) { slip(e); }
      },
      tidy, get size() { return size; }
    };
  })();

  // Zit deze tegel in een bewaard gebied? Geeft het pad op de telefoon.
  function find(src, { x, y, z }) {
    for (const a of areas) { const l = LEVELS[a.map]?.[src]; if (!l || z < l[0] || z > Math.min(l[1], a.z)) continue; const r = span(a.b, z); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return `${a.id}/${src}_${z}_${x}_${y}.jpg`; }
    return '';
  }
  // Verder ingezoomd dan bewaard: neem het stuk uit de tegel die er wel is.
  function above(src, { x, y, z }) { for (let k = 1; k <= 5 && z - k >= 0; k++) { const at = find(src, { x: x >> k, y: y >> k, z: z - k }); if (at) { const n = 2 ** k; return { at, n, x: x % n, y: y % n }; } } return null; }
  // Wat er opgehaald moet worden. Is het te veel, dan een niveau minder scherp.
  function plan(map, b) {
    for (let top = 16; ; top--) {
      const out = [];
      for (const [src, [from, to]] of Object.entries(LEVELS[map])) for (let z = from; z <= Math.min(to, top); z++) { const r = span(b, z); for (let x = r.x0; x <= r.x1; x++) for (let y = r.y0; y <= r.y1; y++) { const url = WANT[src]?.[0]({ x, y, z }); if (url) out.push({ src, x, y, z, url }); } }
      if (out.length <= LIMIT || top <= 14) return { list: out, z: top };
    }
  }
  // Een gebied rond een punt, in kilometers van het midden tot de rand.
  const box = (lat, lon, ky, kx) => { const a = ky / 111.2, o = kx / 111.2 / Math.cos(lat * Math.PI / 180); return [lat - a, lon - o, lat + a, lon + o].map(v => +v.toFixed(5)); };
  const holds = (a, lat, lon) => lat >= a.b[0] && lat <= a.b[2] && lon >= a.b[1] && lon <= a.b[3];
  const at = (lat, lon, map) => areas.find(a => (!map || a.map === map) && holds(a, lat, lon)) || null;
  // Al bewaard, op een randje na.
  const covered = (map, b) => areas.find(a => { const h = (b[2] - b[0]) * .08, w = (b[3] - b[1]) * .08; return a.map === map && a.b[0] <= b[0] + h && a.b[1] <= b[1] + w && a.b[2] >= b[2] - h && a.b[3] >= b[3] - w; }) || null;

  /* Bewaart een gebied. Rustig aan: hooguit vier tegelijk en acht per seconde, en even wachten als een server daarom vraagt. */
  async function save({ map, name, b }, progress = () => {}) {
    if (busy) throw Error('bezig');
    const { list, z } = plan(map, b), id = 'm' + Date.now().toString(36); stop = false; busy = { done: 0, all: list.length };
    let i = 0, done = 0, bad = 0, none = 0, size = 0, next = Date.now();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const one = async t => {
      for (let n = 0; ; n++) {
        const pause = next - Date.now(); next = Math.max(next, Date.now()) + 125; if (pause > 0) await wait(pause);
        if (stop) return;
        const r = await disk.fetch(t.url).catch(() => ({ status: 0 }));
        if (r.status === 200 && r.size) { await disk.write(`${id}/${t.src}_${t.z}_${t.x}_${t.y}.jpg`, r.data); size += r.size; return; }
        // Buiten het land bestaat een tegel soms niet. Dat is geen fout.
        if (r.status >= 400 && r.status < 500 && r.status !== 429) { none++; if (r.status === 403 && none > 40 && !size) stop = true; return; }
        if (n > 2) { bad++; if (bad > 25 && bad > done * .1) stop = true; return; }
        await wait((r.status === 429 ? 6000 : 1200) * (n + 1));
      }
    };
    try {
      await Promise.all(Array.from({ length: 4 }, async () => { while (i < list.length && !stop) { await one(list[i++]); if (stop) break; busy.done = ++done; progress(done, list.length, size); } }));
      if (stop || !size || bad > list.length * .1) { const halted = stop && bad <= 25 && size; await disk.drop(id); throw Error(halted ? 'gestopt' : 'mislukt'); }
      const a = { id, map, name, b, z, size, n: list.length, t: Date.now() }; areas.push(a); await disk.index(areas); return a;
    } catch (e) { areas = areas.filter(a => a.id !== id); await disk.drop(id).catch(() => {}); throw e; } finally { busy = null; }
  }
  const keep = () => disk.index(areas);
  async function drop(id) { areas = areas.filter(a => a.id !== id); await disk.index(areas); await disk.drop(id).catch(() => {}); }
  async function open(d) { disk = d; const got = await d.open(); areas = (Array.isArray(got) ? got : []).filter(a => a && LEVELS[a.map] && Array.isArray(a.b)); await d.tidy?.(areas.map(a => a.id)); }

  /* ---------- Tonen ----------
     Eerst wat er bewaard is, dan het internet, en anders een uitvergroot stuk van wat bewaard is.
     `cut` maakt het wit van een luchtfoto die bij de grens ophoudt doorzichtig. */
  function clear(d) { for (let i = 0; i < d.length; i += 4) if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) d[i + 3] = 0; return d; }
  const DOT = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
  // Knipt een stuk uit een beeld en maakt zo nodig het wit doorzichtig.
  async function redraw(data, part, white) {
    const img = await createImageBitmap(new Blob([data])), n = part?.n || 1, w = img.width / n, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: white }); c.width = c.height = 256;
    g.drawImage(img, (part?.x || 0) * w, (part?.y || 0) * w, w, w, 0, 0, 256, 256); img.close?.(); if (white) { const p = g.getImageData(0, 0, 256, 256); clear(p.data); g.putImageData(p, 0, 0); }
    return (await new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('geen beeld')), 'image/png'))).arrayBuffer();
  }
  const bytes = async d => d instanceof Blob ? d.arrayBuffer() : Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer;
  const sleep = ms => new Promise(r => setTimeout(r, ms)), shy = new Set(), asked = new Map();
  // Eén poging, met een grens aan het wachten: met half bereik blijft een verzoek anders eindeloos hangen.
  async function once(url, signal, ms) {
    const c = new AbortController(), stop = () => c.abort(), t = ms && setTimeout(stop, ms); signal?.addEventListener('abort', stop, { once: true });
    try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw Error(r.status); return await r.arrayBuffer(); }
    catch (e) { throw c.signal.aborted && !signal?.aborted ? Error('te traag') : e; } finally { clearTimeout(t); signal?.removeEventListener('abort', stop); }
  }
  async function fetched(url, signal) {
    const host = url.split('/')[2];
    for (let n = 0; ; n++) {
      let bad; if (!shy.has(host)) try { return await once(url, signal, [12000, 20000, 30000][n]); } catch (e) { bad = e; if (signal?.aborted || /^\d+$/.test(e.message)) throw e; }
      // Een enkele bron staat het laden in een webpagina niet toe. De app zelf mag dat wel.
      if (disk?.direct && navigator.onLine !== false && bad?.message !== 'te traag') { const r = await disk.fetch(url).catch(() => ({ status: 0 })); if (r.status === 200) { shy.add(host); return bytes(r.data); } if (r.status) throw Error(r.status); }
      if (signal?.aborted || n > 1 || navigator.onLine === false) throw bad || Error('geen verbinding'); await sleep(800 * (n + 1)); if (signal?.aborted) throw Error('gestopt');
    }
  }
  /* Vragen twee lagen om hetzelfde beeld, dan gaat er één verzoek de deur uit. Pas als niemand het meer nodig heeft, stopt het. */
  const plain = u => u.replace(/(openfreemap\.org\/planet)\/[^/]+\//, '$1/'); // elke week een ander adres, met dezelfde bergen
  function shared(url, signal) {
    let q = asked.get(url); if (!q) { const c = new AbortController(); q = { n: 0, c, p: (async () => { const name = plain(url), old = await Attic.get(name); if (old) return old; const d = await fetched(url, c.signal); Attic.put(name, d); return d; })().finally(() => { if (asked.get(url) === q) asked.delete(url); }) }; q.p.catch(() => {}); asked.set(url, q); }
    q.n++; return new Promise((ok, no) => { const quit = () => { if (!--q.n) { q.c.abort(); if (asked.get(url) === q) asked.delete(url); } no(new DOMException('gestopt', 'AbortError')); }; if (signal?.aborted) return quit(); signal?.addEventListener('abort', quit, { once: true }); q.p.then(d => { signal?.removeEventListener('abort', quit); ok(d.slice(0)); }, e => { signal?.removeEventListener('abort', quit); no(e); }); });
  }
  const load = (url, signal, far) => far ? shared(url, signal) : once(url, signal);
  // Is er een beeld uitgebleven door de verbinding? Dan laadt de kaart opnieuw zodra die terug is.
  let lack = false;
  // De kale inhoud van een tegel: eerst wat er bewaard is, dan het internet. Voor de hoogtes en vormen van de winterkaart.
  async function raw(src, c, signal) {
    const local = find(src, c); if (local) try { return await load(disk.url(local), signal); } catch (e) { if (signal?.aborted) throw e; if (navigator.onLine === false) throw Error(404); }
    const net = WANT[src]?.[0](c); if (!net) throw Error('geen beeld'); try { return await load(net, signal, true); } catch (e) { if (!signal?.aborted && !/^\d+$/.test(e.message)) lack = true; throw e; }
  }
  // Het beeld van één tegel. Zonder bron op deze plek is hij doorzichtig.
  async function image(src, c, signal) {
    const [url, cut] = WANT[src] || [], net = url?.(c); if (!net) return DOT.slice().buffer;
    const local = find(src, c), up = !local && above(src, c), white = !!cut?.(c);
    const steps = [local && [disk.url(local)], [net, null, true], up && [disk.url(up.at), up]].filter(Boolean); let bad; if (!local && up && navigator.onLine === false) lack = true;
    for (const [u, part, far] of steps) try { const d = await load(u, signal, far); return part || white ? await redraw(d, part, white) : d; } catch (e) { bad = e; if (signal?.aborted) throw e; if (far && !/^\d+$/.test(e.message)) lack = true; }
    throw bad || Error('geen beeld');
  }
  return { get areas() { return areas; }, get busy() { return busy; }, halt() { stop = true; }, keep, open, save, drop, find, above, plan, box, at, covered, clear, image, raw, get lack() { const l = lack; lack = false; return l; }, want(src, url, cut) { WANT[src] ||= [url, cut]; }, attic: Attic };
})();
if (typeof module !== 'undefined') module.exports = Tiles;
