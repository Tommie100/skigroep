/* Pistes en liften uit OpenStreetMap: namen bij je afdalingen, en lijnen op de kaart zonder internet.
   Het gebied wordt in vakken van ongeveer 9 bij 9 kilometer opgehaald en daarna op de telefoon bewaard. */
const Area = (() => {
  const BLOCK = 10, DLAT = .08, DLON = .12, RAD = Math.PI / 180, OLD = 90 * 864e5;
  const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  const GRADE = { novice: 'Green', easy: 'Blue', intermediate: 'Red', advanced: 'Black', expert: 'Black', extreme: 'Black', freeride: 'Freeride' };
  // De kleuren verschillen per werelddeel: een blauwe piste in Amerika is zwaarder dan een blauwe in de Alpen.
  function grade(d, lat, lon) {
    const america = (lat > 5 && lon < -52) || (lat < 0 && lon > 95) || (lat > 5 && lat < 50 && lon > 90 && lon < 129.5), japan = lat > 30 && lat < 46 && lon >= 129.5 && lon < 146;
    return (america || japan) && d === 'easy' ? 'Green' : america && d === 'intermediate' ? 'Blue' : GRADE[d] || '';
  }
  const LIFTS = 'gondola|cable_car|chair_lift|mixed_lift|drag_lift|t-bar|j-bar|platter|rope_tow|magic_carpet';
  const key = (lat, lon) => `${Math.floor(lat / DLAT)}_${Math.floor(lon / DLON)}`;
  const box = k => { const [a, b] = k.split('_').map(Number); return [a * DLAT, b * DLON, (a + 1) * DLAT, (b + 1) * DLON]; };

  const query = k => `[out:json][timeout:30][bbox:${box(k).map(x => x.toFixed(4)).join()}];(way["piste:type"="downhill"];relation["piste:type"="downhill"];way["aerialway"~"^(${LIFTS})$"];way["railway"="funicular"];nwr["landuse"="winter_sports"]["name"];);out geom qt;`;

  function label(t) {
    const name = (t.name || t['piste:name'] || '').trim(), ref = (t['piste:ref'] || t.ref || '').trim();
    if (!name) return ref ? 'Piste ' + ref : '';
    if (/^\d+[a-z]?$/i.test(name)) return 'Piste ' + name;
    return ref && ref.length < 5 && !name.includes(ref) ? `${ref} ${name}` : name;
  }

  // Een lijn als korte tekst: steeds het verschil met het vorige punt, in tekens van zes bits. En weer terug.
  function squeeze(c) {
    let s = '', y = 0, x = 0; const put = v => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { s += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } s += String.fromCharCode(v + 63); };
    for (let i = 0; i < c.length; i += 2) { put(c[i] - y); put(c[i + 1] - x); y = c[i]; x = c[i + 1]; } return s;
  }
  function stretch(s) {
    const c = []; let i = 0, y = 0, x = 0; const get = () => { let v = 0, n = 0, b; do { b = s.charCodeAt(i++) - 63; v |= (b & 31) << n; n += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < s.length) { y += get(); x += get(); c.push(y, x); } return c;
  }

  // Maakt van het antwoord van de server een kleine lijst: {k: p(iste) of l(ift), n: naam, g: kleur, a: vlak, c: [lat, lon, ...]}.
  function compact(json) {
    const lines = [], places = [], seen = new Set();
    const coords = g => { const o = []; for (const q of g || []) if (q) o.push(Math.round(q.lat * 1e5), Math.round(q.lon * 1e5)); return o; };
    const named = new Map();
    // Een piste kan als relatie uit meerdere wegen bestaan; de naam staat dan op de relatie.
    for (const e of json.elements || []) if (e.type === 'relation' && e.tags?.['piste:type']) for (const m of e.members || []) if (m.type === 'way') named.set(m.ref, e.tags);
    const put = (id, t, geometry) => {
      if (seen.has(id)) return; const c = coords(geometry); if (c.length < 4) return; seen.add(id);
      const lift = !!(t.aerialway || t.railway), up = named.get(id), all = up ? { ...up, ...t } : t;
      const closed = c[0] === c[c.length - 2] && c[1] === c[c.length - 1];
      lines.push({ k: lift ? 'l' : 'p', n: lift ? (t.name || '').trim() : label(all), ...(lift ? { t: t.aerialway || 'funicular' } : { g: grade(all['piste:difficulty'], c[0] / 1e5, c[1] / 1e5) }), ...(!lift && closed && t.area !== 'no' && c.length > 6 && (t.area === 'yes' || !t['piste:oneway']) ? { a: 1 } : {}), c });
    };
    for (const e of json.elements || []) {
      const t = e.tags || {};
      if (t.landuse === 'winter_sports' && t.name) { const b = e.bounds; if (b) places.push({ n: t.name, b: [b.minlat, b.minlon, b.maxlat, b.maxlon] }); if (!t['piste:type']) continue; }
      if (e.type === 'way') put(e.id, t, e.geometry);
      else if (e.type === 'relation') for (const m of e.members || []) if (m.type === 'way' && m.geometry) put(m.ref, t, m.geometry);
    }
    return { at: Date.now(), lines, places };
  }

  /* ---------- Koppelen ---------- */
  const inside = (x, y, c) => { let r = false; for (let i = 0, j = c.length - 2; i < c.length; j = i, i += 2) if ((c[i] > y) !== (c[j] > y) && x < (c[j + 1] - c[i + 1]) * (y - c[i]) / (c[j] - c[i]) + c[i + 1]) r = !r; return r; };
  // Afstand in meters van een punt (in 1e-5 graden) tot een lijn of vlak.
  function away(y, x, l, K) {
    if (l.a && inside(x, y, l.c)) return 0;
    let best = Infinity; const c = l.c, M = 1.11195;
    for (let i = 0; i < c.length - 2; i += 2) {
      const ay = (c[i] - y) * M, ax = (c[i + 1] - x) * K, by = (c[i + 2] - y) * M, bx = (c[i + 3] - x) * K, dy = by - ay, dx = bx - ax, n = dx * dx + dy * dy, f = n ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / n)) : 0;
      best = Math.min(best, (ax + f * dx) ** 2 + (ay + f * dy) ** 2);
    }
    return Math.sqrt(best);
  }
  function samples(p, s) { const o = []; let l = null; for (const q of p) { if (q.t < s.t0) continue; if (q.t > s.t1) break; if (!l || Ski.dist(l, q) >= 30) { o.push([Math.round(q.lat * 1e5), Math.round(q.lon * 1e5)]); l = q; } } return o; }
  const bounds = l => { if (!l.b) { l.b = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < l.c.length; i += 2) { l.b[0] = Math.min(l.b[0], l.c[i]); l.b[1] = Math.max(l.b[1], l.c[i]); l.b[2] = Math.min(l.b[2], l.c[i + 1]); l.b[3] = Math.max(l.b[3], l.c[i + 1]); } } return l.b; };
  /* Dezelfde piste staat vaak deels met en deels zonder nummer op de kaart: "2 Weissmiespiste" en "Weissmiespiste". Is er vlakbij
     precies één met een nummer, dan heet hij overal zo. Anders zijn het voor de beste tijden ineens twee pistes. */
  const known = new WeakMap(), NR = /^\d+[a-z]? (?=\D)/;
  function full(l, lines) {
    if (NR.test(l.n)) return l.n;
    let nr = known.get(lines); if (!nr) { nr = new Map(); for (const x of lines) if (x.k === 'p' && x.n && NR.test(x.n)) { const b = x.n.replace(NR, ''); nr.has(b) ? nr.get(b).push(x) : nr.set(b, [x]); } known.set(lines, nr); }
    const b = bounds(l), m = 1200, near = new Set((nr.get(l.n) || []).filter(x => { const c = bounds(x); return c[1] >= b[0] - m && c[0] <= b[1] + m && c[3] >= b[2] - m && c[2] <= b[3] + m; }).map(x => x.n));
    return near.size === 1 ? [...near][0] : l.n;
  }
  // Verdeelt een stuk over de lijnen die het volgt. Geeft per naam het aandeel, in de volgorde waarin je er was.
  function follow(pts, lines, reach) {
    const out = new Map(); if (!pts.length) return { list: [], share: 0 };
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [y, x] of pts) { a = Math.min(a, y); b = Math.max(b, y); c = Math.min(c, x); d = Math.max(d, x); }
    const K = 1.11195 * Math.cos((a + b) / 2e5 * RAD), m = reach / K, near = lines.filter(l => { bounds(l); return l.b[1] >= a - m && l.b[0] <= b + m && l.b[3] >= c - m && l.b[2] <= d + m; });
    let hit = 0;
    for (const [y, x] of pts) {
      let best = null, r = reach;
      for (const l of near) { const q = away(y, x, l, K) + (l.n ? 0 : 14); if (q < r) { r = q; best = l; } }
      if (!best) continue; hit++;
      if (best.n) { const n = full(best, lines), o = out.get(n) || { n, g: best.g, t: best.t, k: 0 }; o.k++; o.g ||= best.g; out.set(n, o); }
    }
    return { list: [...out.values()].map(o => ({ ...o, share: o.k / pts.length })), share: hit / pts.length };
  }
  /* Eén naam per afdaling: de piste waar je het langst op zat. Zijn er twee ongeveer even lang, dan telt waar je begon.
     Zo heet dezelfde afdaling elke dag hetzelfde. */
  function main(list) { const max = Math.max(0, ...list.map(o => o.share)); return list.find(o => o.share >= max * .7); }
  // Precies onder een gondel door, op gondelsnelheid: dan zat je erin. Geeft de liften die je volgde, of niets.
  function rode(s, q, pistes, lifts) {
    if (s.top >= 13.5) return null; const w = follow(q, lifts.filter(l => /gondola|cable_car|mixed_lift|funicular/.test(l.t)), 18);
    return w.share > .93 && follow(q, pistes, 18).share < .5 ? w : null;
  }
  // Zet namen bij de afdalingen en liften van een dag. Geeft terug of er iets veranderde.
  function match(d, p, areas) {
    const lines = areas.flatMap(a => a.lines), pistes = lines.filter(l => l.k === 'p'), lifts = lines.filter(l => l.k === 'l');
    let any = false;
    for (const s of d.segs) {
      const q = samples(p, s); delete s.name; delete s.grade;
      if (s.k === 'r') {
        const w = follow(q, lifts.filter(l => /gondola|cable_car|mixed_lift|funicular/.test(l.t)), 18);
        if (!s.set && !s.off && rode(s, q, pistes, lifts)) { s.off = s.gond = true; delete d.sum; }
        if (s.gond && s.off) { const n = w.list.sort((a, b) => b.share - a.share)[0]; if (n) { s.name = n.n; any = true; } continue; }
        const f = follow(q, pistes, 40), top = main(f.list); if (f.share < .4 || !top || top.share < .22) continue;
        s.name = top.n; s.grade = top.g; if (!s.grade) delete s.grade; any = true;
      } else {
        const n = main(follow(q, lifts, 45).list); if (n && n.share >= .12) { s.name = n.n; any = true; }
      }
    }
    if (!d.place && !d.placed) {
      const m = p[p.length >> 1], hit = areas.flatMap(a => a.places).filter(a => m.lat > a.b[0] - .01 && m.lat < a.b[2] + .01 && m.lon > a.b[1] - .015 && m.lon < a.b[3] + .015).sort((a, b) => (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]) - (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]))[0];
      if (hit) { d.place = hit.n; any = true; }
    }
    return any;
  }

  /* ---------- Ophalen en bewaren ---------- */
  const mem = new Map(), wait = ms => new Promise(r => setTimeout(r, ms));
  const A = { BLOCK, key, box, query, compact, match, follow, label, squeeze, stretch, grade, source: null };
  A.saved = async k => { if (!mem.has(k)) { const a = await Store.area(k).catch(() => null); if (a) mem.set(k, a); } return mem.get(k) || null; };
  // Lukt het bij geen enkele server, dan eerst tien minuten rust.
  let last = 0, rest = 0;
  A.wake = () => { rest = 0; };
  async function ask(k) {
    if (A.source) return A.source(k);
    // De openbare servers zijn niet bedoeld voor een app in de App Store. Daar zijn de gegevens in de app zelf genoeg.
    if (typeof STORE !== 'undefined' && STORE) throw Error('uit');
    if (navigator.onLine === false) throw Error('offline');
    if (Date.now() < rest) throw Error('later');
    let err;
    for (const url of SERVERS) {
      // Rustig aan met een gratis dienst: hooguit één vraag per twee seconden.
      await wait(Math.max(0, last + 2000 - Date.now())); last = Date.now();
      const stop = new AbortController(), t = setTimeout(() => stop.abort(), 40000);
      try { const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: query(k) }), signal: stop.signal }); if (!r.ok) throw Error(url + ' ' + r.status); return await r.json(); } catch (e) { err = e; } finally { clearTimeout(t); }
    }
    rest = Date.now() + 6e5; throw err;
  }
  /* De reserve: pistes en liften van de hele wereld zitten in de app zelf (www/pistes/, gemaakt met scripts/pistes.mjs). Daardoor zijn er
     ook zonder internet namen en lijnen. Met internet gaat de verse bron voor, want de reserve is zo oud als de app. */
  let index = null; const blocks = new Map(), extra = new Map(), part = async f => { const r = await fetch('pistes/' + f); if (!r.ok) throw Error('pistes ' + r.status); return r.json(); };
  const open = async b => unpack(await part(b + '.json'));
  function unpack(q) {
    return { places: q.p.map(p => ({ n: p[0], b: [p[1] / 1e5, p[2] / 1e5, p[3] / 1e5, p[4] / 1e5] })), lines: q.l.map(([k, n, x, a, t]) => {
      const c = stretch(t), b = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < c.length; i += 2) { b[0] = Math.min(b[0], c[i]); b[1] = Math.max(b[1], c[i]); b[2] = Math.min(b[2], c[i + 1]); b[3] = Math.max(b[3], c[i + 1]); }
      return { k, n, ...(k === 'l' ? { t: x } : { g: x }), ...(a ? { a: 1 } : {}), c, b };
    }) };
  }
  // Het vak k uit de reserve, of null als dat buiten het meegeleverde gebied ligt.
  A.spare = async k => {
    if (extra.has(k)) return extra.get(k);
    try {
      const all = await (index ||= part('index.json').then(q => ({ ...q, blocks: new Set(q.blocks) })).catch(() => ({ blocks: new Set(), region: [0, 0, 0, 0] }))), v = box(k), R = all.region;
      if (v[2] < R[0] || v[0] > R[2] || v[3] < R[1] || v[1] > R[3]) return null;
      const [y, x] = k.split('_').map(Number), b = Math.floor(y / BLOCK) + '_' + Math.floor(x / BLOCK); let q = { lines: [], places: [] };
      if (all.blocks.has(b)) { if (!blocks.has(b)) { blocks.set(b, open(b)); if (blocks.size > 12) blocks.delete(blocks.keys().next().value); } q = await blocks.get(b); }
      const a = { at: all.at, spare: true, lines: q.lines.filter(l => l.b[1] >= v[0] * 1e5 && l.b[0] <= v[2] * 1e5 && l.b[3] >= v[1] * 1e5 && l.b[2] <= v[3] * 1e5), places: q.places.filter(p => p.b[2] >= v[0] && p.b[0] <= v[2] && p.b[3] >= v[1] && p.b[1] <= v[3]) };
      extra.set(k, a); if (extra.size > 80) extra.delete(extra.keys().next().value); return a;
    } catch (e) { blocks.clear(); return null; }
  };
  // Wat er nu al klaarligt, vers of uit de reserve. En hetzelfde, maar dan eerst openen.
  A.near = k => mem.get(k) || extra.get(k) || null;
  A.local = async k => await A.saved(k) || await A.spare(k);

  const busy = new Map();
  A.get = async k => {
    const have = await A.saved(k); if (have && Date.now() - have.at < OLD) return have;
    if (!busy.has(k)) busy.set(k, (async () => { try { const a = compact(await ask(k)); mem.set(k, a); await Store.putArea(k, a).catch(() => {}); return a; } catch (e) { if (have) return have; throw e; } finally { busy.delete(k); } })());
    return busy.get(k);
  };
  A.cells = d => { const o = new Set(); for (const l of d.mini) for (let i = 0; i < l.length; i += 2) o.add(key(l[i] / 1e5, l[i + 1] / 1e5)); return [...o].slice(0, 12); };
  // Vakken binnen een paar kilometer van een plek, om vooraf op te halen.
  A.around = (lat, lon) => [...new Set([[0, 0], [.025, 0], [-.025, 0], [0, .035], [0, -.035]].map(([a, b]) => key(lat + a, lon + b)))];
  A.memory = mem; A.title = full; A.unpack = unpack; A.rode = (s, p, lines) => !!rode(s, samples(p, s), lines.filter(l => l.k === 'p'), lines.filter(l => l.k === 'l'));
  return A;
})();
if (typeof module !== 'undefined') module.exports = Area;
