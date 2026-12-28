/* Wat rechtop op de kaart staat: jij, je vrienden, het trefpunt, je doel en het stipje van de replay.
   De kaart tekent ze zelf, in hetzelfde beeld als de bergen. Eerder waren het losse blokjes boven de kaart, en die lopen op een iPhone
   een paar beelden achter: bij snel schuiven zweven ze dan van hun plek. */
const Marks = (() => {
  const K = 3, pics = new Map();
  const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const cast = (g, c, b, dy, f) => { g.save(); g.shadowColor = c; g.shadowBlur = b * K; g.shadowOffsetY = dy * K; f(); g.restore(); };
  // Een icoon van Lucide, met het midden op x, y.
  function glyph(g, name, x, y, size, c) { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.strokeStyle = c; g.lineWidth = 2.2; g.lineCap = g.lineJoin = 'round'; for (const [, d] of (ICONS[name] || '').matchAll(/ d="([^"]+)"/g)) g.stroke(new Path2D(d)); g.restore(); }
  function photo(src) { let p = pics.get(src); if (!p) { const im = new Image(); p = { im, ok: false }; p.wait = new Promise(r => { im.onload = () => { p.ok = im.naturalWidth > 0; r(); }; im.onerror = r; }); im.src = src; pics.set(src, p); if (pics.size > 40) pics.delete(pics.keys().next().value); } return p; }
  function grey(g, x, y, r) { const X = Math.round((x - r) * K), Y = Math.round((y - r) * K), n = Math.round(r * 2 * K), d = g.getImageData(X, Y, n, n), a = d.data; for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = Math.min(255, (a[i] * .213 + a[i + 1] * .715 + a[i + 2] * .072) * 1.35); g.putImageData(d, X, Y); }
  function tag(g, x, y, t) { const { glass, ink } = Look.c; g.font = '600 12px Rubik, sans-serif'; g.textAlign = 'center'; const w = Math.min(108, g.measureText(t).width) + 12; g.fillStyle = glass; g.beginPath(); g.roundRect(x - w / 2, y, w, 17, 8); g.fill(); g.fillStyle = ink; g.fillText(t, x, y + 12.8, 108); }

  /* Elk teken: k is de naam van het plaatje, w en h het vlak, x en y de plek daarin die op de kaart ligt, r hoe groot je het kunt aantikken.
     draw geeft soms iets terug om op te wachten, zoals een foto die nog geladen wordt. Daarna wordt het nog één keer getekend. */
  const me = { k: 'me', w: 36, h: 36, x: 18, y: 18, draw(g) { cast(g, 'rgb(0 0 0 / .45)', 5, 1, () => disc(g, 18, 18, 11, '#ffffff')); disc(g, 18, 18, 8, '#0a84ff'); } };
  const dot = { k: 'dot', w: 40, h: 40, x: 20, y: 20, draw(g) { cast(g, 'rgb(0 0 0 / .45)', 6, 1, () => disc(g, 20, 20, 12, '#ffffff')); disc(g, 20, 20, 8, Look.c.deep); } };
  const flag = (name, goal) => ({ k: `flag ${goal ? 1 : 0} ${name || ''}`, w: 120, h: 84, x: 60, y: 30, r: 27, draw(g) {
    const r = goal ? 20 : 22, { bg, btn, on, shade } = Look.c; cast(g, shade, 6, 1, () => disc(g, 60, 30, r, bg)); disc(g, 60, 30, r - 3, goal ? '#6b2ff2' : btn); glyph(g, 'flag', 60, 30, 20, goal ? '#ffffff' : on); if (name) tag(g, 60, 53, name);
  } });
  const mate = ({ ini, name, c, pic = '', dim, sos, sel }) => ({ k: ['mate', ini, name, c, pic.length + pic.slice(-24), dim ? 1 : 0, sos ? 1 : 0, sel ? 1 : 0].join('|'), w: 120, h: 96, x: 60, y: 38, r: 27, pulse: !!sos, draw(g) {
    const r = sel ? 26 : 22, x = 60, y = 38, { bg, shade } = Look.c, p = pic && photo(pic);
    cast(g, shade, 6, 1, () => disc(g, x, y, r, bg)); disc(g, x, y, r - 3, c);
    if (p?.ok) { const s = Math.min(p.im.naturalWidth, p.im.naturalHeight), q = r - 3; g.save(); g.beginPath(); g.arc(x, y, q, 0, 7); g.clip(); g.drawImage(p.im, (p.im.naturalWidth - s) / 2, (p.im.naturalHeight - s) / 2, s, s, x - q, y - q, q * 2, q * 2); g.restore(); }
    else { g.fillStyle = '#ffffff'; g.font = `600 ${sel ? 17 : 15}px Rubik, sans-serif`; g.textAlign = 'center'; g.fillText(ini, x, y + (sel ? 6 : 5.3)); }
    if (dim) grey(g, x, y, r - 3.4); tag(g, x, y + (sel ? 28 : 23), name); return p && !p.ok ? p.wait : null;
  } });
  const ring = { k: 'ring', w: 72, h: 72, x: 36, y: 36, draw(g) { g.strokeStyle = Look.c.btn; g.lineWidth = 4; g.beginPath(); g.arc(36, 36, 32, 0, 7); g.stroke(); } };

  /* ---------- De laag in de kaart ---------- */
  const VS = 'attribute vec2 p; uniform vec4 r; uniform vec2 s; varying vec2 v; void main() { v = p; vec2 q = (r.xy + p * r.zw) / s * 2. - 1.; gl_Position = vec4(q.x, -q.y, 0., 1.); }';
  const FS = 'precision mediump float; varying vec2 v; uniform sampler2D t; uniform float a; void main() { gl_FragColor = texture2D(t, v) * a; }';
  function layer(map, pins) {
    let g = null, prog = null, buf = null, at = {}, tex = new Map(), timer = 0, calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
    const again = () => { if (g) map.triggerRepaint(); };
    function paint(look, t) {
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = look.w * K; c.height = look.h * K; x.scale(K, K); const wait = look.draw(x);
      g.bindTexture(g.TEXTURE_2D, t.id); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      if (wait && !t.late) { t.late = true; wait.then(() => { t.old = true; again(); }); }
    }
    const L = {
      id: 'marks', type: 'custom', renderingMode: '2d', hidden: false,
      onAdd(m, ctx) {
        g = ctx; tex = new Map(); prog = g.createProgram(); for (const [k, src] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) { const s = g.createShader(k); g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s); } g.bindAttribLocation(prog, 0, 'p'); g.linkProgram(prog);
        for (const k of ['r', 's', 't', 'a']) at[k] = g.getUniformLocation(prog, k); buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
      },
      onRemove() { clearTimeout(timer); if (g && !g.isContextLost?.()) { for (const t of tex.values()) g.deleteTexture(t.id); g.deleteBuffer(buf); g.deleteProgram(prog); } tex = new Map(); g = null; },
      render() {
        if (L.hidden || !pins.size || !g) return; const W = map.getCanvas(), w = map.getContainer().clientWidth, h = map.getContainer().clientHeight, k = W.width / w, still = !map.isMoving(); let beat = false; if (!w || !h) return;
        g.useProgram(prog); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.disable(g.DEPTH_TEST); g.disable(g.STENCIL_TEST); g.disable(g.CULL_FACE); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.activeTexture(g.TEXTURE0); g.uniform1i(at.t, 0); g.uniform2f(at.s, w, h);
        const put = (look, p, size = 1, a = 1) => {
          let t = tex.get(look.k); if (!t) tex.set(look.k, t = { id: g.createTexture(), old: true }); t.used = L.turn; if (t.old) { t.old = false; paint(look, t); } g.bindTexture(g.TEXTURE_2D, t.id);
          let x = p.x - look.x * size, y = p.y - look.y * size; if (still && size === 1) { x = Math.round(x * k) / k; y = Math.round(y * k) / k; } g.uniform4f(at.r, x, y, look.w * size, look.h * size); g.uniform1f(at.a, a); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
        };
        L.turn = (L.turn || 0) + 1;
        for (const q of [...pins.values()].sort((a, b) => a.z - b.z)) {
          const p = map.project([q.lon, q.lat]); if (!(p.x > -140 && p.x < w + 140 && p.y > -140 && p.y < h + 140)) continue;
          if (q.look.pulse) { if (calm?.matches) put(ring, p); else { beat = true; const f = performance.now() % 1400 / 1400, e = 1 - (1 - f) ** 2; put(ring, p, .7 + .65 * e, 1 - f); } }
          put(q.look, p);
        }
        for (const [n, t] of tex) if (L.turn - t.used > 600) { g.deleteTexture(t.id); tex.delete(n); }
        // Iemand die hulp vraagt klopt zachtjes. Daarvoor hoeft de kaart niet elk beeld opnieuw.
        clearTimeout(timer); if (beat && !document.hidden) timer = setTimeout(again, 60);
      }
    };
    const add = () => { if (!map.getLayer('marks')) map.addLayer(L); };
    map.on('style.load', add);
    // Pakt de telefoon de kaart even af, bijvoorbeeld op de achtergrond, dan bouwt hij zichzelf opnieuw op en komt deze laag er vanzelf weer in.
    document.fonts?.ready.then(() => { for (const t of tex.values()) t.old = true; again(); });
    return {
      again, fresh() { for (const t of tex.values()) t.old = true; again(); }, hide(on) { L.hidden = on; again(); },
      // Welk teken zit onder je vinger? Het bovenste wint.
      hit(p) { return [...pins.values()].filter(q => q.tap && !L.hidden).sort((a, b) => b.z - a.z).find(q => { const s = map.project([q.lon, q.lat]); return Math.hypot(s.x - p.x, s.y - p.y) < (q.look.r || 22); }); }
    };
  }
  return { layer, me, dot, flag, mate };
})();
if (typeof module !== 'undefined') module.exports = Marks;
