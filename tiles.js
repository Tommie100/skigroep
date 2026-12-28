/* Kaartbeelden, ook zonder internet. Een bewaard gebied is een map met losse beelden (tegels) op de telefoon.
   Alleen van bronnen waar dat mag. Bronnen: w = de hele wereld (Sentinel-2), n = luchtfoto van het land zelf. */
const Tiles = (() => {
  const LEVELS = { photo: { w: [8, 14], n: [12, 16] }, snow: { d: [8, 14], v: [8, 14] } }, WANT = { w: null, n: null }, LIMIT = 1500;
  const col = (lon, z) => (lon + 180) / 360 * 2 ** z, row = (lat, z) => { const r = lat * Math.PI / 180; return (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * 2 ** z; };
  // De tegels van een gebied [zuid, west, noord, oost] op één niveau.
  const span = ([s, w, n, e], z) => ({ x0: Math.floor(col(w, z)), x1: Math.floor(col(e, z)), y0: Math.floor(row(n, z)), y1: Math.floor(row(s, z)) });
  let areas = [], disk = null, stop = false, busy = null;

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
  async function load(url, signal, far) {
    let r; try { r = await fetch(url, { signal }); } catch (e) {
      // Een enkele bron staat het laden in een webpagina niet toe. De app zelf mag dat wel.
      if (!far || signal?.aborted || navigator.onLine === false || !disk?.direct) throw e; r = await disk.fetch(url); if (r.status !== 200) throw r.status ? Error(r.status) : e; return bytes(r.data);
    }
    if (!r.ok) throw Error(r.status); return r.arrayBuffer();
  }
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
    const steps = [local && [disk.url(local)], (navigator.onLine !== false || !up) && [net, null, true], up && [disk.url(up.at), up]].filter(Boolean); let bad; if (!local && up && navigator.onLine === false) lack = true;
    for (const [u, part, far] of steps) try { const d = await load(u, signal, far); return part || white ? await redraw(d, part, white) : d; } catch (e) { bad = e; if (signal?.aborted) throw e; if (far && !/^\d+$/.test(e.message)) lack = true; }
    throw bad || Error('geen beeld');
  }
  return { get areas() { return areas; }, get busy() { return busy; }, halt() { stop = true; }, keep, open, save, drop, find, above, plan, box, at, covered, clear, image, raw, get lack() { const l = lack; lack = false; return l; }, want(src, url, cut) { WANT[src] ||= [url, cut]; } };
})();
if (typeof module !== 'undefined') module.exports = Tiles;
